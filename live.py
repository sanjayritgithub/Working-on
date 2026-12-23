"""One availability query per active show per refresh, shared across viewers."""
import os,time,threading
from websockets.sync.server import serve
from websockets.exceptions import ConnectionClosed
import store

def start(db):
    from catalog import by_id
    subscriptions={}
    guard=threading.Lock()
    origins=[os.environ['PUBLIC_ORIGIN']] if os.getenv('SV_ENV')=='production' else ['http://127.0.0.1:8095','http://localhost:8095']
    def watch(ws):
        try:
            for message in ws:
                if not isinstance(message,str) or not message.isdecimal() or len(message)>15:return
                show=int(message)
                if show not in by_id:return
                with guard:subscriptions[ws]=(show,None)
        except ConnectionClosed:pass
        finally:
            with guard:subscriptions.pop(ws,None)
    def refresh():
        while True:
            time.sleep(.65)
            with guard:clients=list(subscriptions.items())
            if not clients:continue
            states={}
            try:
                with store.connect(db,init=True) as c:
                    for show in {s for _,(s,_) in clients}:
                        states[show]=tuple((r[0],r[1]) for r in c.execute("""select seat,state from tickets where show=? and
                          (state in ('paid','used','refunding') or (state='held' and until>?)) order by seat""",(show,time.time())))
                        states[show]+=tuple((r[0],r[1]) for r in c.execute("select seat,expires from previews where show=? and expires>? order by seat",(show,time.time())))
            except Exception:
                print('Seat feed retrying database',flush=True)
                continue
            for ws,(show,previous) in clients:
                if states[show]==previous:continue
                try:ws.send(str(show))
                except (ConnectionClosed,OSError):continue
                with guard:
                    if subscriptions.get(ws)==(show,previous):subscriptions[ws]=(show,states[show])
    server=serve(watch,os.getenv('SV_BIND','127.0.0.1'),8097,max_size=64,origins=origins)
    for fn in (server.serve_forever,refresh):threading.Thread(target=fn,daemon=True).start()
    return server
