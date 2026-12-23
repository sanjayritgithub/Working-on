"""Opt-in Google Play Movies reviews via SerpApi. Only mapped catalog IDs."""
import json,os,re,time
from urllib.parse import urlencode
from urllib.request import urlopen
from functools import lru_cache
from threading import Lock

guards=[Lock() for _ in range(32)]
@lru_cache(maxsize=2)
def shared(url):
    import redis
    return redis.Redis.from_url(url,socket_timeout=.3,socket_connect_timeout=.3)

@lru_cache(maxsize=256)
def fetch(product,region,hour,language='en'):
    query=urlencode(dict(engine='google_play_product',store='movies',product_id=product,
                         gl=region,hl=language,api_key=os.environ['SERPAPI_KEY']))
    try:
        with urlopen('https://serpapi.com/search.json?'+query,timeout=5) as r:
            data=json.loads(r.read(2000000))
        if 'error' in data:return {}
        info=data['product_info']
        reviews=[]
        for item in data.get('reviews',[])[:20]:
            if item.get('snippet'):
                reviews.append(dict(author=str(item.get('title') or 'Google Play user')[:100],
                    text=str(item['snippet'])[:1200],date=str(item.get('date',''))[:32],rating=item.get('rating')))
        return dict(title=info['title'],rating=info.get('rating'),count=info.get('reviews'),reviews=reviews)
    except Exception:
        return {}

def lookup(title):
    try:product=json.loads(os.getenv('GOOGLE_PLAY_MOVIES') or '{}').get(title)
    except (ValueError,AttributeError):return {}
    if not isinstance(product,str) or not re.fullmatch('[A-Za-z0-9_-]{3,128}',product):return {}
    source='https://play.google.com/store/movies/details?id='+product
    if not os.getenv('SERPAPI_KEY'):return dict(source=source)
    region=os.getenv('PLAY_REGION') or 'in'
    language=os.getenv('PLAY_LANGUAGE') or 'en'
    key=f'sv:play:v6:{region}:{language}:{product}'
    url=os.getenv('REDIS_URL')
    with guards[hash(product)%len(guards)]:
        data=None
        if url:
            try:data=json.loads(shared(url).get(key) or 'null')
            except Exception:pass
        if not data:
            data=fetch(product,region,int(time.time()/3600),language)
            if url and data:
                try:shared(url).setex(key,3600,json.dumps(data))
                except Exception:pass
    if not data:return dict(source=source)
    if str(data['title']).strip().casefold()!=title.strip().casefold():return {}
    return dict(data,source=source)
