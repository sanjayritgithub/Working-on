import io, os, secrets, sqlite3, time
from pathlib import Path
from contextlib import contextmanager
from flask import Flask, request, session, abort, Response
import qrcode
from qrcode.image.svg import SvgPathImage

app=Flask(__name__)
root=Path(__file__).resolve().parent
db=os.getenv('SEAT_DB',str(root/'seatverse-final.db'))
key=Path(db+'.key')
if not key.exists():
    key.write_bytes(secrets.token_bytes(32))
    key.chmod(0o600)
app.secret_key=key.read_bytes()
app.config.update(SESSION_COOKIE_NAME='seatverse_final',SESSION_COOKIE_SAMESITE='Strict',MAX_CONTENT_LENGTH=8192)
from catalog import events,layouts,by_id
from accounts import register
@contextmanager
def transaction():
    con=sqlite3.connect(db,timeout=10,isolation_level=None)
    con.row_factory=sqlite3.Row
    try:
        con.execute('begin immediate')
        con.execute("update tickets set state='expired' where state='held' and until<=?",(time.time(),))
        yield con
        con.commit()
    finally:
        con.close()

with sqlite3.connect(db) as con:
    con.executescript("""
    pragma journal_mode=WAL;
    create table if not exists line(id integer primary key,show integer,owner text,expires real,unique(show,owner));
    create table if not exists extras(token text primary key,description text,amount integer,parking integer);
    create table if not exists closed(show integer primary key);
    create table if not exists tickets(token text primary key, batch text, owner text, show integer, seat text, price integer, state text, until real);
    create index if not exists by_show on tickets(show,state);
    create unique index if not exists allocation on tickets(show,seat) where state in ('held','paid','used');
    create index if not exists owners on tickets(owner);
    """)
@app.before_request
def identify():
    if 'uid' not in session:
        session['uid']=secrets.token_hex(16)
        session.permanent=True
    if request.method=='POST' and not request.is_json: abort(415)

register(app,transaction)

@app.after_request
def headers(res):
    res.headers['Cache-Control']='no-store'
    res.headers['X-Frame-Options']='DENY'
    return res

@app.get('/')
def home(): return app.send_static_file('index.html')

@app.get("/fixture/<int:uid>")
def fixture(uid):
    if uid not in by_id or by_id[uid]["model"]<3:abort(404)
    return {k:v for k,v in by_id[uid].items() if k!="seats"}

@app.get('/events')
def catalog(): return dict(events=[{k:v for k,v in x.items() if k!="seats"} for x in events], layouts=layouts)

@app.get('/qr/<token>')
def qr(token):
    with transaction() as c:
        if not c.execute("select 1 from tickets where token=? and owner=? and state='paid'",(token,session['uid'])).fetchone(): abort(404)
    out=io.BytesIO()
    qrcode.make(token,image_factory=SvgPathImage).save(out)
    return Response(out.getvalue(),mimetype='image/svg+xml')

