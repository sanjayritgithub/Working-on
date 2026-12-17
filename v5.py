"""SeatVerse show calendar, optional notices and price policy."""
from datetime import datetime,timezone,timedelta
import os,json,time,threading,hashlib
from flask import session,abort,Response

surveys=json.loads(os.getenv('CINEMA_SURVEYS') or '{}')
for survey in surveys.values():
    for field,(low,high) in dict(seatPitch=(.82,1.1),rise=(.12,.32),rowDepth=(1,1.8),firstRow=(2,12),eyeHeight=(1,1.6),screenWidth=(6,22)).items():
        if field in survey and not low<=survey[field]<=high:raise ValueError('Invalid cinema survey '+field)

def policy():
    fee=int(os.getenv('SEAT_FEE') or '0')
    tax=int(os.getenv('FEE_TAX_PERCENT') or '0')
    percent=int(os.getenv('OFFER_PERCENT') or '0')
    code=os.getenv('OFFER_CODE','').strip().upper()
    if not (0<=fee<=10000 and 0<=tax<=100 and 0<=percent<100):raise ValueError('Check V5 pricing')
    return dict(fee=fee,tax=(fee*tax+50)//100,code=code if percent else '',percent=percent)

def starts(show):
    if show.get('start_ts'):return show['start_ts']
    date=datetime.strptime(show['date']+' '+show['slot'],'%d %b %Y %I:%M %p')
    return date.replace(tzinfo=timezone(timedelta(hours=5,minutes=30))).timestamp()

def calendar(x,uid):
    stamp=lambda n:datetime.fromtimestamp(n,timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    esc=lambda s:s.replace(chr(92),chr(92)*2).replace(';',r'\;').replace(',',r'\,').replace('\r','').replace('\n',r'\n')
    lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SeatVerse//V5//EN','BEGIN:VEVENT','UID:'+hashlib.sha256(uid.encode()).hexdigest()+'@seatverse',
           'DTSTAMP:'+stamp(time.time()),'DTSTART:'+stamp(starts(x)),'SUMMARY:'+esc(x['title']),'LOCATION:'+esc(x['venue']+', '+x['city']),
           'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT1H','DESCRIPTION:Upcoming show','END:VALARM','END:VEVENT','END:VCALENDAR','']
    return Response('\r\n'.join(lines),mimetype='text/calendar',headers={'Content-Disposition':'attachment; filename=SeatVerse.ics'})

def register(app,tx,shows):
    policy()
    with tx() as c:
        c.execute('create table if not exists v5fees(token text primary key,fee integer,tax integer,saved integer)')
        c.execute('create table if not exists notices(token text primary key,owner text,confirmed integer,reminded integer)')
    @app.get("/discover/upcoming")
    def upcoming():
        from providers import releases
        try:return dict(items=releases())
        except Exception:return dict(items=[],unavailable=True),503
    @app.get('/discover/options')
    def options():
        return dict(pricing=policy(),venues=json.loads(os.getenv('VENUE_COORDS') or '{}'),media=os.getenv('MEDIA_BASE',''))
    @app.get('/calendar/<token>')
    def download(token):
        with tx() as c:
            t=c.execute("select show from tickets where owner=? and token=? and state='paid'",(session['uid'],token)).fetchone()
        if not t or t[0] not in shows:abort(404)
        return calendar(shows[t[0]],token)
    @app.post('/notices/<token>')
    def subscribe(token):
        if not session.get('contact') or os.getenv('DELIVERY')!='provider':abort(403)
        with tx() as c:
            uid=session['uid']
            if not c.execute("select 1 from tickets where token=? and owner=? and state='paid'",(token,uid)).fetchone():abort(404)
            c.execute('insert into notices values(?,?,0,0) on conflict(token) do nothing',(token,uid))
        return dict(ok=True)

def worker(tx,shows):
    if os.getenv('DELIVERY')!='provider':return
    from delivery import send_message
    import logging
    def run():
        while True:
            try:
                with tx() as c:
                    rows=c.execute("""select n.token,n.owner,n.confirmed,u.contact,t.show from notices n
                        join tickets t on t.token=n.token and t.owner=n.owner join users u on u.uid=n.owner
                        where t.state='paid' and n.reminded=0""").fetchall()
                for token,owner,confirmed,contact,show in [tuple(r[k] for k in ('token','owner','confirmed','contact','show')) for r in rows]:
                    x=shows.get(show)
                    if not x:continue
                    delay=starts(x)-time.time()
                    if delay<=0 or (confirmed and delay>3600):continue
                    field='reminded' if confirmed else 'confirmed'
                    title='Show reminder' if confirmed else 'Booking confirmed'
                    try:
                        send_message(contact,title,'SeatVerse · '+x['title']+' · '+x['when']+' IST · '+x['venue']+', '+x['city'])
                        with tx() as c:
                            c.execute('update notices set '+field+'=1 where token=? and owner=?',(token,owner))
                    except Exception:logging.warning('Show notice failed')
            except Exception:logging.warning('Notice queue unavailable')
            time.sleep(60)
    threading.Thread(target=run,daemon=True).start()
