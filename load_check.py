"""Isolated HTTP demo. No configurable remote target or real payment requests."""
import asyncio,os,time,tempfile,json,collections,statistics
from threading import Thread
from waitress import create_server

async def run(n):
    with tempfile.TemporaryDirectory() as folder:
        os.environ.update(SEAT_DB=folder+'/test.db',SV_ENV='local',PAYMENTS='demo',DELIVERY='terminal',
            SV_TESTING='1',DATABASE_URL=os.getenv('SV_EMPTY_TEST_DB',''),REDIS_URL=os.getenv('SV_TEST_REDIS',''),SALE_SLOTS=str(n+1))
        import app
        show=app.events[8]['id']
        with app.transaction() as c:
            if c.execute('select count(*) from tickets').fetchone()[0]:raise RuntimeError('Use an empty test database')
        server=create_server(app.app,host='127.0.0.1',port=0,threads=16,connection_limit=1500,backlog=1500,asyncore_use_poll=True)
        Thread(target=server.run,daemon=True).start()
        async def attempt():
            start=time.monotonic()
            try:
                reader,writer=await asyncio.open_connection('127.0.0.1',server.effective_port)
                body=json.dumps(dict(show=show,seats=['A2'])).encode()
                writer.write(b'POST /api/hold HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: %d\r\n\r\n'%len(body)+body)
                await writer.drain()
                data=await asyncio.wait_for(reader.read(),90)
                writer.close()
                status=int(data.split()[1])
                if status==409 and b'Seat taken' not in data:status='other conflict'
            except Exception as e:status=type(e).__name__
            return status,time.monotonic()-start
        try:
            start=time.monotonic()
            results=await asyncio.gather(*(attempt() for _ in range(n)))
            counts=collections.Counter(x for x,_ in results)
            latencies=sorted(t for _,t in results)
            print(json.dumps(dict(clients=n,status=dict(counts),seconds=round(time.monotonic()-start,3),
                 p50=round(statistics.median(latencies),3),p95=round(latencies[int(.95*n)],3))))
            with app.transaction() as c:
                assert c.execute("select count(*) from tickets where state='held'").fetchone()[0]==1
            assert counts[200]==1 and counts[409]==n-1
        finally:server.close()
if __name__=='__main__':
    import logging
    logging.disable(logging.WARNING)
    asyncio.run(run(1000))
