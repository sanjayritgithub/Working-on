/* ==========================================
   SEATVERSE APPLICATION
========================================== */

const $ = (s) => document.querySelector(s);

const el = (id) => $("#" + id);

const dlg = $("dialog");

const money = (n) =>
  "₹" + Number(n).toLocaleString("en-IN");


/* ==========================================
   GLOBAL VARIABLES
========================================== */

let events;
let e;
let world;
let state;

let busy = new Set();

let picks = [];

let offset = 0;

let version = 0;

let idx = 0;

let viewing = false;

let tourTimer;

let rowIndex = 0;

let manualMap = false;


/* ==========================================
   NOTIFICATIONS
========================================== */

function notify(msg) {
  if (dlg.open) {
    const message = el("message");

    if (message) {
      message.textContent = msg;
    }

    return;
  }

  const output = $("output");

  output.hidden = false;

  output.textContent = msg;

  clearTimeout(notify.timer);

  notify.timer = setTimeout(() => {
    output.hidden = true;
  }, 3200);
}


window.onunhandledrejection = (ev) => {
  console.error(ev.reason);

  notify(
    ev.reason?.message ||
    "Something went wrong"
  );
};


/* ==========================================
   BACKEND API
========================================== */

async function api(action, data = {}) {
  const res = await fetch(
    "/api/" + action,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        show: e.id,
        ...data
      })
    }
  );

  if (!res.ok) {
    const result = await res.json()
      .catch(() => ({}));

    throw Error(
      res.status === 403
        ? "Access denied"
        : result.error || "Request failed"
    );
  }

  return res.json();
}


/* ==========================================
   MODAL WINDOW
========================================== */

function modal(html) {
  el("content").innerHTML =
    html +
    '<p id="message" role="status"></p>';

  if (!dlg.open) {
    dlg.showModal();
  }
}


/* ==========================================
   LIVE SEAT AVAILABILITY
========================================== */

async function refresh() {
  const seq = ++version;

  const s = await api("state");

  if (seq !== version) {
    return s;
  }

  state = s;

  offset =
    s.now * 1000 - Date.now();

  busy = new Set(s.busy);

  picks = picks.filter(
    (id) => !busy.has(id)
  );

  draw();

  return s;
}


/* ==========================================
   START BOOKING
========================================== */

function start() {
  venues();
}


/* ==========================================
   STOP AUTOMATIC CAMERA
========================================== */

function stopTour() {
  clearTimeout(tourTimer);
}


/* ==========================================
   FIRST POV
   FACING THE COMPLETE THEATRE
========================================== */

function frontView(auto = false) {
  stopTour();

  if (!viewing || !world || !e) {
    return;
  }

  focusId = null;

  rowIndex = e.model
    ? Math.floor(e.rows / 2)
    : 0;

  if (e.model) {
    picker(rowIndex);

    el("row").value = rowIndex;
  }

  el("inspector").hidden = !e.model;

  world.front(auto);

  el("view").textContent =
    e.model
      ? "ALL SEATS"
      : "ALL BLOCKS";

  el("rowZoom").textContent =
    e.model
      ? "Zoom into row"
      : "Zoom into block";

  el("chooseMatrix").textContent =
    e.model
      ? "Explore rows"
      : "Explore blocks";

  draw();
}


/* ==========================================
   EXPLORE SEATING MATRIX
========================================== */

function chooseMatrix() {
  if (!viewing || !world) {
    return;
  }

  stopTour();

  el("inspector").hidden = !e.model;

  focusRow(rowIndex);
}


/* ==========================================
   FOCUS SELECTED ROW
========================================== */

function focusRow(index) {
  stopTour();

  if (!world || !viewing || !e) {
    return;
  }

  el("inspector").hidden = !e.model;

  const blocks = Object.keys(e.seats);

  const count = e.model
    ? e.rows
    : blocks.length;

  if (!count) return;

  rowIndex =
    ((Number(index) % count) + count) % count;

  focusId = null;

  if (e.model) {
    picker(rowIndex);

    el("row").value = rowIndex;
  }

  const label = e.model
    ? "Row " + rowName(rowIndex)
    : blocks[rowIndex];

  el("view").textContent =
    label + " · 3D";

  el("rowZoom").textContent = label;

  lens(0.5);

  world.focusBand(rowIndex);

  if (
    e.model &&
    el("line" + rowIndex)
  ) {
    scrollMap();
  }

  draw();
}


