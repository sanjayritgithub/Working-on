"""Simulated contributions only, for local demos."""
from flask import request,session,abort
import secrets

def register_split(app,transaction):
    with transaction() as c:
        c.execute('create table if not exists shares(code text primary key,batch text,amount integer,done integer default 0)')

    @app.post('/contributions')
    def contributions():
        d=request.json
        with transaction() as c:
            if 'code' in d:
                share=c.execute('select * from shares where code=?',(d['code'],)).fetchone()
                if not share:abort(404)
                batch=share['batch']
                active=c.execute("select count(*) from tickets where batch=? and state='held'",(batch,)).fetchone()[0]
                if not active:return dict(error='This hold has ended.'),409
                if d.get('confirm') is True:
                    c.execute('update shares set done=1 where code=?',(share['code'],))
                    if not c.execute('select 1 from shares where batch=? and done=0',(batch,)).fetchone():
                        c.execute("update tickets set state='paid' where batch=? and state='held'",(batch,))
                return dict(amount=share['amount'],done=bool(share['done'] or d.get('confirm') is True))
            batch=d.get('batch')
            rows=c.execute("select price+coalesce(amount,0) as total,state from tickets left join extras using(token) where batch=? and owner=?",(batch,session['uid'])).fetchall()
            if not rows or any(t['state']!='held' for t in rows):return dict(error='Hold ended'),409
            n=d.get('people')
            if type(n)!=int or not 2<=n<=6:abort(400)
            if not c.execute('select 1 from shares where batch=?',(batch,)).fetchone():
                q,r=divmod(sum(t['total'] for t in rows),n)
                c.executemany('insert into shares(code,batch,amount) values(?,?,?)',[(secrets.token_urlsafe(20),batch,q+(j<r)) for j in range(n)])
            return dict(shares=[dict(x) for x in c.execute('select code,amount,done from shares where batch=?',(batch,))])
