from pathlib import Path
import shutil
import tempfile
import subprocess
import re


base = Path(__file__).resolve().parent

out = {}


def edit(f, a, b):

    p = base / f

    text = out.get(
        p,
        p.read_text()
    )

    if a == "setup();\nresize();" and a not in text:

        match = re.search(
            r"setup\(\);\s*resize\(\);",
            text
        )

        if not match:
            raise SystemExit(
                "Cannot find stadium setup"
            )

        a = match[0]

    if text.count(a) != 1:

        raise SystemExit(
            f"Check {f} near {a[:40]}. "
            "Nothing written."
        )

    out[p] = text.replace(a, b)


def add(f, text):

    p = base / f

    if p.exists():

        raise SystemExit(
            f"{f} already exists"
        )

    out[p] = text


def append(f, text):

    p = base / f

    out[p] = out.get(
        p,
        p.read_text()
    ) + "\n" + text


w = "static/world.js"

s = "static/stadium.js"


if "focusBand" not in (base / w).read_text():

    raise SystemExit(
        "Apply camera.py first"
    )


# ======================================
# WEBSOCKET DEPENDENCY
# ======================================

edit(

    "requirements.txt",

    "waitress>=3,<4",

    "waitress>=3,<4\nwebsockets>=14,<17"
)


edit(

    "app.py",

    "    from waitress import serve",

    """    from waitress import serve
    from live import start
    start(db)"""
)


# ======================================
# LIVE SEAT AVAILABILITY SERVER
# ======================================

add("live.py", '''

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

''')


# ======================================
# CONNECT THREE.JS MODULES
# ======================================

for filename in [w, s]:

    edit(

        filename,

        "import * as T from",

        'import {viewer,glow} from "./viewer.js";\n'
        'import * as T from'
    )


edit(

    "static/app.js",

    "\ninit().then(",

    """

window.seatFeed = () => e?.id;

window.seatRefresh = () => refresh();

init().then("""
)


edit(

    "static/index.html",

    '<script src="/static/app.js">',

    '<script defer src="/static/feed.js"></script>'
    '<script src="/static/app.js">'
)


edit(

    s,

    "async function sync() {",

    """

window.seatFeed = () => show;

window.seatRefresh = () => sync();

import("./feed.js");

async function sync() {
"""
)


# ======================================
# WEBSOCKET FRONTEND
# ======================================