/* ==========================================
   PREVIOUS AND NEXT ROW
========================================== */

function moveRow(delta) {
  focusRow(rowIndex + delta);
}


/* ==========================================
   EXIT BOOKING
========================================== */

function home() {
  stopTour();

  manualMap = false;

  el("cameraBar").hidden = true;

  viewing = false;

  el("inspector").hidden = true;

  document.body.classList.remove(
    "book",
    "viewing"
  );

  el("hero").hidden = false;

  el("booking").hidden = true;

  el("modes").hidden = true;

  el("browse").hidden = false;

  el("next").hidden = true;

  picks = [];

  focusId = null;
}


/* ==========================================
   FULL MAP AND OVERVIEW
========================================== */

function overview() {
  stopTour();

  if (!e) return;

  if (viewing) {
    el("inspector").hidden = !e.model;

    el("rowZoom").textContent =
      e.model
        ? "Zoom into row"
        : "Zoom into block";

    rowIndex = e.model
      ? Math.floor(e.rows / 2)
      : 0;
  }

  focusId = null;

  if (viewing && e.model) {
    picker(rowIndex);
  }

  el("view").textContent =
    "SIMULATED VIEW";

  world?.overview();

  if (world) {
    lens(0.5);
  }

  if (viewing) {
    draw();
  }
}


/* ==========================================
   UPDATED 2D AND 3D BOOKING MODE
========================================== */

function seatMode(on, id) {
  if (on && !world) {
    return notify(
      "3D needs WebGL. You can still book in 2D."
    );
  }

  stopTour();

  viewing = on;

  el("cameraBar").hidden = !on;

  document.body.classList.toggle(
    "viewing",
    on
  );

  // 3D theatre visibility

  el("hero").hidden = !on;

  // Keep the complete seating matrix
  // visible in both 2D and 3D

  el("plan").hidden = !e.model;

  // Concert blocks

  el("zones").hidden = !!e.model;

  // Seat information

  el("inspector").hidden =
    !on || !e.model;

  el("preview").textContent =
    e.model
      ? "View from seat"
      : "Preview block";

  el("three").classList.toggle(
    "active",
    on
  );

  el("two").classList.toggle(
    "active",
    !on
  );

  el("next").hidden =
    !on || picks.length < 2;

  if (on) {
    overview();

    if (!e.model) {
      if (zone) {
        showView(zone);
      }

    } else if (id || picks.length) {
      inspectSeat(
        id || picks.at(-1)
      );

    } else {
      frontView(true);
    }
  }

  draw();

  if (on) {
    el("modes").scrollIntoView({
      block: "start"
    });
  }
}


/* ==========================================
   PREVIEW SELECTED TICKET
========================================== */

function previewChoice() {
  if (!e.model) {
    return seatMode(true);
  }

  if (!picks.length) {
    return notify("Select a seat first");
  }

  idx = 0;

  seatMode(
    true,
    picks.at(-1)
  );
}


/* ==========================================
   SELECTED SEAT CAMERA
========================================== */

function showView(id) {
  if (!e || !e.seats[id]) {
    return;
  }

  if (viewing) {
    el("inspector").hidden = !e.model;
  }

  stopTour();

  rowIndex = e.model
    ? e.seats[id].r
    : Object.keys(e.seats).indexOf(id);

  el("rowZoom").textContent =
    e.model
      ? "Back to row"
      : "Back to block";

  if (e.model) {
    el("row").value = rowIndex;

    hint(id);
  }

  if (!viewing || !world) {
    return;
  }

  el("view").textContent =
    id +
    " · " +
    money(e.seats[id].price) +
    " · SIMULATION";

  world.preview(id);

  lens(0.5);

  draw();
}


/* ==========================================
   SELECT AND UNSELECT SEATS
========================================== */

