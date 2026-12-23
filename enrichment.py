"""Read-only listings and movie credits, independent of ticket inventory."""
import json, os, re, time
from functools import lru_cache
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from flask import abort

def safe_url(value):
    try:
        p=urlsplit(value)
        return value if p.scheme=='https' and p.hostname and not p.username else ''
    except (ValueError,TypeError,AttributeError):
        return ''

@lru_cache(maxsize=100)
def download(url, token, period):
    if not safe_url(url):
        raise ValueError('HTTPS required')
    headers={'Accept':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    with urlopen(Request(url,headers=headers),timeout=4) as response:
        return json.loads(response.read(2000000))

def match_movie(x):
    from urllib.parse import urlencode
    token=os.getenv('TMDB_TOKEN')
    if not token or not x.get('year') or not x.get('language'):return None
    query=urlencode(dict(query=x['title'],primary_release_year=x['year']))
    data=download('https://api.themoviedb.org/3/search/movie?'+query,token,int(time.time()/86400))
    matches=[m['id'] for m in data.get('results',[]) if
             m.get('original_language')==x['language'] and
             str(m.get('release_date',''))[:4]==str(x['year']) and
             x['title'].strip().casefold() in [str(m.get(k,'')).strip().casefold() for k in ('title','original_title')]]
    return matches[0] if len(matches)==1 else None

def movie_info(mid):
    key=os.getenv('TMDB_TOKEN')
    if not key or not str(mid).isdigit():return {}
    data=download('https://api.themoviedb.org/3/movie/'+str(mid)+'?append_to_response=credits,videos,reviews',key,int(time.time()/3600))
    trailer=next((v['key'] for v in data['videos']['results'] if v.get('official') and v.get('site')=='YouTube' and v.get('type')=='Trailer' and re.fullmatch('[A-Za-z0-9_-]{11}',v.get('key',''))),None)
    path=data.get('poster_path') or ''
    back=data.get('backdrop_path') or ''
    return dict(backdrop='https://image.tmdb.org/t/p/original'+back if re.fullmatch('/[a-zA-Z0-9_.-]+',back) else '',
        poster='https://image.tmdb.org/t/p/w500'+path if re.fullmatch('/[a-zA-Z0-9_.-]+',path) else '',
        trailer='https://www.youtube.com/watch?v='+trailer if trailer else '',
        portraits=[dict(name=x['name'],url='https://image.tmdb.org/t/p/w185'+x['profile_path']) for x in data['credits']['cast'][:6] if re.fullmatch('/[a-zA-Z0-9_.-]+',x.get('profile_path') or '')],
        cast=[x['name'] for x in data['credits']['cast'][:6]], rating=data.get('vote_average') if data.get('vote_count') else None,
        reviews=[dict(author=x['author'],text=x['content'][:350]) for x in data['reviews']['results'][:2]],
        overview=data.get('overview','')[:400],source='https://www.themoviedb.org/movie/'+str(mid))

def register_content(app,shows):
    @app.get('/discover/play/<int:show>')
    def play(show):
        from play_reviews import lookup
        x=shows.get(show)
        if not x or x['kind']!='Movie':abort(404)
        return lookup(x['title'])

    @app.get('/discover/movie/<int:show>')
    def movie(show):
        x=shows.get(show)
        if not x or x['kind']!='Movie':abort(404)
        try:
            ids=json.loads(os.getenv('TMDB_IDS','{}'))
            mid=ids.get(x['title']) or match_movie(x)
            info=movie_info(mid)
            if info:
                item=download('https://api.themoviedb.org/3/movie/'+str(mid)+'?append_to_response=credits,videos,reviews',os.environ['TMDB_TOKEN'],int(time.time()/3600))
                if item.get('title') and x['title'].strip().casefold() not in [str(item.get(k,'')).strip().casefold() for k in ('title','original_title')]:return {}
                if x.get('year') and str(x['year'])!=str(item.get('release_date',''))[:4]:return {}
                if x.get('language') and x['language']!=item.get('original_language'):return {}
            return info
        except Exception:
            return {'unavailable':True},503

    @app.get('/discover/listings')
    def listings():
        from providers import combined
        return combined(partner)

    def partner():
        url=os.getenv('LISTINGS_URL')
        now=int(time.time())
        if not url:return dict(configured=False,items=[])
        try:
            rows=download(url,os.getenv('LISTINGS_TOKEN'),now//60)['items']
            result=[]
            for r in rows[:500]:
                if r.get('kind') not in ('Movie','Sport') or not safe_url(r.get('url')):continue
                if type(r.get('ends')) not in (float,int) or r['ends']<=now:continue
                item={k:str(r[k])[:150] for k in ('title','venue','city','kind','when','status')}
                result.append(dict(item,url=r['url'],poster=safe_url(r.get('poster')),trailer=safe_url(r.get('trailer'))))
            return dict(configured=True,items=result)
        except Exception:
            return dict(configured=True,items=[],unavailable=True),503