add("static/feed.js", """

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

""")
add("static/viewer.js", r"""

import * as T from "./three.module.min.js";


/* =====================================
   ANIMATED SEAT SELECTION GLOW
===================================== */

export function glow(scene, points, render) {

    if (
        !points.length ||
        matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches
    ) return;


    const group = new T.Group();

    const geometry = new T.RingGeometry(
        0.41,
        0.51,
        32
    );

    const material = new T.MeshBasicMaterial({

        color: 0x89ffce,

        transparent: true,

        depthTest: false,

        side: T.DoubleSide
    });


    for (const point of points) {

        const ring = new T.Mesh(
            geometry,
            material
        );

        ring.position.copy(point);

        ring.rotation.x = -Math.PI / 2;

        ring.renderOrder = 99;

        group.add(ring);
    }


    scene.add(group);

    const start = performance.now();


    function pulse() {

        const t = Math.min(

            1,

            (performance.now() - start) / 900
        );

        material.opacity = 1 - t;

        group.children.forEach(object => {

            object.scale.setScalar(
                0.7 + t
            );
        });


        if (t < 1) {

            requestAnimationFrame(pulse);

        } else {

            scene.remove(group);

            geometry.dispose();

            material.dispose();
        }

        render();
    }

    pulse();
}


/* =====================================
   INTERACTIVE VIEWER
===================================== */

export function viewer(o) {

    const {
        host,
        cam,
        canvas
    } = o;


    const ui = document.createElement("div");

    ui.className = "svTools";


    ui.innerHTML = `

        <button title="Fullscreen">
            ⛶
        </button>

        <button>
            Reset
        </button>

        <button>
            Best view
        </button>

        <button>
            ☆ Save
        </button>

        <button>
            Recall
        </button>

        <button>
            Speakers
        </button>

        <span></span>

        <div class="svTip" hidden></div>

    `;


    host.append(ui);


    /* =================================
       PREMIUM CONTROL DESIGN
    ================================= */

    document.head.insertAdjacentHTML(

        "beforeend",

        `
        <style>

        #scene .svTools {

            position: absolute;

            top: 8px;

            left: 8px;

            z-index: 7;

            display: flex;

            flex-wrap: wrap;

            gap: 4px;

            max-width: calc(100% - 174px);

            pointer-events: none;
        }

        #scene .svTools button,
        #scene .svTools span,
        #scene .svTools .svTip {

            position: static;

            transform: none;

            pointer-events: auto;

            width: auto;

            height: auto;

            font: 600 12px system-ui;

            border-radius: 14px;

            color: white;

            background: #10172ceb;

            padding: 7px 10px;

            border: 1px solid #ffffff30;

            backdrop-filter: blur(16px);
        }

        #scene .svTools button:hover {

            background: #7144e8;

            border-color: #a98aff;
        }

        #scene .svTools span:empty {

            display: none;
        }

        #scene .svTools .svTip {

            position: fixed;

            z-index: 12;

            pointer-events: none;

            color: #afffe1;

            box-shadow: 0 8px 28px #00000050;
        }

        #scene:fullscreen,
        #scene.expanded {

            position: fixed !important;

            inset: 0 !important;

            height: 100dvh !important;

            width: 100vw !important;

            z-index: 999;

            background: #090b14;
        }

        #scene canvas {

            touch-action: none !important;
        }

        .svGlow {

            animation: svPulse .65s ease-out;
        }

        @keyframes svPulse {

            40% {

                filter: brightness(1.4);

                box-shadow:
                    inset 0 0 30px #80ffcc;
            }
        }

        @media(max-width: 640px) {

            #scene .svTools {

                max-width: 56%;
            }

            #scene .svTools button,
            #scene .svTools span {

                font-size: 10px;

                padding: 5px;
            }
        }

        </style>
        `
    );


    const [

        full,

        reset,

        best,

        save,

        recall,

        sound

    ] = ui.querySelectorAll("button");


    const note = ui.querySelector("span");

    const tip = ui.querySelector(".svTip");


    sound.hidden = !o.sound;


    const key = () =>

        "sv-favourite-" + o.id();


    /* =================================
       FULL SCREEN
    ================================= */

    full.onclick = async () => {

        if (document.fullscreenElement) {

            return document.exitFullscreen();
        }


        if (host.classList.contains("expanded")) {

            host.classList.remove("expanded");

            return;
        }


        try {

            await host.requestFullscreen();

        } catch {

            host.classList.add("expanded");
        }
    };


    document.addEventListener(

        "keydown",

        event => {

            if (event.key === "Escape") {

                host.classList.remove(
                    "expanded"
                );
            }
        }
    );


    reset.onclick = o.reset;


    /* =================================
       BEST SEAT RECOMMENDATION
    ================================= */

    best.onclick = () => {

        const id = o.best();

        if (id) {

            o.preview(id);

        } else {

            note.textContent =
                "No available position";
        }
    };


    /* =================================
       SAVE FAVOURITE VIEW
    ================================= */

    save.onclick = () => {

        const id = o.current();

        if (id) {

            localStorage.setItem(

                key(),

                JSON.stringify(id)
            );
        }

        note.textContent = id

            ? "★ Saved"

            : "Preview a seat first";
    };


    recall.onclick = () => {

        const id = JSON.parse(

            localStorage.getItem(key())

            || "null"
        );

        if (id) {

            o.preview(id);

        } else {

            note.textContent =
                "No saved view";
        }
    };


    sound.onclick = () => {

        if (o.sound) {

            note.textContent = o.sound();
        }
    };


    let points = new Map();

    let moved = false;

    let pending;

    let last;

    let stamp = 0;


    /* =================================
       CAMERA ZOOM
    ================================= */

    function zoom(scale) {

        o.stop();

        cam.zoom = T.MathUtils.clamp(

            cam.zoom * scale,

            0.4,

            3
        );

        cam.updateProjectionMatrix();

        o.draw();

        note.textContent =

            cam.zoom.toFixed(2) + "×";
    }


    /* =================================
       MOUSE-WHEEL ZOOM
    ================================= */

    host.addEventListener(

        "wheel",

        event => {

            if (

                !o.active() ||

                ui.contains(event.target)

            ) return;


            event.preventDefault();

            zoom(

                Math.exp(
                    -event.deltaY * 0.0015
                )
            );
        },

        { passive: false }
    );


    /* =================================
       MOBILE PINCH DISTANCE
    ================================= */

    const gap = () => {

        const [a, b] = [
            ...points.values()
        ];

        return Math.hypot(

            a.x - b.x,

            a.y - b.y
        );
    };


    function hit(event) {

        const rect =
            canvas.getBoundingClientRect();

        return o.hit(

            2 *
            (event.clientX - rect.left) /
            rect.width - 1,

            1 -
            2 *
            (event.clientY - rect.top) /
            rect.height
        );
    }


    /* =================================
       POINTER START
    ================================= */

    host.addEventListener(

        "pointerdown",

        event => {

            if (

                !o.active() ||

                ui.contains(event.target) ||

                event.target.closest("button")

            ) return;


            if (!points.size) {

                moved = false;
            }


            points.set(

                event.pointerId,

                {

                    x: event.clientX,

                    y: event.clientY
                }
            );


            host.setPointerCapture(
                event.pointerId
            );


            if (points.size > 1) {

                moved = true;

                clearTimeout(pending);

                pending = null;
            }
        },

        true
    );


    /* =================================
       PRICE TOOLTIP AND CAMERA DRAG
    ================================= */

    host.addEventListener(

        "pointermove",

        event => {

            if (

                !o.active() ||

                ui.contains(event.target)

            ) {

                tip.hidden = true;

                return;
            }


            const previous = points.get(
                event.pointerId
            );


            if (!previous) {

                if (

                    event.pointerType !== "mouse" ||

                    event.target.closest("button")

                ) return;


                const id = hit(event);

                tip.hidden = !id;


                if (id) {

                    tip.textContent =
                        o.label(id);

                    tip.style.left =

                        Math.min(

                            innerWidth - 165,

                            event.clientX + 12

                        ) + "px";


                    tip.style.top =

                        Math.max(

                            0,

                            event.clientY - 45

                        ) + "px";
                }

                return;
            }


            tip.hidden = true;


            const dx =
                event.clientX - previous.x;

            const dy =
                event.clientY - previous.y;


            // Two-finger pinch

            if (points.size === 2) {

                const oldDistance = gap();


                points.set(

                    event.pointerId,

                    {

                        x: event.clientX,

                        y: event.clientY
                    }
                );


                if (oldDistance > 3) {

                    zoom(
                        gap() / oldDistance
                    );
                }

            } else if (

                moved ||

                Math.hypot(dx, dy) > 5

            ) {

                moved = true;

                clearTimeout(pending);

                pending = null;


                points.set(

                    event.pointerId,

                    {

                        x: event.clientX,

                        y: event.clientY
                    }
                );


                o.stop();

                o.pan(dx, dy);
            }
        }
    );


    host.addEventListener(

        "pointerleave",

        () => tip.hidden = true
    );


    host.addEventListener(

        "pointercancel",

        event => {

            points.delete(
                event.pointerId
            );

            moved = true;
        }
    );


    /* =================================
       SINGLE CLICK AND DOUBLE CLICK
    ================================= */

    host.addEventListener(

        "pointerup",

        event => {

            if (

                !points.delete(event.pointerId) ||

                moved ||

                !o.active()

            ) return;


            const id =

                event.target.dataset.key ||

                hit(event);


            if (!id) return;


            tip.hidden = true;

            o.stop();


            const time = performance.now();


            // Double click = preview only

            if (

                time - stamp < 320 &&

                id === last

            ) {

                clearTimeout(pending);

                pending = null;

                stamp = 0;

                o.preview(id);

                return;
            }


            if (pending) {

                clearTimeout(pending);

                if (

                    o.active() &&

                    last !== id

                ) {

                    o.select(last);
                }
            }


            last = id;

            stamp = time;


            const show = o.id();


            // Single click = add to cart

            pending = setTimeout(() => {

                if (

                    o.active() &&

                    o.id() === show

                ) {

                    o.select(id);
                }

                pending = null;

            }, 320);
        }
    );


    host.addEventListener(

        "click",

        event => {

            if (

                o.active() &&

                (

                    event.target === canvas ||

                    event.target.classList.contains(
                        "seatNumber"
                    )
                )

            ) {

                event.stopImmediatePropagation();

                event.preventDefault();
            }
        },

        true
    );


    canvas.onpointerdown = null;

    canvas.onpointermove = null;


    return {

        ui,

        note,

        sound,

        refresh: () => {

            ui.hidden = !o.active();

            ui.style.display =

                ui.hidden
                    ? "none"
                    : "flex";
        }
    };
}

""")
edit(

    w,

    "export function color(busy, picks) {",

    """

export function color(busy, picks) {

  unavailable = busy;

  const added = picks.filter(

    id => !selected.includes(id)
  );

  selected = [...picks];


  if (e.model && added.length) {

    glow(

      scene,

      added.map(

        id => pos(e.seats[id]).add(

          v(0, 0.74, 0)
        )
      ),

      animate
    );
  }


  tools.refresh();

  tools.sound.hidden =
    e.model !== 1;

"""
)