function pick(id) {
  if (!e?.seats?.[id]) {
    return;
  }

  // Concert zone selection

  if (!e.model) {
    return selectZone(id);
  }

  // Remove an already selected seat

  if (picks.includes(id)) {
    picks = picks.filter(
      (seatId) => seatId !== id
    );

    if (viewing && focusId === id) {
      if (picks.length) {
        inspectSeat(
          picks.at(-1)
        );
      } else {
        frontView();
      }
    }

    draw();

    return;
  }

  // Prevent booked seat selection

  if (busy.has(id)) {
    return notify(
      "Seat unavailable"
    );
  }

  // Booking limit

  if (picks.length >= 6) {
    return notify(
      "Maximum six seats"
    );
  }

  // Add new seat

  picks.push(id);

  rowIndex = e.seats[id].r;

  el("row").value = rowIndex;

  // Move 3D camera to selected seat

  if (viewing) {
    inspectSeat(id);
  } else {
    hint(id);
  }

  draw();
}


/* ==========================================
   SWITCH BETWEEN SELECTED SEATS
========================================== */

function compare() {
  if (!picks.length) {
    return;
  }

  const nextIndex =
    (
      picks.indexOf(focusId) + 1
    ) % picks.length;

  inspectSeat(
    picks[nextIndex]
  );
}


/* ==========================================
   RESERVE TICKETS
========================================== */

async function hold() {
  if (e.model && !picks.length) {
    return notify(
      "Choose a seat first"
    );
  }

  if (!e.model && !zone) {
    return notify(
      "Choose a block first"
    );
  }

  await api("hold", {
    ...(
      e.model
        ? { seats: picks }
        : { zone, quantity: qty }
    ),

    parking:
      el("parking").checked,

    snack:
      el("snack").checked
  });

  el("parking").checked = false;

  el("snack").checked = false;

  zone = null;

  qty = 1;

  focusId = null;

  picks = [];

  if (viewing) {
    overview();
  }

  await wallet();
}


/* ==========================================
   PAYMENT AND CANCELLATION
========================================== */

async function act(
  action,
  batch,
  token
) {
  if (
    state.gateway &&
    action === "pay"
  ) {
    return payTest(batch);
  }

  if (
    state.gateway &&
    action === "cancel"
  ) {
    await sendJSON(
      "/ticket/refund",
      { token }
    );

    return wallet();
  }

  if (action === "split") {
    return splitDemo(batch);
  }

  await api(action, {
    batch,
    token
  });

  await wallet();

  if (action === "fail") {
    notify(
      "Demo payment failed. Seats released."
    );
  }
}


/* ==========================================
   MY TICKETS
========================================== */

async function wallet() {
  const bookingState = await refresh();

  if (!bookingState) return;

  let html = "<h2>My tickets</h2>";

  const batches = new Set(
    bookingState.mine.map(
      (ticket) => ticket.batch
    )
  );

  for (const batch of batches) {
    const group =
      bookingState.mine.filter(
        (ticket) =>
          ticket.batch === batch
      );

    const first = group[0];

    const show = showsById.get(
      first.show
    );

    if (!show) {
      html += `
        <p>
          Archived show · ${first.state}
        </p>
      `;

      continue;
    }

    html += `
      <hr>

      <b>${show.title}</b>

      <p>
        ${show.city}
        · ${show.venue}
        · ${show.when}
      </p>
    `;

    if (first.state === "held") {
      const seatDetails = group
        .map(
          (ticket) =>
            ticket.seat +
            " " +
            money(ticket.price)
        )
        .join(", ");

      const total = group.reduce(
        (sum, ticket) =>
          sum + ticket.price,
        0
      );

      html += `
        <p>
          ${seatDetails}
        </p>

        <strong>
          ${money(total)}
        </strong>

        <p>
          ${
            bookingState.gateway
              ? "Razorpay test"
              : "Simulation"
          }
        </p>

        <p>
          Final total above ·
          <span data-time="${first.until}">
          </span>
        </p>
      `;

      const actions =
        bookingState.gateway
          ? [
              ["pay", "Pay · Razorpay test"],
              ["release", "Release"]
            ]
          : [
              ["pay", "Simulate payment"],
              ["split", "Split with friends · demo"],
              ["fail", "Fail"],
              ["release", "Release"]
            ];

      for (const [action, label] of actions) {
        html += `
          <button
            onclick="act('${action}','${batch}')"
          >
            ${label}
          </button>
        `;
      }

    } else {
      for (const ticket of group) {
        html += `
          <p>
            ${ticket.seat}
            · ${money(ticket.price)}
            · ${ticket.state}
          </p>
        `;

        if (!bookingState.gateway) {
          html += moveControl(
            ticket,
            show
          );
        }

        if (ticket.state === "paid") {
          html += `
            <button
              onclick="gift('${ticket.token}')"
            >
              Transfer
            </button>

            <p>
              <a
                href="/pass/google/${ticket.token}"
                target="_blank"
                rel="noreferrer"
                style="color:#a8dcff"
              >
                Google Wallet
              </a>

              ·

              <a
                href="/pass/apple/${ticket.token}"
                target="_blank"
                rel="noreferrer"
                style="color:#a8dcff"
              >
                Apple Wallet
              </a>

              (issuer setup required)
            </p>

            <img
              alt="Entry QR"
              src="/qr/${ticket.token}"
            >

            <code>
              ${ticket.token}
            </code>

            <br>

            <button
              onclick="
                if(confirm('Cancel this ticket?'))
                act('cancel',null,'${ticket.token}')
              "
            >
              Cancel ticket
            </button>
          `;
        }
      }
    }
  }

  modal(
    html +
    (
      bookingState.mine.length
        ? ""
        : "No bookings yet."
    )
  );

  clock();
}


