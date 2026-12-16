import os,sqlite3,time
from contextlib import contextmanager
from dotenv import load_dotenv
load_dotenv()
URL=os.getenv('DATABASE_URL')
class Row(dict):
    def __getitem__(self,k):
        return list(self.values())[k] if isinstance(k,int) else super().__getitem__(k)
def rows(cur):
    keys=[col.name for col in cur.description] if cur.description else []
    return lambda vals:Row(zip(keys,vals))
if URL:
    from psycopg_pool import ConnectionPool
    pool=ConnectionPool(URL,min_size=1,max_size=20,timeout=10,
        kwargs=dict(row_factory=rows,connect_timeout=5))
class PG:
    def __init__(self):
        self.conn=pool.getconn()
        try:self.conn.execute("select pg_advisory_xact_lock(871236)")
        except Exception:
            self.close()
            raise
    def close(self):
        try:self.conn.rollback()
        finally:pool.putconn(self.conn)
    def execute(self,q,args=()):
        return self.conn.execute(q.replace('?','%s').replace('rowid','seq'),args)
    def executemany(self,q,args):
        return self.conn.cursor().executemany(q.replace('?','%s'),args)
    def executescript(self,q):
        for s in q.split(';'):
            if not s.strip() or 'pragma ' in s:continue
            self.execute(s.replace('line(id integer primary key','line(id bigserial primary key').replace('show integer','show bigint').replace(' real',' double precision').replace('digest text','digest bytea'))
    def __getattr__(self,k):return getattr(self.conn,k)
@contextmanager
def connect(db,init=False):
    c=PG() if URL else sqlite3.connect(db,timeout=20,isolation_level=None)
    try:
        if not URL:
            c.row_factory=sqlite3.Row
            if not init:c.execute('begin immediate')
        if not init:c.execute("update tickets set state='expired' where state='held' and until<=?",(time.time(),))
        yield c
        c.commit()
    finally:c.close()
from functools import lru_cache
@lru_cache(maxsize=1)
def cache():
    import redis
    return redis.Redis.from_url(os.environ['REDIS_URL'],socket_timeout=2,socket_connect_timeout=2)
def lock(show,seats):
    if not os.getenv('REDIS_URL'):return None
    import redis,secrets
    r=cache()
    keys=[f'sv:{show}:{seat}' for seat in seats]
    tag=secrets.token_hex(16)
    ok=r.eval("""for _,k in ipairs(KEYS) do if redis.call('exists',k)==1 then return 0 end end
    for _,k in ipairs(KEYS) do redis.call('set',k,ARGV[1],'EX',15) end return 1""",len(keys),*keys,tag)
    if not ok:raise ValueError('Seat locked')
    def release():
        try:r.eval("for _,k in ipairs(KEYS) do if redis.call('get',k)==ARGV[1] then redis.call('del',k) end end",len(keys),*keys,tag)
        except redis.RedisError:pass
    return release
CONFLICT=sqlite3.IntegrityError
if URL:
    import psycopg
    CONFLICT=psycopg.errors.UniqueViolation