edit(

    w,

    "  renderer.render(scene, cam);",

    """

  renderer.render(scene, cam);

  if (current) coverage();

"""
)


edit(

    w,

    "  scene.add(backs);",

    """

  if (e.model === 1) {

    recliners();
  }

  scene.add(backs);

"""
)


edit(

    w,

    "  e = event;",

    """

  e = event;

  soundGroup = null;

  lastSelection = "";

"""
)


edit(

    w,

    "  zones = [];",

    """

  zones = [];

  if (!e.model) {

    for (const x of [-12, 12]) {

      const light = new T.PointLight(

        0xc856ff,

        230,

        40
      );

      light.position.set(
        x,
        9,
        2
      );

      light.userData.showLight = true;

      scene.add(light);
    }
  }

"""
)


append(w, r"""

let unavailable = new Set();

let selected = [];

let soundGroup;

let lastSelection = "";


/* =====================================
   CINEMA RECLINER MODELS
===================================== */

function recliners() {

    const parts = [

        [-0.34, 0.59, 0, 0.10, 0.23, 0.67],

        [0.34, 0.59, 0, 0.10, 0.23, 0.67],

        [0, 1.04, 0.29, 0.59, 0.23, 0.20],

        [0, 0.29, -0.37, 0.62, 0.26, 0.18]
    ];


    for (

        const [x, y, z, width, height, depth]

        of parts

    ) {

        const mesh = new T.InstancedMesh(

            new T.BoxGeometry(

                width,

                height,

                depth
            ),

            new T.MeshStandardMaterial({

                color: 0x593456,

                roughness: 0.85
            }),

            ids.length
        );


        ids.forEach((id, index) => {

            const position =
                pos(e.seats[id]);

            position.add(
                v(x, y, z)
            );

            mesh.setMatrixAt(

                index,

                new T.Matrix4()
                    .makeTranslation(
                        ...position.toArray()
                    )
            );
        });


        scene.add(mesh);
    }
}


/* =====================================
   SCREEN COVERAGE ESTIMATION
===================================== */

function coverage() {

    const width = [

        32,

        18,

        9

    ][e.model];


    let inside = 0;


    for (let x = 0; x < 20; x++) {

        for (let y = 0; y < 10; y++) {

            const point = v(

                (
                    (x + 0.5) / 20 - 0.5
                ) * width,

                1 +
                (y + 0.5) *
                width *
                0.046,

                -6.7

            ).project(cam);


            if (

                Math.max(

                    Math.abs(point.x),

                    Math.abs(point.y),

                    Math.abs(point.z)

                ) <= 1

            ) {

                inside++;
            }
        }
    }


    tools.note.textContent =

        inside / 2 +

        "% in frame · estimate";
}


/* =====================================
   BEST VIEWING ANGLE RECOMMENDATION
===================================== */

function score(id) {

    const seat = e.seats[id];


    const position = e.model

        ? pos(seat)

        : v(seat.x, 0, seat.z);


    const angle =

        2 *

        Math.atan(

            [16, 9, 4.5][e.model] /

            (position.z + 6.7)

        ) *

        180 / Math.PI;


    return (

        Math.abs(angle - 42) +

        2 * Math.abs(position.x) +

        (seat.limited ? 100 : 0)
    );
}


/* =====================================
   CONNECT THE 3D VIEWER
===================================== */

const tools = viewer({

    host,

    cam,

    canvas: renderer.domElement,


    active: () =>

        !!e &&

        document.body.classList.contains(
            "viewing"
        ),


    id: () => e.id,


    current: () => current,


    draw: animate,


    stop: () => window.stopTour(),


    reset: () => window.overview(),


    best: () => Object.keys(e.seats)

        .filter(

            id => !unavailable.has(id)
        )

        .sort(

            (a, b) => score(a) - score(b)

        )[0],


    label: id =>

        id +

        " · ₹" +

        e.seats[id].price +

        (
            unavailable.has(id)
                ? " · Taken"
                : ""
        ),


    hit(x, y) {

        if (

            current ||

            mode === "front"

        ) return;


        ray.setFromCamera(

            {x, y},

            cam
        );


        if (!e.model) {

            return ray

                .intersectObjects(zones)[0]

                ?.object.name;
        }


        return ids[

            ray.intersectObjects(

                [chairs, backs]

            )[0]?.instanceId
        ];
    },


    select(id) {

        if (e.model) {

            window.pick(id);

        } else {

            window.selectZone(id);
        }
    },


    preview(id) {

        if (

            !e.seats[id] ||

            unavailable.has(id)

        ) {

            return window.notify(
                "Unavailable"
            );
        }


        if (e.model) {

            window.inspectSeat(id);

        } else {

            window.showView(id);
        }
    },


    /* =================================
       CAMERA DRAG
    ================================= */

    pan(x, y) {

        if (current) {

            target

                .sub(goal)

                .applyAxisAngle(

                    v(0, 1, 0),

                    x * 0.008
                )

                .add(goal);


            target.y = T.MathUtils.clamp(

                target.y + y * 0.05,

                -10,

                18
            );

        } else {

            const scale =

                goal.distanceTo(target) /

                host.clientHeight /

                cam.zoom;


            const next = target.clone().add(

                v(

                    -x * scale,

                    0,

                    -y * scale
                )
            );


            const limit = e.model
                ? 14
                : 28;


            next.x = T.MathUtils.clamp(

                next.x,

                -limit,

                limit
            );


            next.z = T.MathUtils.clamp(

                next.z,

                0,

                e.model ? 18 : 54
            );


            goal.add(

                next.clone().sub(target)
            );

            target = next;
        }


        animate();
    },


    /* =================================
       SPEAKER VISUALIZATION
    ================================= */

    sound() {

        if (!soundGroup) {

            soundGroup = new T.Group();


            for (const x of [-1, 1]) {

                for (const z of [1, 6, 11, 16]) {

                    for (const h of [4, 7]) {

                        const speaker = new T.Mesh(

                            new T.BoxGeometry(

                                0.46,

                                0.74,

                                0.46
                            ),

                            new T.MeshBasicMaterial({

                                color:

                                    h === 7

                                    ? 0x60ffdf

                                    : 0xffbe65
                            })
                        );


                        speaker.position.set(

                            x * (
                                h === 7
                                    ? 4
                                    : 11
                            ),

                            h,

                            z
                        );


                        soundGroup.add(speaker);
                    }
                }
            }


            scene.add(soundGroup);

        } else {

            soundGroup.visible =
                !soundGroup.visible;
        }


        animate();


        return soundGroup.visible

            ? "Demo surround + overhead"

            : "Speakers off";
    }
});


tools.refresh();


/* =====================================
   SELECTION GLOW AND CONCERT ANIMATION
===================================== */

setInterval(() => {

    if (

        !tools.ui.isConnected ||

        !tools.ui.offsetWidth ||

        document.hidden

    ) return;


    const changed =

        lastSelection !== selected.join(",");


    lastSelection = selected.join(",");


    if (

        changed &&

        selected.length &&

        !matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches

    ) {

        host.classList.remove("svGlow");

        void host.offsetWidth;

        host.classList.add("svGlow");
    }


    if (

        !current &&

        tools.note.textContent.includes(
            "in frame"
        )

    ) {

        tools.note.textContent = "";
    }


    if (

        !e.model &&

        !matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches

    ) {

        const time = performance.now() / 900;


        scene.children.forEach(object => {

            // Moving concert lights

            if (object.userData.showLight) {

                object.position.x =

                    14 *

                    Math.sin(time + object.id);


                object.color.setHSL(

                    (
                        time * 0.12 +

                        object.id * 0.3

                    ) % 1,

                    0.9,

                    0.6
                );
            }


            // Crowd movement

            if (object.isPoints) {

                object.position.y =

                    0.12 *

                    Math.sin(

                        5 * time + object.id
                    );
            }
        });


        animate();
    }

}, 80);

""")
edit(

    s,

    "function camera() {",

    """

function camera() {

  sportTools?.refresh();

"""
)


