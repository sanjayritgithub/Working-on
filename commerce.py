"""Razorpay test and opt-in live checkout. Issue tickets from authenticated captures, never from browser callbacks."""
import os,time,hmac,hashlib,json,secrets,threading,re,base64
from urllib.request import Request,urlopen
from flask import request,session,abort

def live():return os.getenv('PAYMENTS')=='razorpay_live'
def gateway():return live() or os.getenv('PAYMENTS')=='razorpay_test'
def call(path,data=None,ref=None):
    key=os.environ['RZP_ID']
    if not key.startswith('rzp_live_' if live() else 'rzp_test_'):raise ValueError('Incorrect key mode')
    auth=base64.b64encode((key+':'+os.environ['RZP_SECRET']).encode()).decode()
    headers={'Authorization':'Basic '+auth,'Content-Type':'application/json'}
    if ref:headers['X-Refund-Idempotency']=ref
    req=Request('https://api.razorpay.com/v1/'+path,None if data is None else json.dumps(data).encode(),headers)
    with urlopen(req,timeout=7) as res:return json.load(res)

def settle(c,p):
    if p.get('status')!='captured':return
    oid=p.get('order_id')
    order=c.execute('select * from orders where oid=?',(oid,)).fetchone()
    if not order:return
    pid=p['id']
    if not re.fullmatch('pay_[a-zA-Z0-9]+',pid) or p['currency']!='INR' or order['amount']!=p['amount']:abort(400)
    if order['pid']==pid:return
    b=order['batch']
    seats=c.execute('select state,until from tickets where batch=?',(b,)).fetchall()
    if order['pid'] or not seats or any(r['state']!='held' or r['until']<=time.time() for r in seats):
        c.execute('insert into late_captures(batch,pid) values(?,?) on conflict do nothing',(b,pid))
        queue(c,pid,order['amount'],'late-'+pid,None)
        return
    c.execute("update tickets set state='paid' where batch=?",(b,))
    c.execute("update orders set pid=? where batch=?",(pid,b))

def queue(c,pid,amount,ref,token):
    c.execute("insert into refunds values(?,?,?,?,'pending',0) on conflict do nothing",(ref,pid,amount,token))

def recover(tx):
    with tx() as c:
        jobs=c.execute("select * from refunds where status='pending' and retry<=? limit 10",(time.time(),)).fetchall()
        orders=c.execute("select oid from orders where pid is null and checked<? and created>? order by checked limit 10",(time.time()-25,time.time()-86400)).fetchall()
        for o in orders:c.execute('update orders set checked=? where oid=?',(time.time(),o['oid']))
        for j in jobs:c.execute('update refunds set retry=? where ref=?',(time.time()+90,j['ref']))
    for o in orders:
        try:
            for p in call('orders/'+o['oid']+'/payments')['items']:
                with tx() as c:settle(c,p)
        except Exception:print('Payment reconciliation pending',o['oid'],flush=True)
    for j in jobs:
        try:
            ref=j['ref']
            result=call('payments/'+j['pid']+'/refund',{'amount':j['amount'],'speed':'normal'},hashlib.sha256(ref.encode()).hexdigest()[:32])
            if result['status']=='pending':result=call('refunds/'+result['id'])
            if result['status'] not in ('processed','failed'):continue
            with tx() as c:
                c.execute('update refunds set status=? where ref=?',(result['status'],ref))
                if result['status']=='processed':
                    c.execute("update tickets set state='refunded' where token=? and state='refunding'",(j['token'],))
                else:print('Refund requires manual review',ref,flush=True)
        except Exception:print('Retrying refund',j['ref'],flush=True)

def worker(tx):
    if not gateway():return
    def loop():
        while True:
            try:recover(tx)
            except Exception:print('Recovery service unavailable',flush=True)
            time.sleep(15)
    threading.Thread(target=loop,daemon=True).start()

