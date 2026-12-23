/* ==========================================================
   SEATVERSE APPLICATION
   Main booking and camera controller
   ========================================================== */

"use strict";


/* ==========================================================
   DOM HELPERS
   ========================================================== */

const $ = (selector) =>
  document.querySelector(selector);

const el = (id) =>
  document.getElementById(id);

const dlg = $("dialog");

const money = (amount) =>
  "₹" + Number(amount).toLocaleString("en-IN");


/* ==========================================================
   APPLICATION STATE
   ========================================================== */

let events;

let e;

let world;

let state;

let busy = new Set();

let bookedSeats = new Set();

let heldSeats = new Set();

let unavailableSeats = new Set();

let picks = [];

let offset = 0;

let version = 0;

let idx = 0;

let viewing = false;

let tourTimer;

let rowIndex = 0;

let manualMap = false;

let bookingInProgress = false;

let walletVersion = 0;

let actionInProgress = false;

const MAX_SEATS = 20;

const DEFAULT_ZOOM = 0.5;


/* ==========================================================
   SAFE HTML HELPERS
   ========================================================== */

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}


/* ==========================================================
   NOTIFICATIONS
   ========================================================== */

function notify(message) {
  const text = String(
    message || "Something went wrong"
  );

  if (dlg?.open) {
    const messageElement = el("message");

    if (messageElement) {
      messageElement.textContent = text;
      return;
    }
  }

  const output = $("output");

  if (!output) {
    console.warn(text);
    return;
  }

  clearTimeout(notify.timer);

  output.hidden = false;

  output.textContent = text;

  notify.timer = setTimeout(() => {
    output.hidden = true;
  }, 3200);
}


/* ==========================================================
   GLOBAL ERROR HANDLING
   ========================================================== */

window.onunhandledrejection = (event) => {
  console.error(
    "SeatVerse error:",
    event.reason
  );

  notify(
    event.reason?.message ||
    "Something went wrong. Please try again."
  );
};


/* ==========================================================
   BACKEND API
   ========================================================== */

async function api(action, data = {}) {
  if (!e || e.id == null) {
    throw new Error(
      "Please select a show first."
    );
  }

  const response = await fetch(
    "/api/" + action,
    {
      method: "POST",

      credentials: "same-origin",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        show: e.id,
        ...data
      })
    }
  );

  const result = await response
    .json()
    .catch(() => null);

  if (!response.ok) {
    throw new Error(
      response.status === 403
        ? "Access denied"
        : result?.error ||
          "Request failed"
    );
  }

  if (result === null) {
    throw new Error(
      "The server returned an invalid response."
    );
  }

  return result;
}


/* ==========================================================
   MODAL WINDOW
   ========================================================== */

function modal(html) {
  const content = el("content");

  if (!content || !dlg) {
    console.warn(
      "Dialog elements are missing."
    );

    return;
  }

  content.innerHTML =
    html +
    '<p id="message" role="status"></p>';

  if (!dlg.open) {
    dlg.showModal();
  }
}


/* ==========================================================
   MINI-MAP VISIBILITY
   ========================================================== */

function updateMiniMapVisibility() {
  updateSeatRail();

}


/* ==========================================================
   BOOKING BUTTON STATE
   ========================================================== */

let lastSelection='', protectionTimer, protectionClock, protectionQueue=Promise.resolve();
function syncProtection(){
  if(!e||bookingInProgress)return;
  const ids=e.model?[...picks]:[], show=e.id;
  const block=!e.model&&zone?{zone,quantity:qty}:null;
  const key=ids.length||block?JSON.stringify([show,ids,block]):'';
  if(key===lastSelection)return;
  lastSelection=key;
  clearTimeout(protectionTimer);clearInterval(protectionClock);
  const label=el('protection');
  label.hidden=!key;
  label.textContent='Checking availability…';
  protectionTimer=setTimeout(()=>{
    protectionQueue=protectionQueue.then(async()=>{
      if(key!==lastSelection||bookingInProgress||show!==e?.id)return;
      const start=Date.now();
      try{
        const r=await api('preview',{show,seats:ids,...block});
        if(!key||key!==lastSelection||show!==e?.id)return;
        clearInterval(protectionClock);
        const tick=()=>{
          const left=Math.ceil((start+r.seconds*1000-Date.now())/1000);
          label.textContent=left>0?'Protected · '+left+'s':'Unprotected · hold to confirm';
          if(left<=0)clearInterval(protectionClock);
        };
        protectionClock=setInterval(tick,1000);tick();
      }catch{
        if(key===lastSelection&&show===e?.id){
          label.textContent='Unprotected · hold to confirm';
          await refresh().catch(()=>{});
        }
      }
    });
  },180);
}
function updateReserveButton() {
  const reserve = el("reserve");

  if (!reserve || !e) {
    return;
  }

  if (bookingInProgress) {
    reserve.disabled = true;
    return;
  }

  if (e.model) {
    reserve.disabled =
      !picks.length ||
      picks.some(
        id => busy.has(id)
      );
  }
}


