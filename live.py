import os

from websockets.sync.server import serve
from websockets.exceptions import ConnectionClosed
from threading import Thread
import store,time

def start(db):
    def watch(ws):
        try:listen(ws)
        except ConnectionClosed:pass
    def listen(ws):
    
        show=None
        last=None
        while True:
            try:
                message=ws.recv(timeout=.65)
                if not message.isdigit() or len(message)>15:return
                show=int(message)
                last=None
            except TimeoutError:pass
            if show is None:continue
            with store.connect(db) as c:rows=[(x[0],x[1]) for x in c.execute("""select seat,state from tickets where show=? and
              (state in ('paid','used','refunding') or (state='held' and until>?))
              order by seat""",(show,time.time())).fetchall()]
            if rows!=last:ws.send(str(show))
            last=rows
    try:
        server=serve(watch,os.getenv('SV_BIND','127.0.0.1'),8097,max_size=64,
            origins=['http://127.0.0.1:8095','http://localhost:8095'])
    except OSError:
        print("WebSocket unavailable. Using normal refresh.")
        return
    Thread(target=server.serve_forever,daemon=True).start()
