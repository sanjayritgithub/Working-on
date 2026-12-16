from datetime import datetime
from flask import request,abort,render_template_string,redirect
import re

def install_catalog(tx,events,layouts,by_id):
    from catalog import stable_id,SPECS
    with tx() as c:
        c.execute("""create table if not exists programs(code text primary key,city text,title text,venue text,starts text,plan integer,base integer,published integer)""")
        programs=c.execute('select * from programs where published=1 order by code').fetchall()
    for row in programs:
        plan=row['plan']
        rows,blocks,base=SPECS[plan]
        seats={k:{**s,'price':s['price']//base*row['base']} for k,s in layouts[plan].items()}
        dt=datetime.fromisoformat(row['starts'])
        date=dt.strftime('%d %b %Y')
        slot=dt.strftime('%I:%M %p').lstrip('0')
        x=dict(kind='Movie',city=row['city'],title=row['title'],venue=row['venue'],model=1,
          date=date,slot=slot,when=date+' · '+slot,rows=rows,blocks=blocks,cols=sum(blocks),base=row['base'],layout=len(layouts),seats=seats)
        from datetime import timezone,timedelta
        x['start_ts']=dt.replace(tzinfo=timezone(timedelta(hours=5,minutes=30))).timestamp()
        uid=stable_id(x)
        if uid in by_id:raise RuntimeError('Duplicate show identity')
        x['id']=uid
        by_id[uid]=x
        events.append(x)
        layouts.append(seats)

def editor(console,tx,key):
    from catalog import CITIES,SPECS,by_id,stable_id
    import secrets
    @console.route('/programs',methods=['GET','POST'])
    def programs():
        if request.authorization.username!='organizer':abort(403)
        with tx() as c:
            if request.method=='POST':
                f=request.form
                if f.get('csrf')!=key:abort(403)
                try:
                    when=datetime.fromisoformat(f['starts'])
                    plan=int(f['plan'])
                    base=int(f['base'])
                except ValueError:abort(400)
                if plan not in (1,3,4,5) or not 1<=base<=10000 or f['city'] not in CITIES:abort(400)
                if any(not re.fullmatch(r'[\w .()-]{1,65}',f[k]) or not f[k].strip() for k in ['title','venue']):abort(400)
                code=f.get('code') or secrets.token_hex(12)
                stamp=when.strftime('%d %b %Y')+' · '+when.strftime('%I:%M %p').lstrip('0')
                if stable_id(dict(city=f['city'],kind='Movie',title=f['title'],venue=f['venue'],when=stamp)) in by_id:abort(409)
                if c.execute("select 1 from programs where code=? and published=1",(code,)).fetchone():abort(409)
                starts=when.strftime('%Y-%m-%dT%H:%M')
                if c.execute('select 1 from programs where city=? and venue=? and starts=? and code<>?',(f['city'],f['venue'],starts,code)).fetchone():abort(409)
                c.execute('delete from programs where code=?',(code,))
                c.execute('insert into programs values(?,?,?,?,?,?,?,?)',(code,f['city'],f['title'],f['venue'],starts,plan,base,int('publish' in f)))
                return redirect('/programs')
            drafts=c.execute('select * from programs order by starts').fetchall()
        return render_template_string("""<!doctype html><style>body{background:#161624;color:white;font:16px system-ui;margin:5%}input,button,select{padding:10px;margin:5px;border-radius:9px}button{background:aquamarine}a{color:aquamarine}</style>
        <a href="/">Dashboard</a><h1>Schedule a film</h1><p>Use local India time. Price is the Standard tier in INR. Published screenings are locked. Restart both processes to load them.</p>
        {% for d in [{}]+drafts %}{% if d.published %}<p>{{d.title}} · {{d.venue}} · {{d.starts}} · Published</p>{% else %}
        <form method=post><input type=hidden name=csrf value="{{key}}"><input type=hidden name=code value="{{d.code}}">
        <select name=city>{% for city in cities %}<option {% if d.city==city %}selected{% endif %}>{{city}}</option>{% endfor %}</select>
        <input name=title required placeholder="Film" value="{{d.title}}"><input name=venue required placeholder="Venue and screen" value="{{d.venue}}">
        <input type=datetime-local name=starts required value="{{d.starts}}"><select name=plan>{% for i in [1,3,4,5] %}<option value="{{i}}" {% if d.plan==i %}selected{% endif %}>{{spec[i][0]}} rows × {{spec[i][1]|sum}}</option>{% endfor %}</select>
        <input type=number min=1 max=10000 name=base required placeholder="Base INR" value="{{d.base}}">
        <button>Save draft</button><button name=publish>Publish</button></form>{% endif %}{% endfor %}""",drafts=drafts,key=key,cities=CITIES,spec=SPECS)