/* ==========================================================
   LIVE SEAT AVAILABILITY
   ========================================================== */

async function refresh() {
  if (!e || e.id == null) {
    return;
  }

  const sequence = ++version;

  const showId = e.id;

  const result = await api("state");

  // Ignore old responses after switching shows.

  if (
    sequence !== version ||
    e?.id !== showId
  ) {
    return;
  }

  state = result;
  bookedSeats = new Set(result.booked || []);
  heldSeats = new Set(result.held || []);
  unavailableSeats = new Set(result.unavailable || []);

  offset =
    Number(result.now) * 1000 -
    Date.now();

  busy = new Set(
    [...(result.busy || []), ...bookedSeats, ...heldSeats, ...unavailableSeats]
  );

  const removedSeats = picks.filter(
    id => busy.has(id)
  );

  picks = picks.filter(
    id =>
      !busy.has(id) &&
      e.seats?.[id]
  );

  // Reset camera when another customer
  // reserves the current seat.

  if (
    e.model &&
    focusId &&
    busy.has(focusId)
  ) {
    focusId = null;

    if (viewing && world) {
      if (picks.length) {
        inspectSeat(
          picks.at(-1)
        );
      } else {
        frontView();
      }
    }
  }

  draw();

  updateMiniMapVisibility();

  updateReserveButton();

  if (
    removedSeats.length &&
    !bookingInProgress
  ) {
    if([1,2].includes(e.model)){
      el('party').value=String(picks.length+removedSeats.length);
      window.updateCinema?.();
      const alternative=el('automaticGroup');
      if(!alternative.disabled){
        notify('Seat unavailable. '+alternative.textContent);
        return result;
      }
    }
    notify(
      removedSeats.join(", ") +
      " became unavailable."
    );
  }

  return result;
}


/* ==========================================================
   START BOOKING
   ========================================================== */

function start() {
  venues();
}


/* ==========================================================
   STOP AUTOMATIC CAMERA
   ========================================================== */

function stopTour() {
  clearTimeout(tourTimer);

  tourTimer = undefined;
}


/* ==========================================================
   DEFAULT CAMERA LENS
   FIXED INITIAL ZOOM — 0.5X
   ========================================================== */

function lens() {
  stopTour();

  if (
    world &&
    typeof world.lens === "function"
  ) {
    world.lens(DEFAULT_ZOOM);
  }

  const lensControls = el("wideLens");

  if (lensControls) {
    lensControls.hidden = true;
  }
}


/* ==========================================================
   FIRST POV
   CAMERA FACING THE COMPLETE THEATRE
   ========================================================== */

function frontView(auto = false) {
  stopTour();

  if (
    !viewing ||
    !world ||
    !e
  ) {
    return;
  }

  focusId = null;

  rowIndex = e.model
    ? Math.floor(e.rows / 2)
    : 0;

  if (e.model) {
    picker(rowIndex);

    if (el("row")) {
      el("row").value =
        rowIndex;
    }
  }

  if (el("inspector")) {
    el("inspector").hidden =
      !e.model;
  }

  if (
    typeof world.front === "function"
  ) {
    world.front(auto);
  } else {
    world.overview();
  }

  lens();

  if (el("view")) {
    el("view").textContent =
      e.model
        ? "ALL SEATS"
        : "ALL BLOCKS";
  }

  if (el("rowZoom")) {
    el("rowZoom").textContent =
      e.model
        ? "Zoom into row"
        : "Zoom into block";
  }

  if (el("chooseMatrix")) {
    el("chooseMatrix").textContent =
      e.model
        ? "Explore rows"
        : "Explore blocks";
  }

  draw();

  updateMiniMapVisibility();

  updateReserveButton();
}


