"""Read-only national movie and football discovery. No seat inventory is created."""
import os,re,time
from datetime import datetime,timezone,timedelta
from functools import lru_cache
from urllib.request import Request,urlopen
import json
from enrichment import download

def movies(key):
    data=download('https://api.themoviedb.org/3/movie/now_playing?region=IN&language=en-US&page=1',key,int(time.time()/3600))
    for film in data['results'][:16]:
        path=film.get('poster_path') or ''
        yield dict(title=film['title'],kind='Movie',city='*',venue='India · TMDB',when=film.get('release_date',''),status='Now playing',
           url='https://www.themoviedb.org/movie/'+str(int(film['id'])),
           poster='https://image.tmdb.org/t/p/w500'+path if re.fullmatch('/[a-zA-Z0-9_.-]+',path) else '')

@lru_cache(maxsize=4)
def matches(key,period):
    req=Request('https://api.football-data.org/v4/matches',headers={'X-Auth-Token':key})
    with urlopen(req,timeout=4) as r:return json.loads(r.read(2000000))['matches']

def football(key):
    for match in matches(key,int(time.time()/60))[:40]:
        score=match['score']['fullTime']
        status=match['status'].replace('_',' ').title()
        if score.get('home') is not None and score.get('away') is not None:
            status+=f" · {score['home']} – {score['away']}"
        when=datetime.fromisoformat(match['utcDate'].replace('Z','+00:00'))
        yield dict(title=match['homeTeam']['name']+' v '+match['awayTeam']['name'],kind='Football',
          venue=match['competition']['name'],city='*',status=status,url='https://www.football-data.org/',
          when=when.astimezone(timezone(timedelta(hours=5,minutes=30))).strftime('%d %b %H:%M IST'))

def combined(partner):
    rows=[];failed=[];configured=False
    if os.getenv('LISTINGS_URL'):
        configured=True
        result=partner()
        if isinstance(result,tuple):failed.append('Partner')
        else:rows.extend(result['items'])
    for name,env,source in [('TMDB','TMDB_TOKEN',movies),('Football','FOOTBALL_DATA_TOKEN',football)]:
        key=os.getenv(env)
        if not key:continue
        configured=True
        try:rows.extend(list(source(key)))
        except Exception:failed.append(name)
    down=bool(failed and not rows)
    return dict(configured=configured,items=rows,failed=failed,unavailable=down),503 if down else 200

def releases():
    key=os.getenv('TMDB_TOKEN')
    if not key:return []
    today=datetime.now(timezone(timedelta(hours=5,minutes=30))).date()
    data=download('https://api.themoviedb.org/3/movie/upcoming?region=IN&language=en-US&page=1',key,int(time.time()/3600))
    result=[]
    for film in data['results']:
        try:date=datetime.strptime(film['release_date'],'%Y-%m-%d').date()
        except (KeyError,TypeError,ValueError):continue
        if date<=today:continue
        result.append(dict(title=film['title'],date=date.isoformat(),days=(date-today).days,id=int(film['id'])))
    return sorted(result,key=lambda x:x['date'])[:6]
