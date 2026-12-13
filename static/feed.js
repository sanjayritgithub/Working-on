

if (["localhost", "127.0.0.1"].includes(
    location.hostname
)) {

    function connect() {

        const socket = new WebSocket(
            "ws://127.0.0.1:8097"
        );

        let id;

        const timer = setInterval(() => {

            const next = String(
                window.seatFeed?.() || ""
            );

            if (
                next &&
                next !== id &&
                socket.readyState === 1
            ) {

                socket.send(next);

                id = next;
            }

        }, 400);


        socket.onmessage = event => {

            if (
                event.data ===
                String(window.seatFeed())
            ) {

                window.seatRefresh()
                    .catch(console.warn);
            }
        };


        socket.onclose = () => {

            clearInterval(timer);

            setTimeout(connect, 5000);
        };
    }

    connect();
}