/* ==========================================================
   EXPLORE SEATING MATRIX
   ========================================================== */

function chooseMatrix() {
  if (!viewing || !world) {
    return;
  }

  stopTour();

  manualMap = true;

  if (el("inspector")) {
    el("inspector").hidden =
      !e.model;
  }

  focusRow(rowIndex);
}


/* ==========================================================
   FOCUS SELECTED ROW
   ========================================================== */

function focusRow(index) {
  stopTour();

  if (
    !world ||
    !viewing ||
    !e
  ) {
    return;
  }

  if (el("inspector")) {
    el("inspector").hidden =
      !e.model;
  }

  const blocks =
    Object.keys(e.seats);

  const count = e.model
    ? Number(e.rows)
    : blocks.length;

  if (
    !count ||
    !Number.isFinite(Number(index))
  ) {
    return;
  }

  rowIndex =
    (
      (Number(index) % count) +
      count
    ) % count;

  focusId = null;

  manualMap = true;

  if (e.model) {
    picker(rowIndex);

    if (el("row")) {
      el("row").value =
        rowIndex;
    }
  }

  const label = e.model
    ? "Row " + rowName(rowIndex)
    : blocks[rowIndex];

  if (el("view")) {
    el("view").textContent =
      label + " · 3D";
  }

  if (el("rowZoom")) {
    el("rowZoom").textContent =
      label;
  }

  lens();

  if (
    typeof world.focusBand === "function"
  ) {
    world.focusBand(rowIndex);
  } else {
    world.overview();
  }

  if (
    e.model &&
    el("line" + rowIndex) &&
    typeof scrollMap === "function"
  ) {
    scrollMap();
  }

  draw();

  updateMiniMapVisibility();

  updateReserveButton();
}


/* ==========================================================
   PREVIOUS AND NEXT ROW
   ========================================================== */

function moveRow(delta) {
  focusRow(
    rowIndex + Number(delta)
  );
}


/* ==========================================================
   EXIT BOOKING
   ========================================================== */

function home() {
  stopTour();

  manualMap = false;

  viewing = false;

  picks = [];

  focusId = null;

  rowIndex = 0;

  idx = 0;

  zone = null;

  qty = 1;

  // Invalidate previous availability requests.

  version++;

  walletVersion++;

  if (el("cameraBar")) {
    el("cameraBar").hidden = true;
  }

  if (el("wideLens")) {
    el("wideLens").hidden = true;
  }

  if (el("inspector")) {
    el("inspector").hidden = true;
  }

  document.body.classList.remove(
    "book",
    "viewing"
  );

  el("hero").hidden = false;

  el("booking").hidden = true;

  el("modes").hidden = true;

  el("browse").hidden = false;
  if(e && showsById)cards();

  if (el("next")) {
    el("next").hidden = true;
  }

  if (el("parking")) {
    el("parking").checked = false;
  }

  if (el("snack")) {
    el("snack").checked = false;
    el("drinks").value = "0";
  }

  if (el("seatRail")) {
    el("seatRail").hidden = true;
  }

  if (el("mini")) {
    el("mini").hidden = true;
  }

  if (
    world &&
    e &&
    e.model < 3
  ) {
    world.overview();
  }

  updateMiniMapVisibility();
}


/* ==========================================================
   FULL MAP AND OVERVIEW
   ========================================================== */

function overview() {
  stopTour();

  if (!e) {
    return;
  }

  manualMap = true;

  focusId = null;

  if (viewing) {
    if (el("inspector")) {
      el("inspector").hidden =
        !e.model;
    }

    if (el("rowZoom")) {
      el("rowZoom").textContent =
        e.model
          ? "Zoom into row"
          : "Zoom into block";
    }

    rowIndex = e.model
      ? Math.floor(e.rows / 2)
      : 0;
  }

  if (viewing && e.model) {
    picker(rowIndex);

    if (el("row")) {
      el("row").value =
        rowIndex;
    }
  }

  if (el("view")) {
    el("view").textContent =
      "SIMULATED VIEW";
  }

  if (world) {
    world.overview();

    lens();
  }

  if (viewing) {
    draw();
  }

  updateMiniMapVisibility();

  updateReserveButton();
}