def register_commerce(app,tx,events):
    if os.getenv('PAYMENTS','demo') not in ('demo','razorpay_test','razorpay_live'):raise RuntimeError('Invalid payment mode')
    if gateway() and (not os.getenv('RZP_ID','').startswith('rzp_live_' if live() else 'rzp_test_') or not os.getenv('RZP_SECRET') or not os.getenv('RZP_WEBHOOK')):raise RuntimeError('Configure matching Razorpay credentials')
    with tx() as c:
        c.executescript("""
        create table if not exists late_captures(batch text,pid text primary key);
        create table if not exists orders(batch text primary key,oid text unique,amount integer,pid text unique,created real,checked real);
        create table if not exists refunds(ref text primary key,pid text,amount integer,token text,status text,retry real);
        create table if not exists gifted(token text primary key);
        """)
        mode=os.getenv('PAYMENTS','demo')
        c.execute("create table if not exists config(id integer primary key,mode text)")
        c.execute("insert into config values(1,?) on conflict do nothing",(mode,))
        if c.execute("select mode from config where id=1").fetchone()[0]!=mode:
            raise RuntimeError("Use a fresh database per payment mode. See README.md")
        c.execute("create unique index if not exists occupied on tickets(show,seat) where state in ('held','paid','used','refunding')")
    @app.post('/checkout')
    def checkout():
        if not gateway():abort(403)
        batch=request.json.get('batch')
        if not isinstance(batch,str):abort(400)
        with tx() as c:
            tickets=c.execute("select price+coalesce(amount,0) as cost,state,until from tickets left join extras using(token) where batch=? and owner=?",(batch,session['uid'])).fetchall()
            if not tickets or any(t['state']!='held' or t['until']<time.time()+10 for t in tickets):abort(409)
            amount=sum(t['cost'] for t in tickets)*100
            o=c.execute('select oid from orders where batch=?',(batch,)).fetchone()
            if not o:
                try:o=call('orders',dict(amount=amount,currency='INR',receipt=batch))
                except Exception:return dict(error='Checkout unavailable. Retry before expiry.'),502
                oid=o['id']
                c.execute('insert into orders values(?,?,?,null,?,0)',(batch,oid,amount,time.time()))
            else:oid=o['oid']
            return dict(key=os.environ['RZP_ID'],order_id=oid,amount=amount,currency='INR',name='SeatVerse' if live() else 'SeatVerse Test')
    @app.post('/payment-hook')
    def hook():
        if not gateway():abort(403)
        sig=hmac.new(os.environ['RZP_WEBHOOK'].encode(),request.get_data(),hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig,request.headers.get('X-Razorpay-Signature','')):abort(403)
        if request.json['event']=='payment.captured':
            with tx() as c:settle(c,request.json['payload']['payment']['entity'])
        return dict(ok=True)
    @app.post('/ticket/<action>')
    def ticket(action):
        d=request.json
        token=d.get('token')
        if not isinstance(token,str):abort(400)
        with tx() as c:
            run=c.execute
            if action=='scan':
                secret=os.getenv('GATE_KEY','')
                if len(secret)<20 or not hmac.compare_digest(secret.encode(),request.headers.get('X-Gate-Key','').encode()):abort(403)
                if not run("update tickets set state='used' where token=? and show=? and state='paid'",(token,d.get('show'))).rowcount:return dict(error='Invalid, wrong show or already used'),409
                return dict(ok=True)
            t=run("select * from tickets where token=? and owner=? and state='paid'",(token,session['uid'])).fetchone()
            if not t:abort(409)
            if action=='transfer':
                if not session.get('contact'):return dict(error="Sign in before booking to transfer tickets"),403
                target=run('select uid from users where contact=?',(str(d.get('contact','')).strip().lower(),)).fetchone()
                if not target or target[0]==session['uid']:return dict(error='Choose another registered account'),400
                if run("select count(*) from tickets where owner=? and show=? and state in ('held','paid','used')",(target[0],t['show'])).fetchone()[0]>=20:abort(409)
                new=secrets.token_hex(16)
                run("update tickets set owner=?,token=? where token=?",(target[0],new,token))
                run('update v5fees set token=? where token=?',(new,token))
                run('update extras set token=? where token=?',(new,token))
                run('insert into gifted values(?)',(new,))
            elif action=='refund' and gateway():
                if run('select 1 from gifted where token=?',(token,)).fetchone():return dict(error='Transferred tickets are final'),409
                order=run('select pid from orders where batch=?',(t['batch'],)).fetchone()
                if not order or not order[0]:abort(409)
                extra=run('select amount from extras where token=?',(token,)).fetchone()
                queue(c,order[0],100*(t['price']+(extra[0] if extra else 0)),token,token)
                run("update tickets set state='refunding' where token=?",(token,))
            else:abort(404)
            return dict(ok=True)