@app.post('/api/<action>')
def api(action):
    d=request.json
    me=session['uid']
    i=d.get('show')
    if type(i)!=int or i not in by_id: abort(400)
    with transaction() as c:
        run=c.execute
        layout=by_id[i]['seats']
        standing=by_id[i]['model']==0
        def entry():
            limit=max(1,int(os.getenv("SALE_SLOTS","100")))
            now=time.time()
            run("delete from line where expires<=?",(now,))
            run("insert into line(show,owner,expires) values(?,?,?) on conflict(show,owner) do update set expires=excluded.expires",(i,me,now+35))
            rank=run("select count(*) from line where show=? and id<(select id from line where show=? and owner=?)",(i,i,me)).fetchone()[0]
            return max(0,rank-limit+1)
        if action=='queue':return dict(position=entry())
        if action=='move':
            t=run("select * from tickets where token=? and owner=? and state='paid'",(d.get('token'),me)).fetchone()
            if not t or t['show'] not in by_id:abort(400)
            old=by_id[t['show']]
            if i==old['id'] or any(old[k]!=by_id[i][k] for k in ['city','title','venue','layout']) or standing:abort(400)
            if run('select 1 from extras where token=?',(t['token'],)).fetchone():return dict(error='Cancel and rebook tickets with extras.'),409
            if run("select 1 from closed where show=?",(i,)).fetchone() or entry():return dict(error='Target show unavailable'),409
            if run("select count(*) from tickets where owner=? and show=? and state in ('held','paid')",(me,i)).fetchone()[0]>=6:return dict(error='Ticket limit reached'),409
            if t['seat'] not in layout or layout[t['seat']]['price']!=t['price']:abort(400)
            try:run("update tickets set show=?, token=?,batch=? where token=?",(i,secrets.token_hex(16),secrets.token_hex(12),t['token']))
            except sqlite3.IntegrityError:return dict(error='Seat taken at that time.'),409
            return dict(ok=True)
        active={r[0] for r in run("select seat from tickets where show=? and state in ('held','paid','used')",(i,))}
        def available(zone):
            return [f'{zone}#{j}' for j in range(layout[zone]['capacity']) if f'{zone}#{j}' not in active]
        if action=='state':
            mine=[dict(r) for r in run("select * from tickets where owner=? and state!='expired' order by rowid desc",(me,))]
            for ticket in mine:
                ticket['seat']=ticket['seat'].split('#')[0]
                extra=run('select * from extras where token=?',(ticket['token'],)).fetchone()
                if extra:
                    ticket['price']+=extra['amount']
                    ticket['seat']+=' + '+extra['description']
            return dict(now=time.time(),busy=[] if standing else list(active),mine=mine,
                        remaining={z:len(available(z)) for z in layout} if standing else {})
        if action=='hold':
            if run('select 1 from closed where show=?',(i,)).fetchone():return dict(error='Sales paused'),409
            if entry():return dict(error='Please wait in the booking queue.'),409
            parking=d.get('parking') is True
            snack=d.get('snack') is True
            if parking and run("select count(*) from tickets join extras using(token) where show=? and state in ('paid','held') and parking=1",(i,)).fetchone()[0]>=25:return dict(error='Parking sold out'),409
            if standing:
                zone=d.get('zone')
                qty=d.get('quantity')
                if type(zone)!=str or zone not in layout or type(qty)!=int or not 1<=qty<=6:abort(400)
                seats=available(zone)[:qty]
                if len(seats)<qty:return dict(error='Not enough passes left in this block.'),409
            else:
                seats=d.get('seats',[])
                if not isinstance(seats,list) or not 1<=len(seats)<=6 or any(type(s)!=str or s not in layout for s in seats) or len(set(seats))!=len(seats): abort(400)
            if run("select count(*) from tickets where owner=? and show=? and state in ('held','paid','used')",(me,i)).fetchone()[0]+len(seats)>6:
                return dict(error='Six tickets per guest or account per show. Check My tickets.'),409
            batch=secrets.token_hex(12)
            until=time.time()+300
            try:
                for s in seats:
                    run('insert into tickets values(?,?,?,?,?,?,?,?)',(secrets.token_hex(16),batch,me,i,s,layout[s.split('#')[0]]['price'],'held',until))
                drinks=d.get('drinks',0)
                if type(drinks)!=int or not 0<=drinks<=6:
                    c.rollback()
                    return dict(error='Invalid quantity'),400
                if parking or snack or drinks:
                    token=run('select token from tickets where batch=? order by rowid limit 1',(batch,)).fetchone()[0]
                    desc=' + '.join(x for x,ok in [('Parking',parking),('Snack box',snack),(f'Juice x{drinks}',drinks)] if ok)
                    run('insert into extras values(?,?,?,?)',(token,desc,150*parking+220*snack+80*drinks,int(parking)))
                run('delete from line where show=? and owner=?',(i,me))
            except sqlite3.IntegrityError:
                c.rollback()
                return dict(error='Seat taken. Select again.'),409
            return dict(batch=batch)
        if action in ('pay','release','fail'):
            b=d.get('batch')
            if action=='pay' and run('select 1 from shares where batch=?',(b,)).fetchone():return dict(error='Complete all test shares instead.'),409
            records=run('select state from tickets where owner=? and batch=?',(me,b)).fetchall()
            if records and action=='pay' and all(r[0] in ('paid','used') for r in records): return dict(ok=True)
            if not records or any(r[0]!='held' for r in records): return dict(error='Hold no longer active'),409
            run('update tickets set state=? where batch=?',('paid' if action=='pay' else 'expired',b))
        elif action=='cancel':
            if not run("update tickets set state='refunded' where owner=? and token=? and state='paid'",(me,d.get('token'))).rowcount: return dict(error='Cannot cancel'),409
        else: abort(404)
        return dict(ok=True)

from split import register_split
register_split(app,transaction)
from passes import register_passes
register_passes(app,transaction,by_id)

if __name__=='__main__':
    from waitress import serve
    from live import start
    start(db)
    print('SeatVerse http://127.0.0.1:8095',flush=True)
    serve(app,host='127.0.0.1',port=8095,threads=8)