/* ==========================================================
   SWITCH BETWEEN 2D AND 3D
   ========================================================== */

function seatMode(on, id) {
  if (!e) {
    return;
  }

  if (on && !world) {
    return notify(
      "3D needs WebGL. You can still book in 2D."
    );
  }

  stopTour();

  viewing = Boolean(on);

  manualMap = !on;

  if (el("cameraBar")) {
    el("cameraBar").hidden =
      !viewing;
  }

  // Hide the previous lens buttons.

  if (el("wideLens")) {
    el("wideLens").hidden = true;
  }

  document.body.classList.toggle(
    "viewing",
    viewing
  );

  // Show 3D theatre.

  el("hero").hidden =
    !viewing;

  // Keep the seating matrix visible
  // in both 2D and 3D.

  el("plan").hidden =
    !e.model;

  // Concert blocks.

  el("zones").hidden =
    Boolean(e.model);

  // Seat information.

  if (el("inspector")) {
    el("inspector").hidden =
      !viewing || !e.model;
  }

  if (el("preview")) {
    el("preview").textContent =
      e.model
        ? "View from seat"
        : "Preview block";
  }

  el("three").classList.toggle(
    "active",
    viewing
  );

  el("two").classList.toggle(
    "active",
    !viewing
  );

  if (el("next")) {
    el("next").hidden =
      !viewing ||
      picks.length < 2;
  }

  if (viewing) {
    if (!e.model) {
      // Concert arena.

      if (
        zone &&
        e.seats[zone]
      ) {
        showView(zone);
      } else {
        overview();
      }

    } else {
      // Cinema and comedy seating.

      const selectedId =
        id || picks.at(-1);

      if (
        selectedId &&
        e.seats[selectedId] &&
        !busy.has(selectedId)
      ) {
        inspectSeat(selectedId);

      } else {
        // First POV faces the entire seating.

        frontView(true);
      }
    }
  }

  draw();

  updateMiniMapVisibility();

  updateReserveButton();

  if (viewing && el("modes")) {
    el("modes").scrollIntoView({
      block: "start",

      behavior: matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches
        ? "auto"
        : "smooth"
    });
  }
}


/* ==========================================================
   PREVIEW SELECTED TICKET
   ========================================================== */

function previewChoice() {
  if (!e) {
    return;
  }

  if (!e.model) {
    if (!zone) {
      return notify(
        "Select a block first"
      );
    }

    return seatMode(true);
  }

  if (!picks.length) {
    return notify(
      "Select a seat first"
    );
  }

  idx = 0;

  seatMode(
    true,
    picks.at(-1)
  );
}


/* ==========================================================
   SELECTED SEAT POV
   ========================================================== */

function showView(id) {
  if (!e?.seats?.[id]) {
    return;
  }

  const seat = e.seats[id];

  if (e.model && busy.has(id)) {
    return notify(
      "Seat unavailable"
    );
  }

  stopTour();

  manualMap = false;

  if (
    viewing &&
    el("inspector")
  ) {
    el("inspector").hidden =
      !e.model;
  }

  rowIndex = e.model
    ? seat.r
    : Object.keys(
        e.seats
      ).indexOf(id);

  if (el("rowZoom")) {
    el("rowZoom").textContent =
      e.model
        ? "Back to row"
        : "Back to block";
  }

  if (e.model) {
    if (el("row")) {
      el("row").value =
        rowIndex;
    }

    hint(id);
  }

  if (!viewing || !world) {
    return;
  }

  if (el("view")) {
    el("view").textContent =
      id +
      " · " +
      money(window.v5Price(seat.price)) +
      " · SIMULATED VIEW";
  }

  // Camera moves to selected seat.

  world.preview(id);

  // Default ultra-wide camera.

  lens();

  draw();

  updateMiniMapVisibility();

  updateReserveButton();
}


