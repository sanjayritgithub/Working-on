let city,
  filter = Number(localStorage.section) || 0;
function setCity(value) {
  city = localStorage.city = value;
  el("city").textContent = city + " ▾";
  document.title = "SeatVerse · " + city;
  el("search").value = "";
  category(filter);
}
function listings() {
  return events
    .filter((x) => x.city === city && x.kind === kinds[filter])
    .filter((x, i, a) => !i || a[i - 1].title !== x.title);
}
function category(i) {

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
  cards();
  choose(listings()[0].id);
}
function cards() {
  const q = el("search").value.toLowerCase().trim();
  el("cards").innerHTML =
    listings()
      .filter((x) =>
        events.some(
          (y) =>
            y.city === city &&
            x.kind === y.kind &&
            x.title === y.title &&
            (y.title + " " + y.venue).toLowerCase().includes(q),
        ),
      )
      .map(
        (x, i) =>
          `<button style="--t:${["#46295a", "#1c405a", "#603029", "#253853"][i % 4]}" onclick="choose(${x.id});start()"><span class="art art${(i + filter) % 5}"></span><small>${x.kind.toUpperCase()} ↗</small><strong>${x.title}</strong>${x.date} · ${city}<p>${x.venue} · From ${money(x.base)}</p></button>`,
      )
      .join("") || "<p>Try another title or venue.</p>";
}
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
}
function book(id) {
  return enter(id);
}
function admitted(id) {
  if (showsById.get(id).model >= 3) {
    location.href = "/static/stadium.html?id=" + id;
    return;
  }
  dlg.close();
  if (!document.body.classList.contains("book") || id !== e.id) choose(id);
  document.body.classList.add("book");
  el("browse").hidden = true;
  el("booking").hidden = false;
  el("modes").hidden = false;
  seatMode(!!world);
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
  if (!sport) world?.build(e);
  if (!sport) overview();
  refresh();
}
async function init() {
  
  const res = await fetch("/events", {cache:"no-store"});
  if (!res.ok) throw Error("Catalogue HTTP " + res.status);
  const data = await res.json();
  el('modeBanner').textContent = data.live ? 'LIVE · Real payments in INR' :
    data.gateway ? 'RAZORPAY TEST · No real charges' : 'DEMO · Simulated bookings';
  el('chargeNotice').textContent = data.live ? 'Real charges apply. Check My tickets after payment.' : 'No real charges or refunds.';
  if (data.live && !data.events?.length) {
    el('upcoming').textContent='No shows published yet';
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

  identify();
  const openPanel = new Map([
    ["city",cities],["account",account],["saved",wishlist]
  ]).get(params.get("open"));
  if (openPanel) openPanel();
  if (openPanel || params.has("cat")) history.replaceState(null,"","/");
  try {
    world = await import("./world.js");

    if (e.model < 3) {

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
    if (!document.hidden && !dlg.open) refresh();
  }, 4000);
}
