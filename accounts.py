import os,re,time,secrets,hmac
from flask import session,request
from werkzeug.security import generate_password_hash,check_password_hash
from delivery import deliver

def register(app,transaction):
    with transaction() as c:
        c.executescript("""
        create table if not exists users(contact text primary key, uid text unique, password text, epoch integer);
        create table if not exists codes(contact text, purpose text, digest text, expiry real, tries integer, primary key(contact,purpose));
        create table if not exists attempts(bucket text, at real);
        """)
    @app.before_request
    def validate():
        if session.get('contact') and not request.path.startswith('/static/'):
            with transaction() as c:
                if not c.execute('select 1 from users where uid=? and epoch=?',(session['uid'],session.get('epoch'))).fetchone():
                    session.clear()
                    session['uid']=secrets.token_hex(16)

    @app.get('/account')
    def profile():
        return dict(contact=session.get('contact'),local=os.getenv('DELIVERY','terminal')=='terminal')

    @app.post('/account/<action>')
    def account(action):
        if action=='logout':
            guest=session.get('guest')
            session.clear()
            if guest:
                session.update(uid=guest,permanent=True)
            return dict(ok=True)
        d=request.json
        contact=str(d.get('contact','')).strip().lower()
        if '@' not in contact:
            contact=re.sub(r'[ ()-]','',contact)
            if re.fullmatch('[6-9][0-9]{9}',contact):contact='+91'+contact
            if not re.fullmatch(r'\+91[6-9][0-9]{9}',contact): return dict(error='Enter an Indian mobile number or email.'),400
        elif len(contact)>254 or not re.fullmatch(r'[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}',contact):
            return dict(error='Invalid email.'),400
        purpose=d.get('purpose')
        if action not in ('send','verify','login') or purpose not in ('signup','reset','login','access'):return dict(error='Invalid action'),400
        now=time.time()
        def digest(code):
            return hmac.digest(app.secret_key,f'{contact}:{purpose}:{code}'.encode(),'sha256')
        with transaction() as c:
            run=c.execute
            run('delete from attempts where at<?',(now-600,))
            for bucket,limit in [(action+contact,5 if action=='send' else 12),(action+request.remote_addr,60)]:
                if run('select count(*) from attempts where bucket=?',(bucket,)).fetchone()[0]>=limit:
                    return dict(error='Too many attempts. Try again in 10 minutes.'),429
                run('insert into attempts values (?,?)',(bucket,now))
            user=run('select * from users where contact=?',(contact,)).fetchone()
            if action=='send':
                if purpose=='login':return dict(error='Invalid operation'),400
                if purpose!='access' and bool(user)!=(purpose=='reset'):return dict(ok=True)
                code=f'{secrets.randbelow(1000000):06}'
                run('insert into codes values(?,?,?,?,5) on conflict(contact,purpose) do update set digest=excluded.digest,expiry=excluded.expiry,tries=5',(contact,purpose,digest(code),now+300))
            else:
                pw=str(d.get('password',''))
                if (purpose!='access' or action=='login') and not 10<=len(pw)<=128:return dict(error='Use 10–128 characters.'),400
                if action=='login':
                    if not user or not user['password'] or not check_password_hash(user['password'],pw):return dict(error='Incorrect credentials.'),401
                else:
                    otp=run('select * from codes where contact=? and purpose=?',(contact,purpose)).fetchone()
                    if not otp or otp['expiry']<=now or otp['tries']<=0 or not hmac.compare_digest(otp['digest'],digest(d.get('code'))):
                        run('update codes set tries=tries-1 where contact=? and purpose=?',(contact,purpose))
                        return dict(error='Invalid or expired code.'),400
                    run('delete from codes where contact=?',(contact,))
                    hashed=None if purpose=='access' else generate_password_hash(pw,method='scrypt')
                    if purpose in ('signup','access') and not user:
                        run('insert into users values(?,?,?,1)',(contact,secrets.token_hex(16),hashed))
                    elif purpose=='access' and user: pass
                    elif purpose=='reset' and user:
                        run('update users set password=?, epoch=epoch+1 where contact=?',(hashed,contact))
                    else:return dict(error='Request another code.'),400
                    user=run('select * from users where contact=?',(contact,)).fetchone()
                guest=session.get('guest') if session.get('contact') else session['uid']
                session.clear()
                session.update(guest=guest,contact=contact,uid=user['uid'],epoch=user['epoch'])
                session.permanent=True
                return dict(ok=True)
        try:deliver(contact,code)
        except Exception:
            with transaction() as c:
                c.execute('delete from codes where contact=? and purpose=? and digest=?',(contact,purpose,digest(code)))
            return dict(error='Delivery failed. Check provider settings.'),503
        return dict(ok=True)
