"""Check configured services without sending payments or issuing bookings."""
import argparse,os,json,secrets
from dotenv import dotenv_values

def services():
    import psycopg,redis
    with psycopg.connect(os.environ['DATABASE_URL'],connect_timeout=5) as c:
        c.execute("set local statement_timeout='4s'")
        if not c.execute("select to_regclass('tickets'),to_regclass('previews')").fetchone()[1]:raise ValueError('Schema missing')
        c.execute('select 1 from tickets limit 1')
    r=redis.Redis.from_url(os.environ['REDIS_URL'],socket_timeout=3,socket_connect_timeout=3)
    k='sv:health:'+secrets.token_hex(16)
    if not r.set(k,'ok',ex=10,nx=True) or r.get(k)!=b'ok':raise ValueError('Redis check failed')
    r.delete(k)
    print('PostgreSQL schema and Redis temporary key check passed')

def movies():
    from providers import movies as listings
    from enrichment import movie_info
    token=os.environ.get('TMDB_TOKEN','').strip()
    if not token:raise SystemExit('Set TMDB_TOKEN in your private settings')
    films=list(listings(token))
    print('India now playing results',len(films))
    failed=False
    for title,mid in json.loads(os.getenv('TMDB_IDS') or '{}').items():
        info=movie_info(mid)
        from enrichment import download
        import time
        data=download('https://api.themoviedb.org/3/movie/'+str(mid)+'?append_to_response=credits,videos,reviews',token,int(time.time()/3600))
        matches=title.strip().casefold() in [str(data.get(k,'')).strip().casefold() for k in ('title','original_title')]
        print(title,'matched' if matches else 'CHECK TITLE', 'poster',bool(info.get('poster')),'trailer',bool(info.get('trailer')))
        failed|=not matches
    if failed:raise SystemExit('Review title mappings before publishing')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('task',choices=['services','movies'])
    p.add_argument('--file')
    a=p.parse_args()
    if a.file:
        from pathlib import Path
        if not Path(a.file).is_file():raise SystemExit('Private configuration missing')
        os.environ.update({k:v for k,v in dotenv_values(a.file,interpolate=False).items() if v is not None})
    try:globals()[a.task]()
    except Exception as exc:raise SystemExit(a.task+' check failed ('+type(exc).__name__+'). Check service access and settings.') from None
