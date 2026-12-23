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
    create table if not exists separate_orders(batch text primary key,group_id text,owner text);
    create index if not exists separate_owner on separate_orders(owner,group_id);
    create table if not exists previews(show integer,seat text,owner text,expires real,primary key(show,seat));
    create index if not exists preview_expiry on previews(expires);
    create table if not exists line(id integer primary key,show integer,owner text,expires real,unique(show,owner));
    create table if not exists extras(token text primary key,description text,amount integer,parking integer);
    create table if not exists closed(show integer primary key);
    create table if not exists tickets(token text primary key, batch text, owner text, show integer, seat text, price integer, state text, until real);
    create index if not exists by_show on tickets(show,state);
    create unique index if not exists allocation on tickets(show,seat) where state in ('held','paid','used');
    create index if not exists idx_expiry on tickets(show,until) where state='held';
    create index if not exists idx_batch_owner on tickets(batch,owner);
    create index if not exists idx_queue on line(show,id);
    create index if not exists owners on tickets(owner);
    """)
    if store.URL:con.execute("alter table tickets add column if not exists seq bigserial")
from programming import install_catalog
samples=set(by_id)
install_catalog(transaction,events,layouts,by_id)
import json
import venue_data
measured_halls,measured_stadiums=venue_data.load()
v5.surveys.update(measured_halls)
movie_meta=json.loads(os.getenv('MOVIE_METADATA') or '{}')
for showing in events:
    if showing['model']>=3:
        custom=measured_stadiums.get(showing['city']+'|'+showing['venue'],{}).get('inventory')
        if custom:
            if not custom.keys()<=showing['seats'].keys():raise ValueError('Unknown stadium seat')
            showing['seats']={k:dict(price=p) for k,p in custom.items()}
            showing['base']=min(custom.values())
    if showing['kind']=='Movie':
        meta=movie_meta.get(showing['title'],{})
        if meta.get('language'):showing['language']=meta['language']
        if meta.get('year'):showing['year']=meta['year']
        survey=v5.surveys.get(showing['city']+'|'+showing['venue'])
        if survey:
            if any(k not in showing['seats'] for k in survey.get('positions',{})):raise ValueError('Survey seat does not exist')
            showing['survey']=survey
from commerce import live
if live():
    events[:]=[e for e in events if e['id'] not in samples]
    for uid in samples:by_id.pop(uid)
import arena
arena.register(app,by_id,samples)
from commerce import register_commerce, gateway
register_commerce(app,transaction,by_id)
@app.before_request
def identify():
    request.sv_start=time.perf_counter()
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
    if request.path.startswith('/api/'):
        ms=1000*(time.perf_counter()-request.sv_start)
        res.headers['Server-Timing']=f'app;dur={ms:.1f}'
        if ms>1000 and not os.getenv('SV_TESTING'):
            app.logger.warning('Slow booking operation %s status=%s ms=%.0f',request.endpoint,res.status_code,ms)
    res.headers['X-Content-Type-Options']='nosniff'
    res.headers['Cache-Control']='no-store'
    if request.path.startswith(('/static/art/','/static/models/','/static/photos/')) and res.status_code==200:
        res.headers['Cache-Control']='public, max-age=3600'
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
    x=by_id[uid]
    geometry=measured_stadiums.get(x["city"]+'|'+x["venue"])
    return dict({k:v for k,v in x.items() if k!="seats"},geometry=geometry,
                prices={k:s['price'] for k,s in x['seats'].items()})

@app.get('/api/trending')
def trending():
    # The hold deadline is the creation time plus five minutes.
    with transaction() as c:
        rows=c.execute("""select show,count(*) from tickets
            where state in ('paid','used') and until>?
            group by show order by count(*) desc limit 150""",(time.time()-7*86400+300,)).fetchall()
    return {str(r[0]):r[1] for r in rows if r[0] in by_id}

@app.get('/events')
def catalog(): return dict(live=live(),gateway=gateway(),events=[dict({k:v for k,v in x.items() if k!="seats"},arenaDemo=x['id'] in samples) for x in events], layouts=layouts)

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
    if action=='hold' and by_id[i]['model'] and (not live() or session.get('contact')) and store.already_taken(i,d.get('seats')):
        return dict(error='Seat taken. Select again.'),409
    scope=i if action in ('hold','preview','queue','state') else None
    with store.connect(db,show=scope) as c:
        run=c.execute
        layout=by_id[i]['seats']
        floor=by_id[i]['model']==0
        reserved=i in samples and floor and d.get('reserved') is True and by_id[i]['kind']=='Concert'
        standing=floor and not reserved
        if reserved:layout=arena.chairs
        def entry():
            limit=max(1,int(os.getenv("SALE_SLOTS","100")))
            now=time.time()
            run("delete from line where show=? and expires<=?",(i,now,))
            run("insert into line(show,owner,expires) values(?,?,?) on conflict(show,owner) do update set expires=excluded.expires",(i,me,now+35))
            rank=run("select count(*) from line where show=? and id<(select id from line where show=? and owner=?)",(i,i,me)).fetchone()[0]
            return max(0,rank-limit+1)
        if action=='queue':return dict(position=entry())
        if action in ('move','cancel') and run('select 1 from gifted where token=?',(d.get('token'),)).fetchone():return dict(error='Transferred tickets are final'),409
        now=time.time()
        previews={row[0] for row in run('select seat from previews where show=? and expires>? and owner<>?',(i,now,me))}
        if action=='move':
            t=run("select * from tickets where token=? and owner=? and state='paid'",(d.get('token'),me)).fetchone()
            if not t or t['show'] not in by_id:abort(400)
            old=by_id[t['show']]
            if i==old['id'] or any(old[k]!=by_id[i][k] for k in ['city','title','venue','layout']) or floor:abort(400)
            if run('select 1 from extras where token=?',(t['token'],)).fetchone():return dict(error='Cancel and rebook tickets with extras.'),409
            if run("select 1 from closed where show=?",(i,)).fetchone() or entry():return dict(error='Target show unavailable'),409
            if run("select count(*) from tickets where owner=? and show=? and state in ('held','paid')",(me,i)).fetchone()[0]>=20:return dict(error='Ticket limit reached'),409
            if t['seat'] in previews:return dict(error='Seat being selected'),409
            if t['seat'] not in layout or layout[t['seat']]['price']!=t['price']:abort(400)
            try:run("update tickets set show=?, token=?,batch=? where token=?",(i,secrets.token_hex(16),secrets.token_hex(12),t['token']))
            except store.CONFLICT:return dict(error='Seat taken at that time.'),409
            return dict(ok=True)
        statuses={r[0]:r[1] for r in run("select seat,state from tickets where show=? and state in ('held','paid','used','refunding')",(i,))}
        active=set(statuses)|previews
        capacity=sum(t.get('capacity',1) for t in by_id[i]['seats'].values())
        if i in samples and floor and by_id[i]['kind']=='Concert':capacity+=len(arena.chairs)
        automatic=10 if os.getenv('DYNAMIC_PRICING')=='1' and len(statuses)*4<capacity else 0
        if action=='preview':
            seats=d.get('seats')
            if standing and d.get('zone') is not None:
                zone,qty=d.get('zone'),d.get('quantity')
                if type(zone)!=str or zone not in layout or type(qty)!=int or not 1<=qty<=20:abort(400)
                seats=[f'{zone}#{j}' for j in range(layout[zone]['capacity']) if f'{zone}#{j}' not in active][:qty]
                if len(seats)<qty:return dict(error='Not enough passes'),409
            elif standing and seats!=[]:abort(400)
            if not isinstance(seats,list) or len(seats)>20 or any(type(s)!=str or (not standing and s not in layout) for s in seats) or len(set(seats))!=len(seats):abort(400)
            run('delete from previews where show=? and (expires<=? or owner=?)',(i,now,me))
            if not seats:return dict(seconds=0)
            if live() and (not session.get('contact') or by_id[i]['start_ts']<=now+300):abort(403)
            if active.intersection(seats) or run('select 1 from closed where show=?',(i,)).fetchone() or entry():
                return dict(error='Selection unavailable'),409
            if run("select count(*) from tickets where owner=? and show=? and state in ('held','paid','used')",(me,i)).fetchone()[0]+len(seats)>20:abort(409)
            for seat in seats:
                run('insert into previews values(?,?,?,?)',(i,seat,me,now+35))
            return dict(seconds=35)
        def available(zone):
            return [f'{zone}#{j}' for j in range(layout[zone]['capacity']) if f'{zone}#{j}' not in active]
        if action=='separate':
            batch=d.get('batch')
            rows=run("select token,state,until from tickets where owner=? and batch=? and show=? order by rowid",(me,batch,i)).fetchall()
            if not 2<=len(rows)<=20 or any(r[1]!='held' or r[2]<now+30 for r in rows):
                return dict(error='Choose an active group with at least 30 seconds left.'),409
            if any(run('select 1 from '+table+' where batch=?',(batch,)).fetchone() for table in ('orders','shares','separate_orders')):
                return dict(error='This payment has already started.'),409
            for index,row in enumerate(rows):
                part=secrets.token_hex(12) if index else batch
                run('insert into separate_orders values(?,?,?)',(part,batch,me))
                run('update tickets set batch=? where token=?',(part,row[0]))
            return dict(ok=True)
        if action=='upgrade':
            if gateway() or floor or run('select 1 from closed where show=?',(i,)).fetchone():abort(403)
            token=d.get('token')
            row=run("select seat,price,batch from tickets where token=? and owner=? and show=? and state='paid'",(token,me,i)).fetchone()
            if not row or row[0] not in layout:abort(404)
            if any(run('select 1 from '+table+' where token=?',(token,)).fetchone() for table in ('extras','gifted','v5fees','notices')) or run('select 1 from shares where batch=?',(row[2],)).fetchone():
                return dict(error='Upgrade unavailable for this ticket.'),409
            if row[1]!=layout[row[0]]['price'] or v5.policy()['fee'] or automatic:return dict(error='Upgrade requires standard demo pricing.'),409
            options=sorted((s['price']-row[1],key) for key,s in layout.items() if key not in active and s['price']>row[1] and not s.get('limited') and not s.get('access'))
            if 'seat' not in d:return dict(options=options[:12])
            target=d.get('seat')
            if (d.get('difference'),target) not in options:return dict(error='Seat or price changed.'),409
            run('update tickets set seat=?,price=?,token=? where token=?',(target,layout[target]['price'],secrets.token_hex(16),token))
            return dict(ok=True)
        if action=='state':
            mine=[dict(r) for r in run('''
                select t.*,f.fee as service_fee,f.tax,f.saved,x.amount as addon,x.description as addon_name
                from tickets t left join v5fees f on t.token=f.token left join extras x on t.token=x.token
                where t.owner=? and t.state!='expired' and (t.state!='held' or t.until>?) order by t.rowid desc
                ''',(me,now))]
            for ticket in mine:
                ticket['seat']=ticket['seat'].split('#')[0]
                addon=ticket.pop('addon')
                desc=ticket.pop('addon_name')
                if addon:
                    ticket['price']+=addon
                    ticket['seat']+=' + '+desc
            siblings=[]
            if d.get('batch'):
                siblings=[r[0] for r in run('select batch from separate_orders where owner=? and group_id=(select group_id from separate_orders where batch=? and owner=?)',(me,d['batch'],me))]
            refunds=[]
            if d.get('batch'):
                refunds=[dict(status=r[0],amount=r[1],late=bool(r[2])) for r in run('''
                    select distinct r.status,r.amount,l.pid,r.ref from refunds r
                    left join late_captures l on l.pid=r.pid
                    join tickets t on t.batch=l.batch or t.token=r.token
                    where t.owner=? and t.batch=? and t.show=?
                ''',(me,d['batch'],i))]
            return dict(siblings=siblings,refunds=refunds,automatic=automatic,pricing=v5.policy(),notices=bool(session.get('contact') and os.getenv('DELIVERY')=='provider'),wallets=platforms(),gateway=gateway(),live=live(),now=time.time(),busy=[] if standing else sorted(k for k in active if not reserved or k in layout),mine=mine,
                        booked=[] if standing else sorted(k for k,v in statuses.items() if v in ('paid','used')),
                        held=[] if standing else sorted(previews|{k for k,v in statuses.items() if v=='held'}),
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
                if type(zone)!=str or zone not in layout or type(qty)!=int or not 1<=qty<=20:abort(400)
                seats=available(zone)[:qty]
                if len(seats)<qty:return dict(error='Not enough passes left in this block.'),409
            else:
                seats=d.get('seats',[])
                if not isinstance(seats,list) or not 1<=len(seats)<=20 or any(type(s)!=str or (not standing and s not in layout) for s in seats) or len(set(seats))!=len(seats): abort(400)
            if run("select count(*) from tickets where owner=? and show=? and state in ('held','paid','used')",(me,i)).fetchone()[0]+len(seats)>20:
                return dict(error='Twenty tickets per guest or account per show. Check My tickets.'),409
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
            pricing=v5.policy()
            code=str(d.get('promo','')).strip().upper()
            if code and code!=pricing['code']:return dict(error='Offer code unavailable'),400
            discount=automatic
            until=time.time()+300
            try:
                if code:discount=max(discount,pricing['percent'])
                if 'quote' in d:
                    quote=sum(layout[s.split('#')[0]]['price']*(100-discount)//100+pricing['fee']+pricing['tax'] for s in seats)
                    if d['quote']!=quote:return dict(error='Price changed. Review your total and try again.'),409
                run('delete from previews where show=? and owner=?',(i,me))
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