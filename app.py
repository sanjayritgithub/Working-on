import store
import v5
if __import__('os').getenv('SENTRY_DSN'):
    import sentry_sdk
    sentry_sdk.init(send_default_pii=False,include_local_variables=False,max_request_body_size='never',
        before_send=lambda event,hint:{k:v for k,v in event.items() if k not in ('request','user','breadcrumbs','extra','transaction')})
import re
import io, os, secrets, sqlite3, time
from pathlib import Path
from contextlib import contextmanager
from flask import Flask, request, session, abort, Response
import qrcode
from qrcode.image.svg import SvgPathImage

from runtime import validate
public=validate()
app=Flask(__name__)
if public:
    app.config.update(SESSION_COOKIE_SECURE=True,TRUSTED_HOSTS=[os.environ['PUBLIC_ORIGIN'][8:]])
root=Path(__file__).resolve().parent
db=os.getenv('SEAT_DB',str(root/'seatverse-final.db'))
key=Path(db+'.key')
if os.getenv('SV_TESTING')=='1' and store.URL and not store.URL.endswith('/seatverse_test'):raise RuntimeError('Use only a disposable seatverse_test database')
try:
    with os.fdopen(os.open(key,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
        handle.write(secrets.token_bytes(32))
except FileExistsError:
    pass
app.secret_key=key.read_bytes()
if len(app.secret_key)<32:raise RuntimeError('Invalid signing key. Check SEAT_DB.')
app.config.update(SESSION_COOKIE_NAME='seatverse_final',SESSION_COOKIE_SAMESITE='Strict',MAX_CONTENT_LENGTH=8192)
from catalog import events,layouts,by_id
from accounts import register
def transaction():return store.connect(db)
with store.connect(db,True) as con:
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
    if store.URL:con.execute("alter table tickets add column if not exists seq bigserial")
from programming import install_catalog
samples=set(by_id)
install_catalog(transaction,events,layouts,by_id)
for showing in events:
    if showing['kind']=='Movie':
        survey=v5.surveys.get(showing['city']+'|'+showing['venue'])
        if survey:showing['survey']=survey
from commerce import live
if live():
    events[:]=[e for e in events if e['id'] not in samples]
    for uid in samples:by_id.pop(uid)
from commerce import register_commerce, gateway
register_commerce(app,transaction,by_id)
@app.before_request
def identify():
    if gateway() and request.path=='/static/payment.html':abort(404)
    if request.path in ('/payment-hook','/health'):return
    if public and request.method=='POST' and request.headers.get('Origin') not in (None,os.environ['PUBLIC_ORIGIN']):abort(403)
    if request.method=='POST':
        if not request.is_json or not isinstance(request.json,dict):abort(400 if request.is_json else 415)
        if gateway() and request.path=='/contributions':abort(403)
    if 'uid' not in session:
        session['uid']=secrets.token_hex(16)
        session.permanent=True
    if request.method=='POST' and not request.is_json: abort(415)

register(app,transaction)

@app.after_request
def headers(res):
    res.headers['X-Content-Type-Options']='nosniff'
    res.headers['Cache-Control']='no-store'
    res.headers['X-Frame-Options']='DENY'
    return res

@app.get('/sw.js')
def service_worker():return app.send_static_file('sw.js')
@app.get('/health')
def health():
    with transaction() as c:
        c.execute('select 1').fetchone()
    if os.getenv('REDIS_URL'):
        try:store.cache().ping()
        except Exception:return dict(status='redis unavailable'),503
    return dict(status='ok',application='SeatVerse',database='PostgreSQL' if store.URL else 'SQLite',payment_gateway=gateway())

@app.get('/')
def home(): return app.send_static_file('index.html')

@app.get("/fixture/<int:uid>")
def fixture(uid):
    if uid not in by_id or by_id[uid]["model"]<3:abort(404)
    return {k:v for k,v in by_id[uid].items() if k!="seats"}

@app.get('/api/trending')
def trending():
    # The hold deadline is the creation time plus five minutes.
    with transaction() as c:
        rows=c.execute("""select show,count(*) from tickets
            where state in ('paid','used') and until>?
            group by show order by count(*) desc limit 150""",(time.time()-7*86400+300,)).fetchall()
    return {str(r[0]):r[1] for r in rows if r[0] in by_id}

@app.get('/events')
def catalog(): return dict(live=live(),gateway=gateway(),events=[{k:v for k,v in x.items() if k!="seats"} for x in events], layouts=layouts)

@app.get('/qr/<token>')
def qr(token):
    with transaction() as c:
        if not c.execute("select 1 from tickets where token=? and owner=? and state='paid'",(token,session['uid'])).fetchone(): abort(404)
    out=io.BytesIO()
    qrcode.make(token,image_factory=SvgPathImage).save(out)
    return Response(out.getvalue(),mimetype='image/svg+xml')

@app.post('/api/<action>')
def api(action):
    if gateway() and action in ('pay','fail','move','cancel'):return dict(error='Use the payment service'),403
    d=request.json
    me=session['uid']
    for field in ('batch','token'):
        if d.get(field) is not None and not isinstance(d[field],str):
            return dict(error='Invalid '+field),400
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
        if action in ('move','cancel') and run('select 1 from gifted where token=?',(d.get('token'),)).fetchone():return dict(error='Transferred tickets are final'),409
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
            except store.CONFLICT:return dict(error='Seat taken at that time.'),409
            return dict(ok=True)
        statuses={r[0]:r[1] for r in run("select seat,state from tickets where show=? and state in ('held','paid','used','refunding')",(i,))}
        active=set(statuses)
        def available(zone):
            return [f'{zone}#{j}' for j in range(layout[zone]['capacity']) if f'{zone}#{j}' not in active]
        if action=='state':
            mine=[dict(r) for r in run("select * from tickets where owner=? and state!='expired' order by rowid desc",(me,))]
            for ticket in mine:
                ticket['seat']=ticket['seat'].split('#')[0]
                cost=run('select fee,tax,saved from v5fees where token=?',(ticket['token'],)).fetchone()
                if cost:ticket.update(service_fee=cost[0],tax=cost[1],saved=cost[2])
                extra=run('select * from extras where token=?',(ticket['token'],)).fetchone()
                if extra:
                    ticket['price']+=extra['amount']
                    ticket['seat']+=' + '+extra['description']
            return dict(notices=bool(session.get('contact') and os.getenv('DELIVERY')=='provider'),wallets=platforms(),gateway=gateway(),live=live(),now=time.time(),busy=[] if standing else sorted(active),mine=mine,
                        booked=[] if standing else sorted(k for k,v in statuses.items() if v in ('paid','used')),
                        held=[] if standing else sorted(k for k,v in statuses.items() if v=='held'),
                        unavailable=[] if standing else sorted(k for k,v in statuses.items() if v=='refunding'),
                        remaining={z:len(available(z)) for z in layout} if standing else {})
        if action=='hold':
            if live():
                if not session.get('contact'):return dict(error='Sign in before booking'),403
                if by_id[i]['start_ts']<=time.time()+300:return dict(error='Sales closed'),409
            if run('select 1 from closed where show=?',(i,)).fetchone():return dict(error='Sales paused'),409
            selected=d.get('seats')
            if not standing and isinstance(selected,list) and any(isinstance(k,str) and k in active for k in selected):
                return dict(error='Seat taken. Select again.'),409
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
            try:release=store.lock(i,seats)
            except ValueError:return dict(error='Seat locked. Retry.'),409
            except Exception:return dict(error='Lock service offline'),503
            if release:
                from flask import after_this_request
                @after_this_request
                def unlock(response):
                    release()
                    return response
            batch=secrets.token_hex(12)
            capacity=sum(t.get('capacity',1) for t in layout.values())
            pricing=v5.policy()
            code=str(d.get('promo','')).strip().upper()
            if code and code!=pricing['code']:return dict(error='Offer code unavailable'),400
            discount=10 if os.getenv('DYNAMIC_PRICING')=='1' and len(active)*4<capacity else 0
            until=time.time()+300
            try:
                if code:discount=max(discount,pricing['percent'])
                for s in seats:
                    token=secrets.token_hex(16)
                    full=layout[s.split('#')[0]]['price']
                    net=full*(100-discount)//100
                    run('insert into tickets(token,batch,owner,show,seat,price,state,until) values(?,?,?,?,?,?,?,?)',(token,batch,me,i,s,net+pricing['fee']+pricing['tax'],'held',until))
                    if discount or pricing['fee']:
                        run('insert into v5fees values(?,?,?,?)',(token,pricing['fee'],pricing['tax'],full-net))
                drinks=d.get('drinks',0)
                if type(drinks)!=int or not 0<=drinks<=6:
                    c.rollback()
                    return dict(error='Invalid quantity'),400
                if parking or snack or drinks:
                    token=run('select token from tickets where batch=? order by rowid limit 1',(batch,)).fetchone()[0]
                    desc=' + '.join(x for x,ok in [('Parking',parking),('Snack box',snack),(f'Juice x{drinks}',drinks)] if ok)
                    run('insert into extras values(?,?,?,?)',(token,desc,150*parking+220*snack+80*drinks,int(parking)))
                run('delete from line where show=? and owner=?',(i,me))
            except store.CONFLICT:
                c.rollback()
                return dict(error='Seat taken. Select again.'),409
            return dict(batch=batch,until=until,now=time.time())
        if action in ('pay','release','fail'):
            b=d.get('batch')
            if not isinstance(b,str) or not re.fullmatch('[a-f0-9]{24}',b):
                return dict(error='Invalid reservation'),400
            if action=='pay' and run('select 1 from shares where batch=?',(b,)).fetchone():return dict(error='Complete all test shares instead.'),409
            records=run('select state from tickets where owner=? and batch=?',(me,b)).fetchall()
            if records and action=='pay' and all(r[0] in ('paid','used') for r in records): return dict(ok=True)
            if not records or any(r[0]!='held' for r in records): return dict(error='Hold no longer active'),409
            run('update tickets set state=? where batch=? and owner=? and state=\'held\'',('paid' if action=='pay' else 'expired',b,me))
        elif action=='cancel':
            if not run("update tickets set state='refunded' where owner=? and token=? and state='paid'",(me,d.get('token'))).rowcount: return dict(error='Cannot cancel'),409
        else: abort(404)
        return dict(ok=True)

from receipts import register_receipts
register_receipts(app,transaction,by_id)
from split import register_split
register_split(app,transaction)
v5.register(app,transaction,by_id)
from enrichment import register_content
register_content(app,by_id)
from passes import register_passes, platforms
register_passes(app,transaction,by_id)

if __name__=='__main__':
    from waitress import serve
    from live import start
    start(db)
    from commerce import worker
    worker(transaction)
    v5.worker(transaction,by_id)
    print('SeatVerse http://127.0.0.1:8095',flush=True)
    serve(app,host=os.getenv('SV_BIND','127.0.0.1'),port=8095,threads=16,connection_limit=1500 if public else 100,backlog=1500,asyncore_use_poll=public, **(dict(trusted_proxy='*',trusted_proxy_headers={'x-forwarded-for','x-forwarded-proto'}) if public else {}))