/* ==========================================
   BOOKING COUNTDOWN
========================================== */

function clock() {
  document
    .querySelectorAll("[data-time]")
    .forEach((element) => {
      const left = Math.ceil(
        (
          element.dataset.time * 1000 -
          Date.now() -
          offset
        ) / 1000
      );

      element.textContent =
        left > 0
          ? Math.floor(left / 60) +
            ":" +
            String(left % 60).padStart(
              2,
              "0"
            )
          : "Expired · reopen tickets";
    });
}


/* ==========================================
   DEFAULT CAMERA ZOOM
========================================== */

function lens() {
  stopTour();

  world?.lens(0.5);
}


/* ==========================================
   SPLIT PAYMENT DEMO
========================================== */

async function splitDemo(batch) {
  const people = Number(
    prompt(
      "How many people? 2–6. The first split is fixed for this hold.",
      sessionStorage.partySize || 2
    )
  );

  if (
    !Number.isInteger(people) ||
    people < 2 ||
    people > 6
  ) {
    return;
  }

  const res = await fetch(
    "/contributions",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        batch,
        people
      })
    }
  );

  if (!res.ok) {
    return notify(
      "Hold ended. Refresh My tickets."
    );
  }

  const { shares } = await res.json();

  const links = shares.map(
    (share, index) => `
      <p>
        <a
          style="color:#acf"
          target="_blank"
          rel="noreferrer"
          href="/static/share.html#${share.code}"
        >
          Share ${index + 1}
          · ₹${share.amount}
          ${share.done ? "✓" : ""}
        </a>
      </p>
    `
  ).join("");

  modal(`
    <h2>Test shares</h2>

    <p>
      Open each link on this local server.
      No money moves.
    </p>

    ${links}

    <button onclick="wallet()">
      Refresh tickets
    </button>
  `);
}


/* ==========================================
   LIVE WEBSOCKET SUPPORT
========================================== */

window.seatFeed = () => e?.id;

window.seatRefresh = () => refresh();


/* ==========================================
   MATRIX HOVER AND KEYBOARD SUPPORT
========================================== */

el("map").onpointerover =
el("map").onfocusin = (event) => {
  const button = event.target.closest(
    "[data-id]"
  );

  if (button) {
    hint(button.dataset.id);
  }
};

el("map").onpointerleave = () => {
  hint(
    picks.at(-1)
  );
};


/* ==========================================
   INITIALISE APPLICATION
========================================== */

init()
  .then(() => {
    el("loading").hidden = true;
  })
  .catch((error) => {
    console.error(error);

    el("loading").hidden = false;

    el("loadText").textContent =
      "Could not load shows. Start app.py and open http://127.0.0.1:8095";
  });