edit(

    s,

    "setup();\nresize();",

    """

let sportTools;

setup();

resize();

"""
)


edit(

    s,

    "  cart.push(key);\n  }\n  tier = t;",

    """

  cart.push(key);

  requestAnimationFrame(() => {

    if (!flat) {

      glow(

        s,

        [seat(i, j, k, t)],

        tick
      );
    }
  });

  }

  tier = t;

"""
)


# ======================================
# SPORTS FIELD VISIBILITY ESTIMATION
# ======================================

edit(

    s,

    "  ren.render(s, cam);",

    """

  ren.render(s, cam);

  if (sportTools && pov) {

    const a = sport === 2
      ? 52.5
      : rx * 0.72;

    const b = sport === 2
      ? 34
      : rz * 0.7;


    let visible = 0;


    for (let i = 0; i < 20; i++) {

      for (let j = 0; j < 10; j++) {

        const point = v(

          a * (
            (i + 0.5) / 10 - 1
          ),

          0,

          b * (
            (j + 0.5) / 5 - 1
          )

        ).project(cam);


        if (

          Math.max(

            Math.abs(point.x),

            Math.abs(point.y),

            Math.abs(point.z)

          ) <= 1

        ) {

          visible++;
        }
      }
    }


    sportTools.note.textContent =

      visible / 2 +

      "% field in frame · est.";
  }

"""
)