/* ==========================================================
   AUTOMATIC MAP POSITIONING
   ========================================================== */

function positionSeatMap(id) {
  if (
    !e?.model ||
    !e.seats?.[id]
  ) {
    return;
  }

  if (
    typeof scrollMap === "function" &&
    el("line" + e.seats[id].r)
  ) {
    scrollMap(id);
  }


}


/* ==========================================================
   SELECT AND DESELECT SEATS
   ========================================================== */

function pick(id) {
  if (!e?.seats?.[id]) {
    return;
  }

  if (bookingInProgress) {
    return notify(
      "Your reservation is being processed."
    );
  }

  const seat = e.seats[id];

  // Concert block selection.

  if (!e.model) {
    return selectZone(id);
  }

  // Deselect existing seat.

  if (picks.includes(id)) {
    picks = picks.filter(
      seatId => seatId !== id
    );

    if (focusId === id) {
      focusId = null;

      if (viewing) {
        if (picks.length) {
          const previousSeat =
            picks.at(-1);

          inspectSeat(previousSeat);

          positionSeatMap(
            previousSeat
          );

        } else {
          frontView();
        }
      }
    }

    hint(picks.at(-1));

    draw();

    updateMiniMapVisibility();

    updateReserveButton();

    return;
  }

  // Prevent selection of unavailable seats.

  if (busy.has(id)) {
    return notify(
      "Seat unavailable"
    );
  }

  // Maximum ticket limit.

  if (picks.length >= MAX_SEATS) {
    return notify(
      "Maximum 20 seats"
    );
  }

  // Add new seat.

  picks.push(id);

  rowIndex = seat.r;

  if (el("row")) {
    el("row").value =
      rowIndex;
  }

  // Move camera to the selected seat.

  if (viewing && world) {
    inspectSeat(id);
  } else {
    hint(id);
  }

  draw();

  positionSeatMap(id);

  updateMiniMapVisibility();

  updateReserveButton();

  // Display special seat information.

  if (seat.limited) {
    notify(
      id +
      " · Limited or side view"
    );

  } else if (seat.access) {
    notify(
      id +
      " · Accessible seating"
    );
  }
}


/* ==========================================================
   SWITCH BETWEEN SELECTED SEAT VIEWS
   ========================================================== */

function compare() {
  if (!picks.length) {
    return notify(
      "Select seats to compare"
    );
  }

  if (!viewing) {
    return seatMode(
      true,
      picks[0]
    );
  }

  const nextIndex =
    (
      picks.indexOf(focusId) + 1
    ) % picks.length;

  const nextSeat =
    picks[nextIndex];

  if (
    nextSeat &&
    !busy.has(nextSeat)
  ) {
    inspectSeat(nextSeat);

    positionSeatMap(nextSeat);
  }
}


/* ==========================================================
   RETURN TO SELECTED SEAT
   ========================================================== */

function returnToSeat() {
  if (!picks.length) {
    return frontView();
  }

  const id = picks.at(-1);

  if (!viewing) {
    return seatMode(true, id);
  }

  if (!busy.has(id)) {
    inspectSeat(id);

    positionSeatMap(id);
  }
}


/* ==========================================================
   RESERVE TICKETS
   ========================================================== */

