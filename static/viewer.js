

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

