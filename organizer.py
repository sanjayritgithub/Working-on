"""Separate local demo console. Launch explicitly with python organizer.py."""
from flask import Flask, request, abort, render_template_string,redirect
import secrets
from app import transaction, by_id
console=Flask(__name__,static_folder=None)
key=secrets.token_urlsafe(15)
@console.before_request
def auth():
    if not request.authorization or not secrets.compare_digest((request.authorization.password or '').encode(),key.encode()):
        return 'Sign in with the password printed in your terminal',401,{'WWW-Authenticate':'Basic realm="SeatVerse console"'}
@console.route('/',methods=['POST','GET'])
def report():
    city=request.args.get('city','Bengaluru')
    q=request.args.get('q','').lower()
    with transaction() as c:
        if request.method=='POST':
            if request.form.get('csrf')!=key:abort(403)
            uid=int(request.form['id'])
            if uid not in by_id:abort(400)
            if request.form['action']=='pause':c.execute('insert or ignore into closed values(?)',(uid,))
            else:c.execute('delete from closed where show=?',(uid,))
            return redirect(request.full_path)
        closed={x[0] for x in c.execute('select show from closed')}
        records={r['show']:dict(r) for r in c.execute("""select show,sum(state='held') as held,sum(state='paid') as sold,
        sum(state='refunded') as refunds,sum(case when state='paid' then price+coalesce(amount,0) else 0 end) as gross
        from tickets left join extras using(token) group by show""")}
    rows=[(x,records.get(i,{}),i in closed) for i,x in by_id.items() if x['city']==city and q in (x['title']+' '+x['kind']+' '+x['venue']).lower()]
    return render_template_string('''<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>SeatVerse • Organizer</title><style>body{background:#101420;color:#edf2ff;font:15px system-ui;margin:4%}input,select,button{padding:9px;border:0;border-radius:6px}button{background:#ffc0cf;cursor:pointer}td,th{padding:12px;border-bottom:1px solid #34394c;text-align:left}small{display:block;color:#aac1df}table{width:100%;margin-top:25px}</style>
    <h1>SeatVerse / Organizer</h1><small>LOCAL DEMO · SIMULATED SALES</small>
    <h2>{{rows|length}} shows · ₹{{gross}} paid including extras</h2>
    <form><select name=city>{% for item in cities %}<option {% if item==city %}selected{% endif %}>{{item}}</option>{% endfor %}</select>
    <input name=q value="{{q}}" placeholder="Find event or venue"><button>Refresh</button></form>
    <table><tr><th>Event</th><th>Location</th><th>Held</th><th>Paid</th><th>Refunded</th><th>Sales</th><th>Inventory</th></tr>
    {% for x,r,paused in rows %}<tr><td>{{x.title}}<small>{{x.when}}</small></td><td>{{x.venue}}</td>
    {% for col in ['held','sold','refunds','gross'] %}<td>{{r.get(col,0)}}</td>{% endfor %}
    <td><form method=post><input type=hidden name=id value="{{x.id}}"><input type=hidden name=csrf value="{{key}}"><button name=action value="{{'open' if paused else 'pause'}}">{{'Resume' if paused else 'Pause'}}</button></form></td></tr>{% endfor %}</table>''',rows=rows,cities=sorted({x['city'] for x in by_id.values()}),city=city,q=q,key=key,gross=sum(r.get('gross',0) for _,r,_ in rows))
if __name__=='__main__':
    from waitress import serve
    print('http://127.0.0.1:8096  User organizer  Password',key,flush=True)
    serve(console,host='127.0.0.1',port=8096)