async function hold() {
  if (bookingInProgress) {
    return;
  }

  if (!e) {
    return notify(
      "Choose a show first"
    );
  }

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

  if (
    e.model &&
    picks.length > MAX_SEATS
  ) {
    return notify(
      "Maximum 20 seats"
    );
  }

  if (
    e.model &&
    picks.some(
      id => busy.has(id)
    )
  ) {
    return notify(
      "Some selected seats are unavailable."
    );
  }

  const reserveButton =
    el("reserve");

  const originalText =
    reserveButton?.textContent;

  const selectedSeats =
    [...picks];

  const showId = e.id;

  bookingInProgress = true;

  if (reserveButton) {
    reserveButton.disabled = true;

    reserveButton.textContent =
      "Reserving tickets...";
  }

  let reservationConfirmed = false;

  try {
    const reservation = await api("hold", {
      ...(e.model?{quote:picks.reduce((n,id)=>n+window.v5Price(e.seats[id].price),0)}:{quote:qty*window.v5Price(e.seats[zone].price)}),
      ...(
        e.model
          ? {
              seats: selectedSeats
            }
          : {
              zone,
              quantity: qty
            }
      ),

      parking:
        el("parking")?.checked || false,

      promo: el("offerCode").value.trim(),
      drinks: Number(el("drinks").value),
      snack:
        el("snack")?.checked || false
    });

    reservationConfirmed = true;

    if (e?.id !== showId) {
      notify(
        "Tickets held. Open My tickets."
      );

      return;
    }

    if (el("parking")) {
      el("parking").checked = false;
    }

    if (el("snack")) {
      el("snack").checked = false;
    el("drinks").value = "0";
    }

    zone = null;

    qty = 1;

    focusId = null;

    picks = [];

    rowIndex = 0;

    if (viewing) {
      overview();
    }

    try{localStorage.svResume=JSON.stringify({show:showId,batch:reservation.batch})}catch{}
    location.assign("/static/checkout.html?show="+showId+"&batch="+encodeURIComponent(reservation.batch));

  } catch (error) {
    console.error(
      "Reservation error:",
      error
    );

    if (reservationConfirmed) {
      notify(
        "Tickets held. Reopen My tickets to continue."
      );
    } else {
      notify(
        error.message ||
        "Unable to confirm reservation. Check My tickets."
      );
    }

    if (e?.id === showId) {
      await refresh()
        .catch(console.error);
    }

  } finally {
    bookingInProgress = false;

    if (reserveButton) {
      reserveButton.textContent =
        originalText;
    }

    if (e?.id === showId) {
      draw();

      updateReserveButton();
    }
  }
}


/* ==========================================================
   PAYMENT AND TICKET ACTIONS
   ========================================================== */

async function act(
  action,
  batch,
  token
) {
  if (actionInProgress) {
    return;
  }

  if (!state) {
    return notify(
      "Please refresh My tickets."
    );
  }

  actionInProgress = true;

  try {
    // Razorpay test checkout.

    if (
      state.gateway &&
      action === "pay"
    ) {
      if (
        typeof payTest !== "function"
      ) {
        throw new Error(
          "Payment integration is unavailable."
        );
      }

      return await payTest(batch);
    }

    // Gateway refund.

    if (
      state.gateway &&
      action === "cancel"
    ) {
      if (
        typeof sendJSON !== "function"
      ) {
        throw new Error(
          "Refund integration is unavailable."
        );
      }

      await sendJSON(
        "/ticket/refund",
        { token }
      );

      return await wallet();
    }

    // Demo split payment.

    if (action === "split") {
      return await splitDemo(batch);
    }

    // Other booking actions.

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

    if (action === "release") {
      notify(
        "Reservation released."
      );
    }

  } catch (error) {
    console.error(
      "Ticket action error:",
      error
    );

    notify(
      error.message ||
      "Unable to complete this action."
    );

  } finally {
    actionInProgress = false;
  }
}


/* ==========================================================
   MY TICKETS
   ========================================================== */

