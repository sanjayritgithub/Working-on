let city,
  filter = Number(localStorage.section) || 0;
function setCity(value) {
  city = localStorage.city = value;
  el("city").textContent = city + " ▾";
  document.title = "SeatVerse · " + city;
  el("search").value = "";
  category(filter,showcase.all());
}
function listings() {
  return events
    .filter((x) => x.city === city && x.kind === kinds[filter])
    .filter((x, i, a) => !i || a[i - 1].title !== x.title);
}
function category(i,mixed=false) {

  const available = j => events.some(
    x => x.city === city && x.kind === kinds[j]
  );
  if (!Number.isInteger(i) || !available(i))
    i = kinds.findIndex((_, j) => available(j));
  if (i < 0) throw Error("No listings in this city");
  filter = i;
  localStorage.section = i;
  el("search").value = "";
  home();
  const sports = ![0, 1, 2, 9].includes(i);
  if (sports) localStorage.lastSport = i;
  const last = Number(localStorage.lastSport) || 3;
  el("tabs").innerHTML = [0, 1, 2, 9, -1]
    .map(
      (j) =>
        `<button class="${(j < 0 ? sports : i === j) ? "active" : ""}" onclick="category(${j < 0 ? last : j})">${j < 0 ? "Sports" : categories[j]}</button>`,
    )
    .join("");
  el("sportsMenu").hidden = !sports;
  if (sports)
    el("sportsMenu").innerHTML = categories
      .map((name, j) =>
        [0, 1, 2, 9].includes(j)
          ? ""
          : `<button aria-pressed="${i === j}" onclick="category(${j})">${name}</button>`,
      )
      .join("");
  el("upcoming").textContent = categories[i] + " in " + city;
  showcase.select(mixed);
  choose(listings()[0].id);
}
function cards(){showcase.render()}
function venues() {
  const shows = events.filter(
    (x) => x.city === city && x.kind === e.kind && x.title === e.title,
  );
  modal(
    details() +
      `<h2>${e.title}</h2><p>${city} · ${e.date} · Showtimes</p>` +
      [...new Set(shows.map((x) => x.venue))]
        .map((name) => {
          let slots = shows.filter((s) => s.venue === name);
          return `<section class="hall"><b>${name}</b> · From ${money(slots[0].base)}<div>${slots.map((s) => `<button onclick="book(${s.id})" class="${e.id === s.id ? "active" : ""}">${s.model >= 3 || s.start_ts ? s.date + " · " : ""}${s.slot}</button>`).join("")}</div></section>`;
        })
        .join(""),
  );
  experience.details(e);
}
function book(id) {
  return enter(id);
}
function admitted(id) {
  showcase.remember(id);
  if(showsById.get(id).arenaDemo&&showsById.get(id).kind==='Concert'&&showsById.get(id).model===0){
    location.href='/static/arena.html?id='+id;
    return;
  }
  if (showsById.get(id).model >= 3) {
    location.href = "/static/stadium.html?id=" + id;
    return;
  }
  dlg.close();
  const building=!document.body.classList.contains("book");
  if(building || id!==e.id)choose(id);
  if(building)world?.build(e);
  document.body.classList.add("book");
  window.scrollTo(0,0);
  el("browse").hidden = true;
  el("booking").hidden = false;
  el("modes").hidden = false;
  seatMode(!!world && !el("lite7").checked);
  if (e.model) buildMap();
  else buildZones();
  draw();

  if (world) {

    frontView(true);

  } else {

    window.scrollTo(0, 0);
  }

}
function choose(i) {
  e = showsById.get(i);
  el("parking").checked = el("snack").checked = false;
    el("drinks").value = "0";
  const sport = e.model >= 3;
  el("pitch").hidden = !sport;
  el("scene").hidden = sport;
  el("controls").hidden = sport;
  if (sport) el("pitch").innerHTML = arena(e.kind);
  el("hero").classList.toggle("match", sport);

  focusId = null;
  qty = 1;
  zone = null;
  el("zones").replaceChildren();
  el("inspector").hidden = true;
  picks = [];
  busy.clear();
  state = null;
  idx = 0;
  el("category").textContent =
    city.toUpperCase() +
    " / " +
    e.kind.toUpperCase() +
    " · FROM " +
    money(e.model === 1 ? 180 : e.base);
  el("title").textContent = e.title;
  el("info").innerHTML =
    (e.model === 1 ? "8 theatres" : e.venue) + "<br>" + e.date;
  el("subtitle").textContent = e.title + " · " + e.venue;
  el("times").textContent = city + " · " + e.when;
  el("stage").textContent =
    e.model === 1 ? "SCREEN THIS WAY" : "STAGE THIS WAY";
  el("sector").hidden = true;
  el("sector").innerHTML = e.blocks
    .map(
      (_, j) =>
        `<option value="${j}">${["Left wing", "Left", "Centre", "Right", "Right wing"][j]}</option>`,
    )
    .join("");
  el("sector").value = "2";
  el("map").replaceChildren();
  if (!sport && document.body.classList.contains("book")) world?.build(e);
  if (!sport && document.body.classList.contains("book")) overview();
  refresh().catch(err=>{if(!document.hidden)notify('Unable to refresh seats. Retrying…')});
}
async function init() {
  
  const res = await fetch("/events", {cache:"no-store"});
  if (!res.ok) throw Error("Catalogue HTTP " + res.status);
  const data = await res.json();
  el('modeBanner').textContent = data.live ? 'LIVE · Real payments in INR' :
    data.gateway ? 'RAZORPAY TEST · No real charges' : 'DEMO · Simulated bookings';
  el('chargeNotice').textContent = data.live ? 'Real charges apply. Check My tickets after payment.' : 'No real charges or refunds.';
  if (data.live && !data.events?.length) {
    el('shelves').textContent='No shows published yet';
    return;
  }
  if (!data.events?.length || !data.layouts)
    throw Error("Empty catalogue");
  events = data.events.map((x) => ({ ...x, seats: data.layouts[x.layout] }));
  showsById = new Map(events.map((x) => [x.id, x]));

  const params = new URLSearchParams(location.search);
  if (params.has("cat")) filter = Number(params.get("cat"));
  setCity(
    events.some((x) => x.city === localStorage.city)
      ? localStorage.city
      : events[0].city,
  );

  showcase.fetchRanks();
  identify();
  const openPanel = new Map([
    ["city",cities],["account",account],["saved",wishlist]
  ]).get(params.get("open"));
  if (openPanel) openPanel();
  if (openPanel || params.has("cat")) history.replaceState(null,"","/");
  try {
    const lite=el('lite7');
    lite.checked=localStorage.svLite7==='1'||(localStorage.svLite7==null&&!!navigator.connection?.saveData);
    lite.onchange=async()=>{
      localStorage.svLite7=lite.checked?'1':'0';
      if(lite.checked){seatMode(false);return}
      try{
        if(!world){world=await import('./world.js');world.build(e)}
        seatMode(true);
      }catch{notify('3D unavailable. Continue in 2D.')}
    };
    el('three').onclick=()=>{lite.checked=false;lite.onchange()};
    if(!lite.checked){
    world = await import("./world.js");

    if (e.model < 3 && document.body.classList.contains("book")) {

      world.build(e);

      if (

        document.body.classList.contains("book")

        && !manualMap

      ) {

        seatMode(true);

        frontView(true);
      }
    }

    draw();
    }
  } catch (err) {
    console.warn(err);
    world = null;
    el("three").disabled = true;
    el("view").textContent = "2D only · WebGL unavailable";
  }
  if (location.search.includes("wallet=1")) {
    history.replaceState(null, "", "/");
    await wallet();
  }
  setInterval(clock, 500);
  setInterval(() => {
    if (!bookingInProgress && !document.hidden && !dlg.open && document.body.classList.contains("book")) refresh().catch(()=>{});
  }, 4000);
}

// Preserve seat choices when the phone reclaims GPU memory.
document.getElementById('scene').addEventListener('webglcontextlost',()=>{
  if(viewing && e){
    seatMode(false);
    notify('Preview paused. Your selection is still on the 2D map.');
  }
},true);
