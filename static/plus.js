const categories = [
  "Concerts",
  "Movies",
  "Stand-up",
  "Cricket",
  "Basketball",
  "Football",
  "Kabaddi",
  "Badminton",
  "Tennis",
  "Theatre",
  "Volleyball",
  "Hockey",
  "Rugby",
  "Swimming",
  "Golf",
  "Boxing",
  "Wrestling",
  "Esports",
  "Table Tennis",
  "Athletics",
  "Baseball",
  "Handball",
];
const kinds = ["Concert", "Movie", ...categories.slice(2)];
let showsById, queueTimer;
function addOnTotal() {
  return 80*Number(el("drinks").value) + (el("parking").checked ? 150 : 0) + (el("snack").checked ? 220 : 0);
}
function arena(kind) {
  if (kind === "Cricket")
    return `<svg viewBox="-200 -160 400 320"><g transform="rotate(-20)">${Array.from({ length: 14 }, (_, i) => `<ellipse rx="${183 - i * 4}" ry="${145 - i * 3.5}" fill="none" stroke="${["#fb7096", "#9082fe", "#64ded4"][Math.floor(i / 5)]}" stroke-width="3" stroke-dasharray="4 2"/>`).join("")}<ellipse rx="115" ry="86" fill="#21845a" stroke="#ececc9"/><ellipse rx="63" ry="42" stroke="#cdecca" fill="none" stroke-dasharray="4 3"/><path stroke="#d5b375" stroke-width="11" d="M-31 0H31"/><path stroke="white" d="M-27 -9V9M27 -9V9"/></g></svg>`;

  return `<svg viewBox="-220 -180 440 360" role="img" aria-label="Illustrative stadium"><g transform="rotate(-15)">${Array.from({ length: 14 }, (_, i) => `<ellipse rx="${200 - i * 5}" ry="${155 - i * 4}" fill="none" stroke="${["#e56e94", "#9588ff", "#62dada"][Math.floor(i / 5)]}" stroke-width="3" stroke-dasharray="3 2" />`).join("")}<rect x="-107" y="-63" width="214" height="126" rx="${kind === "Cricket" ? 62 : 4}" stroke="white" fill="${kind === "Basketball" ? "#b5703c" : "#238469"}"/><circle r="22" fill="none" stroke="white"/><path d="M0 -63V63M-107 -28h30v56h-30M107 -28h-30v56h30" stroke="white" fill="none"/></g></svg>`;
}
function favourites() {
  return JSON.parse(localStorage.favourites || "[]").filter((i) =>
    showsById.has(i),
  );
}
function saveEvent() {
  let a = favourites();
  localStorage.favourites = JSON.stringify(
    a.includes(e.id) ? a.filter((i) => i !== e.id) : [e.id, ...a],
  );
  venues();
}
function wishlist() {
  modal(
    "<h2>Saved on this device</h2>" +
      (favourites()
        .map((id) => {
          let x = showsById.get(id);
          return `<button class="saved" onclick="openSaved(${id})">${x.title} · ${x.city} ↗</button>`;
        })
        .join("") || "<p>Open an event and select Save to keep it here.</p>"),
  );
}
function openSaved(id) {
  let x = showsById.get(id);
  dlg.close();
  filter = kinds.indexOf(x.kind);
  setCity(x.city);
  choose(id);
  venues();
}
function teaserIndex(title){
  return ['Midnight Metro','One More Station','White Summit','Redline 66','The Thirteenth Room','Rhythm of Fire','Beyond Mars'].indexOf(title);
}
function playTeaser(button){
  const video=button.nextElementSibling;
  video.hidden=false;
  video.play().catch(()=>video.focus());
  dlg.addEventListener('close',()=>video.pause(),{once:true});
  button.hidden=true;
}
function details() {
  const info =
    [
      "Standing show · Choose a block and number of passes.",
      "Cinema · Compare screen angles before choosing a row.",
      "Live comedy · Curved seating and raised tiers.",
      "Cricket · Try the east stand for a view down the pitch.",
      "Basketball · Compare a baseline view with centre court.",
      "Football · Compare goal-end and midfield views.",
      "Kabaddi · Choose your side of the mat.",
      "Badminton · Compare net-side and baseline views.",
      "Tennis · Compare a view behind the server with centre court.",
      "Theatre · Pick a tier facing the stage.",
    ][filter] ||
    e.kind + " · Choose a tier and preview your view before booking.";
  const clip=teaserIndex(e.title);
  const trailer = e.model===1 && clip>=0
    ? `<button class="filmClip" onclick="playTeaser(this)">▶ Watch teaser · 9s</button><video hidden playsinline controls preload="none" aria-label="Silent movie teaser" src="/static/art/teaser${clip}.mp4"></video>`
    : e.model === 1
      ? `<a target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(e.title + " official movie trailer")}">Find trailer ↗</a>`
      : "";
  return `<div class="banner art${filter % 5}"><small>${e.kind.toUpperCase()} / ${city}</small><p>${info}</p><button onclick="saveEvent()">${favourites().includes(e.id) ? "♥ Saved" : "♡ Save"}</button> ${trailer}</div>`;
}
async function enter(id) {
  clearTimeout(queueTimer);
  const check = async () => {
    if (!dlg.open) return;
    const { position } = await api("queue", { show: id });
    if (!dlg.open) return;
    if (!position) {
      admitted(id);
      return;
    }
    modal(
      "<h2>Waiting room</h2><p>Position " +
        position +
        " · This page updates automatically.</p>",
    );
    queueTimer = setTimeout(check, 3000);
  };
  await check();
}
function moveControl(t, x) {
  if (t.state !== "paid" || x.model === 0 || t.seat.includes("+")) return "";
  const alternatives = events.filter(
    (y) =>
      y.id !== x.id &&
      y.title === x.title &&
      y.city === x.city &&
      y.venue === x.venue &&
      y.layout === x.layout,
  );
  return alternatives.length
    ? `<details><summary>Reschedule this ticket</summary><p>Same seat and price. Your old QR expires immediately.</p>${alternatives.map((y) => `<button onclick="moveTicket('${t.token}',${y.id})">${y.when}</button>`).join("")}</details>`
    : "";
}
async function moveTicket(token, id) {
  if (confirm("Move ticket to " + showsById.get(id).when + "?")) {
    await api("move", { token, show: id });
    await wallet();
  }
}

setInterval(async () => {
  if (
    e?.model < 3 &&
    !document.hidden &&
    document.body.classList.contains("book") &&
    !dlg.open
  ) {
    const { position } = await api("queue");
    if (position) notify("Waiting room · position " + position);
  }
}, 12000);
