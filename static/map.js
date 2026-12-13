const rowName = (r) => Object.values(e.seats).find((s) => s.r === r).row;
function buildMap() {
  el("map").classList.toggle("curved", e.model === 2);
  const labels = Array.from({ length: e.rows }, (_, r) => rowName(r));
  el("row").innerHTML = labels
    .map(
      (name, r) =>
        `<option value="${r}">${name} · ${money(e.seats[name + 1].price)}</option>`,
    )
    .join("");
  el("map").innerHTML = labels
    .slice()
    .reverse()
    .map((name, index) => {
      const r = e.rows - 1 - index;
      let seat = e.seats[name + 1],
        prev = index ? e.seats[labels[r + 1] + 1] : null;
      return (
        (prev?.tier !== seat.tier
          ? `<div class="tier">${seat.tier} · ${money(seat.price)}</div>`
          : "") +
        `<div class="seatrow" id="line${r}"><b>${name}</b>` +
        Array.from({ length: e.cols }, (_, c) => {
          let id = name + (c + 1),
            s = e.seats[id],
            hint =
              id +
              " · " +
              money(s.price) +
              (s.access ? " accessible" : s.limited ? " side view" : "");
          if (!e.model && s.block !== +el("sector").value) return "";
          const aisle = e.model && c && s.block !== e.seats[name + c].block;
          return `<button style="--sag:${(c - 5.5) ** 2 * 0.78}px;--tilt:${(c - 5.5) * 2.5}deg" class="chair ${aisle ? "aisle" : ""}" data-id="${id}" title="${hint}" aria-label="${hint}" aria-pressed="false">${id}<small style="display:block;pointer-events:none">₹${s.price}</small>${s.access ? "♿" : s.limited ? "!" : ""}</button>`;
        }).join("") +
        "</div>"
      );
    })
    .join("");
  el("map").scrollTop = 0;
  el("map").scrollLeft = 0;
  hint();
  el("map").onclick = (ev) => {
    let id = ev.target.dataset.id;
    if (id) pick(id);
  };
  el("row").onchange = () => {
    scrollMap();
    overview();
  };
}
function scrollMap(id) {
  let panel = el("map"),
    line = el("line" + el("row").value);
  panel.scrollTop = line.offsetTop - 48;
  if (id) {
    let button = line.querySelector('[data-id="' + id + '"]');
    panel.scrollLeft = button.offsetLeft - panel.clientWidth / 2;
  } else panel.scrollLeft = 0;
}
function draw() {
  if (e.model >= 3) return;
  if (!e.model) return drawZones();
  if (viewing) syncPicker();
  world?.color(busy, picks);
  el("preview").hidden = !picks.length || viewing || !world;
  el("next").hidden = !viewing || picks.length < 2;
  let old = draw.last || new Set();
  const changed = new Set([...old, ...busy, ...picks]);
  for (const id of changed) {
    let b = el("map").querySelector('[data-id="' + id + '"]');
    if (!b) continue;
    b.disabled = busy.has(id);
    b.setAttribute("aria-pressed", String(picks.includes(id)));
  }
  draw.last = new Set([...busy, ...picks]);
  let total = picks.reduce((n, id) => n + e.seats[id].price, 0) + addOnTotal();
  el("summary").textContent = picks.length
    ? picks.map((id) => id + " " + money(e.seats[id].price)).join("  +  ") +
      "   ·   Total " +
      money(total)
    : "Pick up to 6 seats";
  el("reserve").disabled = !picks.length;
}
function best() {
  const n = +el("party").value,
    name = rowName(+el("row").value),
    choices = [];
  for (let c = 0; c <= e.cols - n; c++) {
    const group = Array.from({ length: n }, (_, j) => name + (c + j + 1));
    if (
      group.every(
        (id) =>
          !busy.has(id) &&
          !e.seats[id].access &&
          e.seats[id].block === e.seats[group[0]].block &&
          (e.model || e.seats[id].block === +el("sector").value),
      )
    )
      choices.push({ group, score: Math.abs(c + n / 2 - e.cols / 2) });
  }
  if (!choices.length) return notify("Try another row");
  picks = choices.sort((a, b) => a.score - b.score)[0].group;
  scrollMap(picks[0]);
  showView(picks[0]);
  draw();
}
function hint(id) {
  if (!e.model) return;
  const s = e.seats[id];
  el("hint").textContent = s
    ? id +
      " · " +
      s.tier +
      " · " +
      money(s.price) +
      (busy.has(id)
        ? " · Taken"
        : s.access
          ? " · Accessible"
          : s.limited
            ? " · Side view"
            : "")
    : "Select a seat for its price · A is nearest the front";
}
