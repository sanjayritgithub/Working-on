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
    pool=ConnectionPool(URL,min_size=1,max_size=int(os.getenv("PG_POOL_MAX") or 20),timeout=10,
        kwargs=dict(row_factory=rows,connect_timeout=5))
class PG:
    def __init__(self,show=None):
        self.conn=pool.getconn()
        try:
            if show is None:
                self.conn.execute("select pg_advisory_xact_lock(871236)")
            else:
                # Legacy payment and admin transactions retain exclusive access.
                self.conn.execute("select pg_advisory_xact_lock_shared(871236)")
                self.conn.execute("select pg_advisory_xact_lock(%s::bigint)",(-show-1,))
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
def connect(db,init=False,show=None):
    c=PG(show) if URL else sqlite3.connect(db,timeout=20,isolation_level=None)
    try:
        if not URL:
            c.row_factory=sqlite3.Row
            if not init:c.execute('begin immediate')
        if not init and show is not None:
            c.execute("update tickets set state='expired' where show=? and state='held' and until<=?",(show,time.time()))
        elif not init:c.execute("update tickets set state='expired' where state='held' and until<=?",(time.time(),))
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

def already_taken(show,seats):
    """Cheap rejection only. Every successful hold still requires the locked transaction."""
    if not URL or not isinstance(seats,list) or not 1<=len(seats)<=20 or not all(isinstance(k,str) for k in seats):
        return False
    with pool.connection() as conn:
        return conn.execute("""select 1 from tickets where show=%s and seat=any(%s)
              and (state in ('used','paid','refunding') or (state='held' and until>%s))
              limit 1""",(show,seats,time.time())).fetchone() is not None