async function wallet() {
  const requestId = ++walletVersion;

  const showId = e?.id;

  const bookingState =
    await refresh() ||
    (
      e?.id === showId
        ? state
        : null
    );

  if (
    !bookingState ||
    requestId !== walletVersion ||
    e?.id !== showId
  ) {
    return;
  }

  const tickets =
    Array.isArray(bookingState.mine)
      ? bookingState.mine
      : [];

  let html =
    "<h2>My tickets</h2>";

  const batches = new Set(
    tickets.map(
      ticket => ticket.batch
    )
  );

  for (const batch of batches) {
    const group = tickets.filter(
      ticket =>
        ticket.batch === batch
    );

    const first = group[0];

    if (!first) {
      continue;
    }

    const show = showsById.get(
      first.show
    );

    if (!show) {
      html += `
        <p>
          Archived show ·
          ${escapeHtml(first.state)}
        </p>
      `;

      continue;
    }

    html += `
      <hr>

      <b>
        ${escapeHtml(show.title)}
      </b>

      <p>
        ${escapeHtml(show.city)}
        ·
        ${escapeHtml(show.venue)}
        ·
        ${escapeHtml(show.when)}
      </p>
    `;

    /* Held tickets */

    if (first.state === "held") {
      const seatDetails = group
        .map(
          ticket =>
            escapeHtml(ticket.seat) +
            " " +
            money(ticket.price)
        )
        .join(", ");

      const total = group.reduce(
        (sum, ticket) =>
          sum + Number(ticket.price),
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
              ? (bookingState.live ? "Razorpay · Live" : "Razorpay test")
              : "Simulation"
          }
        </p>

        <p>
          Reservation expires in

          <span
            data-time="${Number(first.until)}"
          ></span>
        </p>
      `;

      const actions =
        bookingState.gateway
          ? [
              [
                "pay",
                bookingState.live ? "Pay · Razorpay" : "Pay · Razorpay test"
              ],
              [
                "release",
                "Release"
              ]
            ]
          : [
              [
                "pay",
                "Simulate payment"
              ],
              [
                "split",
                "Split with friends · demo"
              ],
              [
                "fail",
                "Fail"
              ],
              [
                "release",
                "Release"
              ]
            ];

      for (
        const [action, label]
        of actions
      ) {
        html += `
          <button
            type="button"
            data-ticket-action="${action}"
            data-batch="${escapeHtml(batch)}"
          >
            ${escapeHtml(label)}
          </button>
        `;
      }

    } else {
      /* Paid, cancelled and expired tickets */

      for (const ticket of group) {
        html += `
          <p>
            ${escapeHtml(ticket.seat)}

            · ${money(ticket.price)}

            · ${escapeHtml(ticket.state)}
          </p>
        `;

        if (
          !bookingState.gateway &&
          typeof moveControl === "function"
        ) {
          html += moveControl(
            ticket,
            show
          );
        }

        if (
          ticket.state === "paid" &&
          ticket.token
        ) {
          const safeToken =
            encodeURIComponent(
              ticket.token
            );

          html += `
            <button
              type="button"
              data-transfer-token="${escapeHtml(ticket.token)}"
            >
              Transfer ticket
            </button>

            <p>
              <a
                href="/receipt/${safeToken}" style="color:#67efc1">Ticket PDF</a> · <a href="/calendar/${safeToken}">Add to calendar</a> ${experience.walletLinks(bookingState.wallets||[],ticket.token).map(a=>a.outerHTML).join(" · ")}
            </p>
            <br>

            <img
              alt="Entry QR"
              src="/qr/${safeToken}"
              style="
                width:180px;
                max-width:100%;
                margin:16px 0;
                border-radius:12px;
              "
            >

            <br>

            <code>
              ${escapeHtml(ticket.token)}
            </code>

            <br><br>

            <button
              type="button"
              data-cancel-token="${escapeHtml(ticket.token)}"
            >
              Cancel ticket
            </button>
          `;
        }
      }
    }
  }

  if (!tickets.length) {
    html += `
      <p>
        No bookings yet.
      </p>
    `;
  }

  modal(html);

  /* Attach ticket action handlers */

  const content = el("content");

  content
    .querySelectorAll(
      "[data-ticket-action]"
    )
    .forEach(button => {
      button.onclick = () => {
        act(
          button.dataset.ticketAction,
          button.dataset.batch
        );
      };
    });

  /* Ticket transfers */

  content
    .querySelectorAll(
      "[data-transfer-token]"
    )
    .forEach(button => {
      button.onclick = () => {
        if (
          typeof gift !== "function"
        ) {
          return notify(
            "Ticket transfer is unavailable."
          );
        }

        gift(
          button.dataset.transferToken
        );
      };
    });

  /* Ticket cancellation */

  content
    .querySelectorAll(
      "[data-cancel-token]"
    )
    .forEach(button => {
      button.onclick = () => {
        const confirmed = confirm(
          "Cancel this ticket?"
        );

        if (confirmed) {
          act(
            "cancel",
            null,
            button.dataset.cancelToken
          );
        }
      };
    });

  clock();
}


/* ==========================================================
   BOOKING COUNTDOWN
   ========================================================== */

function clock() {
  document
    .querySelectorAll("[data-time]")
    .forEach(element => {
      const expiresAt =
        Number(element.dataset.time);

      const left = Math.ceil(
        (
          expiresAt * 1000 -
          Date.now() -
          offset
        ) / 1000
      );

      if (left > 0) {
        const minutes =
          Math.floor(left / 60);

        const seconds =
          String(left % 60)
            .padStart(2, "0");

        element.textContent =
          minutes + ":" + seconds;

      } else {
        element.textContent =
          "Expired · reopen tickets";
      }
    });
}


/* ==========================================================
   SPLIT PAYMENT DEMO
   ========================================================== */

async function splitDemo(batch) {
  const input = prompt(
    "How many people? 2–6. The first split is fixed for this hold.",
    sessionStorage.partySize || 2
  );

  if (input === null) {
    return;
  }

  const people = Number(input);

  if (
    !Number.isInteger(people) ||
    people < 2 ||
    people > 6
  ) {
    return notify(
      "Enter a number between 2 and 6."
    );
  }

  sessionStorage.partySize =
    String(people);

  const response = await fetch(
    "/contributions",
    {
      method: "POST",

      credentials: "same-origin",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        batch,
        people
      })
    }
  );

  if (!response.ok) {
    return notify(
      "Hold ended. Refresh My tickets."
    );
  }

  const result = await response.json();

  const shares =
    result.shares || [];

  const links = shares
    .map(
      (share, index) => `
        <p>
          <a
            style="color:#acf"
            target="_blank"
            rel="noreferrer"
            href="/static/share.html#${encodeURIComponent(share.code)}"
          >
            Share ${index + 1}

            · ${money(share.amount)}

            ${share.done ? "✓" : ""}
          </a>
        </p>
      `
    )
    .join("");

  modal(`
    <h2>
      Test shares
    </h2>

    <p>
      Open each link on this local server.
      No money moves.
    </p>

    ${links}

    <button
      type="button"
      id="refreshWallet"
    >
      Refresh tickets
    </button>
  `);

  if (el("refreshWallet")) {
    el("refreshWallet").onclick =
      wallet;
  }
}


/* ==========================================================
   LIVE WEBSOCKET SUPPORT
   ========================================================== */

window.seatFeed = () => {
  return document.body.classList.contains('book')?e?.id:null;
};

window.seatRefresh = () => {
  if (!e) {
    return;
  }

  return refresh();
};


/* ==========================================================
   SEAT HOVER AND KEYBOARD SUPPORT
   ========================================================== */

const seatMapElement = el("map");

if (seatMapElement) {
  seatMapElement.onpointerover =
  seatMapElement.onfocusin =
    (event) => {
      const button =
        event.target.closest(
          "[data-id]"
        );

      if (!button) {
        return;
      }

      const id = button.dataset.id;

      if (e?.seats?.[id]) {
        hint(id);
      }
    };

  seatMapElement.onpointerleave =
    () => {
      hint(
        focusId ||
        picks.at(-1)
      );
    };
}


/* ==========================================================
   HIDE OLD CAMERA ZOOM BUTTONS
   ========================================================== */

function hideLensControls() {
  const controls = el("wideLens");

  if (controls) {
    controls.hidden = true;

    controls.style.display = "none";
  }
}

hideLensControls();


/* ==========================================================
   INITIALISE APPLICATION
   ========================================================== */

async function initialiseSeatVerse() {
  try {
    await init();

    hideLensControls();

    updateMiniMapVisibility();

    if (el("loading")) {
      el("loading").hidden = true;
    }

    console.log(
      "SeatVerse initialised successfully."
    );

  } catch (error) {
    console.error(
      "SeatVerse initialisation failed:",
      error
    );

    if (el("loading")) {
      el("loading").hidden = false;
    }

    if (el("loadText")) {
      el("loadText").textContent =
        "Could not load shows. Start app.py and open http://127.0.0.1:8095";
    }
  }
}

initialiseSeatVerse();
window.getSeatStatus = id => bookedSeats.has(id) ? "booked"
  : heldSeats.has(id) ? "held"
  : unavailableSeats.has(id) || busy.has(id) ? "unavailable"
  : picks.includes(id) ? "selected" : "available";