# ======================================
# GLB MODEL LOADER
# ======================================

edit(

    s,

    "  s.add(chairs, chairBack);",

    """

  s.add(chairs, chairBack);

  if (venue.glb) {

    loadVenue(s);
  }

"""
)


edit(

    "static/stadium.html",

    '<script type="module"',

    '''

<script type="importmap">

{
    "imports": {

        "three": "/static/three.module.min.js"
    }
}

</script>

<script type="module"'''
)


append(s, r"""

/* =====================================
   LOAD CUSTOM STADIUM GLB
===================================== */

async function loadVenue(destination) {

    try {

        if (

            !/^\/static\/[\w/-]+\.glb$/i.test(
                venue.glb
            )

        ) {

            throw Error(
                "Use a local GLB model"
            );
        }


        const {GLTFLoader} = await import(

            "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js"
        );


        const loader = new GLTFLoader();


        const model = (

            await loader.loadAsync(
                venue.glb
            )

        ).scene;


        if (destination !== s) return;


        model.scale.setScalar(

            venue.scale || 1
        );


        model.position.fromArray(

            venue.offset || [0, 0, 0]
        );


        model.rotation.y =

            venue.rotation || 0;


        destination.add(model);

        tick();

    } catch (error) {

        console.warn(error);

        $("guide").textContent +=

            " · Using demo geometry";
    }
}


/* =====================================
   CONVERT SEAT ID INTO POSITION
===================================== */

function decode(id) {

    const section = parseInt(id);

    const code = id.split("-")[1];


    return [

        Math.floor(section / 100) - 1,

        section % 100 - 1,

        code.charCodeAt(0) - 65,

        Number(code.slice(1)) - 1
    ];
}


/* =====================================
   STADIUM VIEWER
===================================== */

if (!ren.fallback) {

    sportTools = viewer({

        host,

        cam,

        canvas: ren.domElement,


        active: () => !flat && !tour,


        id: () => show,


        current: () => seatKey(),


        stop: () => {

            clearTimeout(fieldTimer);
        },


        draw() {

            zoom = cam.zoom;

            tick();
        },


        reset() {

            zoom = 1;

            view("stadium");
        },


        label: id =>

            id +

            " · ₹" +

            cost(id) +

            (
                held.has(id)
                    ? " · Taken"
                    : ""
            ),


        /* =============================
           BEST SPORTS SEAT
        ============================= */

        best() {

            for (const t of [0, 1, 2]) {

                for (

                    const j of [
                        4, 3, 5, 2,
                        6, 1, 7, 0
                    ]

                ) {

                    for (

                        const i of [

                            4, 12, 3, 5,

                            11, 13, 0, 8,

                            1, 2, 6, 7,

                            9, 10, 14, 15
                        ]

                    ) {

                        for (

                            const k of [

                                5, 6, 4, 7,

                                3, 8, 2, 9,

                                1, 10, 0, 11
                            ]

                        ) {

                            const key = seatKey(

                                t,

                                i,

                                j,

                                k
                            );


                            if (

                                !held.has(key) &&

                                !restricted(
                                    t,
                                    j,
                                    k,
                                    i
                                )

                            ) {

                                return key;
                            }
                        }
                    }
                }
            }
        },


        /* =============================
           SEAT PREVIEW
        ============================= */

        preview(id) {

            if (held.has(id)) {

                $("status").textContent =
                    "Seat taken";

                return;
            }


            [
                tier,
                sector,
                r,
                n
            ] = decode(id);


            pov = true;

            zoom = 0.5;

            update();
        },


        /* =============================
           DIRECT SEAT SELECTION
        ============================= */

        select(id) {

            chooseSeat(
                ...decode(id)
            );
        },


        /* =============================
           THREE.JS RAYCASTING
        ============================= */

        hit(x, y) {

            if (pov || !chairMesh) return;


            ray.setFromCamera(

                {x, y},

                cam
            );


            const index = ray

                .intersectObjects(

                    [chairMesh, chairBack]

                )[0]?.instanceId;


            if (index != null) {

                return seatKey(

                    Math.floor(index / 1536),

                    Math.floor(index / 96) % 16,

                    Math.floor(index / 12) % 8,

                    index % 12
                );
            }
        },


        /* =============================
           STADIUM DRAG AND ROTATION
        ============================= */

        pan(x, y) {

            if (pov) {

                az += x * 0.008;


                tilt = T.MathUtils.clamp(

                    tilt + y * 0.005,

                    -1,

                    1
                );


                camera();

                return;
            }


            const distance =

                goal.distanceTo(aim) /

                host.clientHeight /

                cam.zoom;


            const delta = v(

                -x * distance,

                y * distance,

                0

            ).applyQuaternion(cam.quaternion);


            delta.y = 0;


            const next = aim

                .clone()

                .add(delta)

                .clamp(

                    v(-rx - 26, 0, -rz - 26),

                    v(rx + 26, 25, rz + 26)
                );


            goal.add(

                next.clone().sub(aim)
            );


            aim = next;

            tick();
        }
    });


    sportTools.refresh();


    new ResizeObserver(() => {

        if (!flat) {

            resize();

            camera();
        }

    }).observe(host);
}

""")
# ======================================
# VALIDATE AND BACKUP
# ======================================

