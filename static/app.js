const $ = (s) => document.querySelector(s),
  el = (id) => $("#" + id),
  dlg = $("dialog"),
  money = (n) => "₹" + n.toLocaleString("en-IN");
let events,
  e,
  world,
  state,
  busy = new Set(),
  picks = [],
  offset = 0,
  version = 0,
  idx = 0;
function notify(msg) {
  if (dlg.open) {
    el("message").textContent = msg;
    return;
  }
  $("output").hidden = false;
  $("output").textContent = msg;
  setTimeout(() => ($("output").hidden = true), 3200);
}
window.onunhandledrejection = (ev) => notify(ev.reason.message);
async function api(action, data = {}) {
  let res = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ show: e.id, ...data }),
  });
  if (!res.ok)
    throw Error(
      res.status === 403
        ? "Access denied"
        : (await res.json()).error || "Request failed",
    );
  return res.json();
}
function modal(html) {
  el("content").innerHTML = html + '<p id="message" role=status></p>';
  dlg.showModal();
}
async function refresh() {
  const seq = ++version,
    s = await api("state");
  if (seq !== version) return;
  state = s;
  offset = s.now * 1000 - Date.now();
  busy = new Set(s.busy);
  picks = picks.filter((id) => !busy.has(id));
  draw();
}

