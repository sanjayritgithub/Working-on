"""Append cities and listings to keep numeric show IDs stable across restarts."""
CITIES=['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune','Kolkata','Ahmedabad','Kochi','Mysuru','Hubballi','Goa','Mangaluru','Belagavi','Jaipur','Dharwad','Gurugram','Noida','Chandigarh','Coimbatore']
# Fictional demo inventory only. Each theatre offers a dedicated screen per title.
PROGRAMS=[
 ['Jasmine Sandlas','Fred again..','The Weeknd','Sanjith Hegde','Shreya Ghoshal','Diljit Dosanjh','AR Rahman','Arijit Singh'],
 ['Devi Mahathme','Pyaade','Dhurandhar The Revenge','Bell Button','Guruthwakarshane','Beyond Mars','Midnight Metro','One More Station','White Summit','Redline 66','The Thirteenth Room','Rhythm of Fire'],
 ['Anubhav Singh Bassi','Zakir Khan','Kenny Sebastian','Aakash Gupta','Abhishek Upmanyu','Off Script']]
HALLS=['Nova Cinemas','Arcadia Multiplex','Crescent Screens','Galaxy Grand','Vista Cinemas','The Lantern','Studio North','Orion Movies']
SPECS=[(0,[],999),(10,[5,10,5],200),(10,[4,4,4],399),(12,[6,12,6],250),(9,[4,8,4],180),(8,[3,8,3],320)]
def label(r):
    return (label(r//26-1) if r>=26 else '')+chr(65+r%26)
events=[]
layouts=[]
for layout,(rows,blocks,base) in enumerate(SPECS):
    seats={}
    for r in range(rows):
        tier_index=r*4//rows
        if layout not in (0,2):tier_index=3-tier_index
        tier=['VIP','Premium','Gold','Standard'][tier_index]
        for c in range(sum(blocks)):
            block=sum(c>=sum(blocks[:i]) for i in range(1,len(blocks)))
            edge=c in (0,sum(blocks)-1)
            seats[label(r)+str(c+1)]=dict(r=r,c=c,row=label(r),block=block,tier=tier,price=base*(4-tier_index),access=r==0 and edge,limited=edge and r>0)
    layouts.append(seats)
# Zone geometry in metres from the centre of the venue floor.
layouts[0]={name:dict(price=price,capacity=capacity,x=x,z=z,w=w,d=d,color=color) for name,price,capacity,x,z,w,d,color in [
    ('Fan pit',4999,320,0,4,28,10,'#f366a5'),
    ('Gold left',2999,680,-10,17,18,12,'#f4b054'),
    ('Gold right',2999,680,10,17,18,12,'#f4b054'),
    ('Silver',1799,1320,0,31,40,12,'#a893ff'),
    ('General',999,2000,0,47,46,16,'#46cdd1')]}
for city in CITIES:
    for model,titles in enumerate(PROGRAMS):
        for n,title in enumerate(titles):
            venues=[['Orbit Arena','Skyline Grounds'][n%2]] if model==0 else HALLS if model==1 else [['Brick Room','Blue Door Club','Centre Stage'][n%3]]
            for j,venue in enumerate(venues):
                layout=[1,3,4,5][j%4] if model==1 else model
                rows,blocks,base=SPECS[layout]
                date=f'{16+n} Jan 2027'
                times=[['7:30 PM'],['9:00 AM','1:30 PM','6:00 PM','10:30 PM'],['5:00 PM','8:00 PM']][model]
                if model==1:venue+=f' · Screen {n+1}'
                for slot in times:
                    events.append(dict(id=len(events),model=model,layout=layout,city=city,title=title,kind=['Concert','Movie','Stand-up'][model],venue=venue,date=date,slot=slot,when=date+' · '+slot,rows=rows,cols=sum(blocks),blocks=blocks,base=base,seats=layouts[layout]))

# The stadium seating plan is shared across fixtures and serialized only on demand.
SPORTS=[
 ('Cricket','Garden City Oval','Falcons v Royals','Comets v Capitals'),
 ('Basketball','Metro Arena','Hoops v Blaze','Stars v Warriors'),
 ('Football','South End Stadium','United v City','Rovers v Athletic'),
 ('Kabaddi','Central Arena','Raiders v Tigers','Storm v Giants'),
 ('Badminton','Racquet Hall','Singles semi-finals','Doubles final'),
 ('Tennis','Centre Court','Singles final','Doubles semi-finals')]
SPORTS += [
 ('Volleyball','Skyline Hall','Spikers v Mariners','Waves v Sparks'),
 ('Hockey','River Field','Chargers v Wolves','Kings v Knights'),
 ('Rugby','Union Park','Bulls v Lions','Wasps v Ravens'),
 ('Swimming','Aquatics Centre','Freestyle heats','Medley relay'),
 ('Golf','Greens Pavilion','Invitational • 18th green','Championship • 18th green'),
 ('Boxing','Corner Arena','Welterweight night','Heavyweight night'),
 ('Wrestling','Grapple Hall','Freestyle finals','Greco-Roman finals'),
 ('Esports','Pixel Dome','Arena Masters','Champions Series'),
 ('Table Tennis','Spin Hall','Paddle Cup','Mixed doubles showcase'),
 ('Athletics','Track Stadium','Sprint finals','Relay finals'),
 ('Baseball','Diamond Park','Stars v Eagles','Foxes v Bears'),
 ('Handball','Court One','Titans v Jets','Blues v Reds')]
stadium={}
for tier,base in enumerate([2400,1600,800]):
    for section in range(16):
        for row in 'ABCDEFGH':
            for num in range(1,13):
                key=f'{100*(tier+1)+section+1}-{row}{num}'
                stadium[key]=dict(price=base+(400 if section%8==0 else 0))
for city in CITIES:
    for j,(kind,venue,*matches) in enumerate(SPORTS):
        extra={'Cricket':'Blazers v Thunder','Football':'North End v Wanderers','Basketball':'Wolves v Hawks','Kabaddi':'Panthers v Bulls'}
        if kind in extra: matches.append(extra[kind])
        for n,title in enumerate(matches):
            for day in (0,1):
                date=f'{23+n*2+day} Jan 2027'
                events.append(dict(id=0,model=3+j,layout=-1,city=city,title=title,kind=kind,venue=venue,date=date,slot='7:00 PM',when=date+' · 7:00 PM',rows=8,cols=12,blocks=[],base=800,seats=stadium))
    for title in ['The Last Monsoon','Curtain Call']:
        for slot in ['3:00 PM','8:00 PM']:
            events.append(dict(id=0,model=2,layout=2,city=city,title=title,kind='Theatre',venue='Lyric Playhouse',date='21 Jan 2027',slot=slot,when='21 Jan 2027 · '+slot,rows=10,cols=12,blocks=[4,4,4],base=399,seats=layouts[2]))
import hashlib
def stable_id(event):
    identity='|'.join(event[k] for k in ['city','kind','title','venue','when'])
    return int(hashlib.sha256(identity.encode()).hexdigest()[:12],16)
for event in events:
    event['id']=stable_id(event)
by_id={x['id']:x for x in events}
assert len(events)==len(by_id)