backup = Path(

    tempfile.mkdtemp(

        prefix="seat-backup-",

        dir=base.parent
    )
)


for path, text in out.items():

    if path.exists():

        shutil.copy2(

            path,

            backup / path.name
        )


    # Validate JavaScript when Node is installed

    if (

        path.suffix == ".js"

        and shutil.which("node")

    ):

        subprocess.run(

            [

                "node",

                "--input-type=module",

                "--check"
            ],

            input=text,

            text=True,

            check=True
        )


    # Validate Python

    if path.suffix == ".py":

        compile(

            text,

            str(path),

            "exec"
        )


# ======================================
# INSTALL UPDATED FILES
# ======================================

try:

    for path, text in out.items():

        path.write_text(

            text,

            encoding="utf-8"
        )

        print(

            "Updated:",

            path.name
        )


except Exception:

    print(

        "Update failed. Restoring backup."
    )


    for path in out:

        saved = backup / path.name

        if saved.exists():

            shutil.copy2(

                saved,

                path
            )

        else:

            path.unlink(
                missing_ok=True
            )

    raise


print()

print("===================================")

print("SEATVERSE IMMERSIVE UPDATE COMPLETE")

print("===================================")

print("Mouse-wheel zoom enabled")

print("Mobile pinch zoom enabled")

print("Seat hover pricing enabled")

print("Double-click previews enabled")

print("Animated seat glow enabled")

print("Camera dragging enabled")

print("Best seat recommendations enabled")

print("Screen coverage estimation enabled")

print("Fullscreen enabled")

print("Favourite seats enabled")

print("Cinema recliners enabled")

print("Speaker visualization enabled")

print("Concert animations enabled")

print("Stadium GLB support enabled")

print("WebSocket server installed")

print()

print("Backup:", backup)

print("===================================")