function start() {
  venues();
}
let viewing = false;
function home() {
  el("wideLens").hidden = true;
  viewing = false;
  el("inspector").hidden = true;
  document.body.classList.remove("book", "viewing");
  el("hero").hidden = false;
  el("booking").hidden = true;
  el("modes").hidden = true;
  el("browse").hidden = false;
  el("next").hidden = true;
  picks = [];
}
function overview() {
  focusId = null;
  if (viewing && e.model) picker();
  el("view").textContent = "SIMULATED VIEW";
  world?.overview();
  if (world) lens(1);
}
function seatMode(on, id) {
  if (on && !world) return notify("3D needs WebGL. You can still book in 2D.");
  viewing = on;
  el("wideLens").hidden = !on;
  document.body.classList.toggle("viewing", on);
  el("hero").hidden = !on;
  el("plan").hidden = on || !e.model;
  el("zones").hidden = !!e.model;
  el("inspector").hidden = !on || !e.model;
  el("preview").textContent = e.model ? "View from seat" : "Preview block";
  el("three").classList.toggle("active", on);
  el("two").classList.toggle("active", !on);
  el("next").hidden = !on || picks.length < 2;
  if (on) {
    overview();
    if (!e.model) {
      if (zone) showView(zone);
    } else if (id || picks.length) inspectSeat(id || picks.at(-1));
    else picker();
  }
  draw();
  if (on) el("modes").scrollIntoView({ block: "start" });
}
function previewChoice() {
  if (!e.model) return seatMode(true);
  if (!picks.length) return notify("Select a seat first");
  idx = 0;
  seatMode(true, picks.at(-1));
}
function showView(id) {
  if (e.model) hint(id);
  if (!viewing) return;
  el("view").textContent =
    id + " · " + money(e.seats[id].price) + " · SIMULATION";
  world?.preview(id);
  lens(0.5);
}
function pick(id) {
  if (viewing) {
    if (busy.has(id)) return notify("Seat unavailable");
    if (!picks.includes(id) && picks.length < 6) picks.push(id);
    else if (!picks.includes(id)) notify("Six seats selected. Preview only.");
    inspectSeat(id);
    draw();
    return;
  }
  if (busy.has(id)) return notify("Unavailable");
  el("row").value = e.seats[id].r;
  if (picks.includes(id)) {
    picks = picks.filter((x) => x !== id);
    if (viewing) overview();
  } else if (picks.length < 6) {
    picks.push(id);
    showView(id);
  } else return notify("Maximum six");
  if (!e.model && viewing) {
    el("sector").value = e.seats[id].block;
    buildMap();
  }
  draw();
}
function compare() {
  if (picks.length)
    inspectSeat(picks[(picks.indexOf(focusId) + 1) % picks.length]);
}
async function hold() {
  if (e.model && !picks.length) return notify("Choose a seat first");
  await api("hold", {
    ...(e.model ? { seats: picks } : { zone, quantity: qty }),
    parking: el("parking").checked,
    snack: el("snack").checked,
  });
  el("parking").checked = el("snack").checked = false;
  zone = null;
  qty = 1;
  focusId = null;
  if (viewing) overview();
  picks = [];
  await wallet();
}
async function act(action, batch, token) {
  if(action==="split")return splitDemo(batch);
  await api(action, { batch, token });
  await wallet();
  if (action === "fail") notify("Demo payment failed. Seats released.");
}
async function wallet() {
  await refresh();
  if (!state) return;
  let html = "<h2>My tickets</h2>";
  for (let b of new Set(state.mine.map((t) => t.batch))) {
    let group = state.mine.filter((t) => t.batch === b),
      t = group[0],
      x = showsById.get(t.show);
    if (!x) {
      html += "<p>Archived show · " + t.state + "</p>";
      continue;
    }
    html +=
      "<hr><b>" +
      x.title +
      "</b><p>" +
      x.city +
      " · " +
      x.venue +
      " · " +
      x.when +
      "</p>";
    if (t.state === "held") {
      html +=
        group.map((t) => t.seat + " " + money(t.price)).join(", ") +
        " · " +
        money(group.reduce((n, t) => n + t.price, 0)) +
        '<p>Demo checkout · <span data-time="' +
        t.until +
        '"></span></p>';
      for (let [a, label] of [
        ["pay", "Simulate payment"],
        ["split","Split with friends · demo"],
        ["fail", "Fail"],
        ["release", "Release"],
      ])
        html +=
          "<button onclick=\"act('" +
          a +
          "','" +
          b +
          "')\">" +
          label +
          "</button>";
    } else
      for (let t of group)
        html +=
          "<p>" +
          t.seat +
          " · " +
          money(t.price) +
          " · " +
          t.state +
          "</p>" +
          moveControl(t, x) +
          (t.state==="paid" ? `<p><a href="/pass/google/${t.token}" target="_blank" style="color:#a8dcff" rel="noreferrer">Google Wallet</a> · <a href="/pass/apple/${t.token}" target="_blank" style="color:#a8dcff" rel="noreferrer">Apple Wallet</a> (issuer setup required)</p>` : "") +
          (t.state === "paid"
            ? '<img alt="Entry QR" src="/qr/' +
              t.token +
              '"><code>' +
              t.token +
              "</code><br><button onclick=\"if(confirm('Cancel this demo ticket?'))act('cancel',null,'" +
              t.token +
              "')\">Cancel ticket</button>"
            : "");
  }
  modal(html + (state.mine.length ? "" : "No bookings yet."));
  clock();
}
function clock() {
  document.querySelectorAll("[data-time]").forEach((s) => {
    let left = Math.ceil((s.dataset.time * 1000 - Date.now() - offset) / 1000);
    s.textContent =
      left > 0
        ? Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0")
        : "Expired · reopen tickets";
  });
}
init().then(() => {
  document.getElementById("loading").hidden = true;
}).catch(err => {
  console.error(err);
  document.getElementById("loading").hidden = false;
  document.getElementById("loadText").textContent =
    "Could not load shows. Start app.py and open http://127.0.0.1:8095";
});
el("map").onpointerover = el("map").onfocusin = (ev) =>
  hint(ev.target.dataset.id);
el("map").onpointerleave = () => hint(picks.at(-1));
function lens(factor) {
  world?.lens(factor);
  el("wideLens")
    .querySelectorAll("button")
    .forEach((b, i) => b.classList.toggle("chosen", [0.5, 1, 2][i] === factor));
}

async function splitDemo(batch){
 const people=Number(prompt('How many people? 2–6. The first split is fixed for this hold.',sessionStorage.partySize||2));
 if(!Number.isInteger(people)||people<2||people>6)return;
 const res=await fetch('/contributions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({batch,people})});
 if(!res.ok)return notify('Hold ended. Refresh My tickets.');
 const {shares}=await res.json();
 modal('<h2>Test shares</h2>Open each link on this local server. No money moves.'+shares.map((x,i)=>'<p><a style="color:#acf" target="_blank" rel="noreferrer" href="/static/share.html#'+x.code+'">Share '+(i+1)+' · ₹'+x.amount+(x.done?' ✓':'')+'</a></p>').join('')+'<button onclick="wallet()">Refresh tickets</button>');
}
