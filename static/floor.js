let zone = null,
  qty = 1,
  focusId = null;
function buildZones() {
  el("zones").innerHTML =
    `<div class="floor"><div class="platform">MAIN STAGE</div>${Object.entries(
      e.seats,
    )
      .sort((a, b) => a[1].z - b[1].z || a[1].x - b[1].x)
      .map(
        ([k, s], i) =>
          `<button data-zone="${k}" onclick="selectZone('${k}')" style="--tint:${s.color}">${k}<span>${money(s.price)}</span></button>`,
      )
      .join("")}<small>ENTRY</small></div>
 <div class="zoneDetails"><small>STANDING ENTRY</small><h2 id="blockName"></h2><p id="blockInfo"></p><div class="stepper"><button aria-label="Less" onclick="quantity(-1)">−</button><b id="quantity"></b><button aria-label="More" onclick="quantity(1)">+</button></div><p>Each pass admits one person anywhere within the chosen block. The 3D view shows a representative spot.</p></div>`;
}
function selectZone(id) {
  zone = id;
  qty = 1;
  if (viewing) {
    showView(id);
    el("modes").scrollIntoView();
  }
  drawZones();
}
function quantity(step) {
  qty = Math.max(1, Math.min(20, qty + step, state?.remaining[zone] ?? 20));
  drawZones();
}
function drawZones() {
  syncProtection();
  for(const b of document.querySelectorAll('button[data-zone]')){
    const item=e.seats[b.dataset.zone],label=b.querySelector('span');
    if(item&&label)label.textContent=money(window.v5Price(item.price));
  }
  world?.color(busy, zone ? [zone] : []);
  el("next").hidden = true;
  if (!el("blockName")) return;
  let n = state?.remaining[zone] ?? 0;
  el("zones")
    .querySelectorAll("[data-zone]")
    .forEach((b) => {
      b.setAttribute("aria-pressed", String(zone === b.dataset.zone));
      b.disabled = state?.remaining[b.dataset.zone] === 0;
    });
  el("blockName").textContent = zone || "Choose your block";
  el("blockInfo").textContent = zone
    ? money(window.v5Price(e.seats[zone].price)) + " per pass · " + n + " available"
    : "Tap a coloured area to check availability.";
  el("quantity").textContent = qty;
  el("zones").querySelector(".stepper").hidden = !zone;
  el("summary").textContent = zone
    ? zone +
      " × " +
      qty +
      " · " +
      money(window.v5Price(e.seats[zone].price) * qty + addOnTotal())
    : "Standing passes only";
  el("reserve").disabled = !zone || n < qty;
  el("preview").hidden = !zone || !world || viewing;
}
function picker(r) {
  const row = r ?? e.seats[focusId]?.r ?? Math.floor(e.rows / 2);
  el("inspector").innerHTML =
    `<div class="line"><label>Row <select id="viewRow" onchange="focusRow(+this.value)">${Array.from({ length: e.rows }, (_, i) => `<option value="${i}" ${i === row ? "selected" : ""}>${rowName(i)}</option>`).join("")}</select></label><span>Tap a seat to select or remove it</span></div>
 <div id="strip">${Object.entries(e.seats)
   .filter(([id, s]) => s.r === row)
   .sort((a, b) => a[1].c - b[1].c)
   .map(
     ([id, s]) =>
       `<button data-seat="${id}" onclick="pick('${id}')" title="${id} · ${money(s.price)}">${id}<br>₹${s.price}</button>`,
   )
   .join("")}</div>
 <div class="line"><b id="focusPrice"></b><div><button id="swap" onclick="swapSeat()">Replace last seat</button> <button id="add" onclick="toggleFocus()"></button></div></div>`;
  syncPicker();
}
function syncPicker() {
  if (!el("strip")) return;
  for (const b of el("strip").children) {
    const id = b.dataset.seat;
    b.disabled = busy.has(id);
    b.dataset.status = window.getSeatStatus(id);
    const message = {held:'Held',booked:'Booked',unavailable:'Unavailable'}[b.dataset.status] || money(e.seats[id].price);
    b.title = id+" · "+message;
    b.replaceChildren(id,document.createElement('br'),message);
    b.classList.toggle("selected", picks.includes(id));
    b.classList.toggle("focused", id === focusId);
  }
  const s = e.seats[focusId],
    inCart = picks.includes(focusId);
  el("focusPrice").textContent = s
    ? focusId +
      " · " +
      s.tier +
      " · " +
      money(s.price) +
      (busy.has(focusId) ? " · Taken" : "")
    : "Preview any available seat";
  el("swap").hidden = !s || inCart || !picks.length || busy.has(focusId);
  el("swap").textContent = "Replace " + picks.at(-1);
  el("add").hidden = !s || busy.has(focusId);
  el("add").textContent = inCart ? "Remove " + focusId : "Add " + focusId;
}
function inspectSeat(id) {
  if (busy.has(id)) return notify("Already reserved");
  focusId = id;
  showView(id);
  updatePeek();
  picker();
  const b = el("strip").querySelector(".focused");
  if (b) el("strip").scrollLeft = b.offsetLeft - el("strip").clientWidth / 2;
}
function swapSeat() {
  if (!picks.length || !focusId || picks.includes(focusId) || busy.has(focusId)) return;
  picks[picks.length - 1] = focusId;
  draw();
}
function toggleFocus() {
  if (!focusId || busy.has(focusId)) return;
  if (picks.includes(focusId)) picks = picks.filter((x) => x !== focusId);
  else if (picks.length < 20) picks.push(focusId);
  else return notify("Maximum 20");
  draw();
}
