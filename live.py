

from websockets.sync.server import serve
from websockets.exceptions import ConnectionClosed
from threading import Thread
import sqlite3
import time


def start(db):

    def watch(ws):

        try:
            listen(ws)

        except ConnectionClosed:
            pass


    def listen(ws):

        with sqlite3.connect(
            db,
            timeout=4
        ) as con:

            show = None
            last = None

            while True:

                try:

                    message = ws.recv(
                        timeout=0.65
                    )

                    if (
                        not message.isdigit()
                        or len(message) > 15
                    ):
                        return

                    show = int(message)

                    last = None

                except TimeoutError:

                    pass


                if show is None:
                    continue


                rows = con.execute(
                    """
                    SELECT seat
                    FROM tickets

                    WHERE show = ?

                    AND (
                        state IN ('paid','used')

                        OR (
                            state = 'held'
                            AND until > ?
                        )
                    )

                    ORDER BY seat
                    """,

                    (
                        show,
                        time.time()
                    )

                ).fetchall()


                if rows != last:

                    ws.send(str(show))

                last = rows


    try:

        server = serve(

            watch,

            "127.0.0.1",

            8097,

            max_size=64,

            origins=[

                "http://127.0.0.1:8095",

                "http://localhost:8095"
            ]
        )

    except OSError:

        print(
            "WebSocket unavailable. "
            "Using normal refresh."
        )

        return


    Thread(

        target=server.serve_forever,

        daemon=True

    ).start()

