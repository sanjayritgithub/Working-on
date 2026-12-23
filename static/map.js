// SeatVerse grid A-first v1

/* ==========================================
   SEATVERSE SEATING MATRIX
   ROW A NEAREST THE SCREEN
   ROW J AT THE BACK
========================================== */


/* ==========================================
   GET ROW NAME
========================================== */

function rowName(r) {
  const seat = Object.values(
    e.seats
  ).find(
    (s) => Number(s.r) === Number(r)
  );

  return (
    seat?.row ||
    String.fromCharCode(65 + Number(r))
  );
}


/* ==========================================
   SORT ROWS AND SEATS IN ASCENDING ORDER
========================================== */

function gridRows() {
  const rows = new Map();

  for (
    const [id, seat] of
    Object.entries(e.seats)
  ) {
    const r = Number(seat.r);

    if (!rows.has(r)) {
      rows.set(r, []);
    }

    rows.get(r).push({
      ...seat,
      id
    });
  }

  // Seat numbers from left to right
  // 1, 2, 3, 4 ... 20

  for (const seats of rows.values()) {
    seats.sort(
      (a, b) => a.c - b.c
    );
  }

  // Row A first and Row J last

  return [...rows].sort(
    ([a], [b]) => a - b
  );
}


/* ==========================================
   BUILD COMPLETE SEATING MATRIX
========================================== */

function buildMap() {
  if (!e?.model || e.model >= 3) {
    return;
  }

  const map = el("map");

  const select = el("row");

  // Remove previously rendered seats

  map.replaceChildren();

  select.replaceChildren();

  // Ensure ascending row order

  map.dataset.order = "A-first";

  map.style.display = "block";

  // Curved seating for comedy and theatre

  map.classList.toggle(
    "curved",
    e.model === 2
  );

  // Ensure screen is always above Row A

  map.before(el("stage"));

  let previous = "";


  /* ========================================
     GENERATE ROWS
  ======================================== */

  for (const [r, seats] of gridRows()) {
    const name = rowName(r);

    const first = seats[0];


    // Row dropdown

    select.add(
      new Option(
        name +
        " · " +
        money(window.v5Price(first.price)),
        r
      )
    );


    // Price section heading

    const title =
      first.tier +
      " · " +
      money(window.v5Price(first.price));

    if (title !== previous) {
      const tier =
        document.createElement("div");

      tier.className = "tier";
      tier.dataset.base=first.price;tier.dataset.label=first.tier;

      tier.textContent = title;

      map.append(tier);

      previous = title;
    }


    // Create row container

    const line =
      document.createElement("div");

    line.className = "seatrow";

    line.id = "line" + r;


    // Row letter

    const letter =
      document.createElement("b");

    letter.textContent = name;

    line.append(letter);


    /* ======================================
       INDIVIDUAL SEATS
    ====================================== */

    seats.forEach((seat, index) => {
      const button =
        document.createElement("button");

      button.type = "button";

      button.className = "chair";


      // Walking aisle

      if (
        index &&
        seats[index - 1].block !== seat.block
      ) {
        button.classList.add("aisle");
      }


      // Seat information

      button.dataset.id = seat.id;

      button.dataset.row = r;

      button.dataset.tier = seat.tier;


      // Curved seating calculation

      const x =
        seat.c - (e.cols - 1) / 2;

      button.style.setProperty(
        "--sag",
        x * x * 0.78 + "px"
      );

      button.style.setProperty(
        "--tilt",
        x * 2.5 + "deg"
      );


      // Hover information

      button.title =
        seat.id +
        " · " +
        money(window.v5Price(seat.price)) +
        (
          seat.access
            ? " accessible"
            : seat.limited
              ? " side view"
              : ""
        );

      button.setAttribute(
        "aria-label",
        button.title
      );


      // Ticket price

      const price =
        document.createElement("small");

      price.style.display = "block";

      price.style.pointerEvents = "none";

      price.textContent = money(
        window.v5Price(seat.price)
      );


      // Seat number and price

      button.append(
        seat.id,
        price,
        seat.access
          ? "♿"
          : seat.limited
            ? "!"
            : ""
      );

      line.append(button);
    });


    // Add complete row to the matrix

    map.append(line);
  }


  /* ========================================
     RESET SCROLL POSITION
  ======================================== */

  map.scrollTop = 0;

  map.scrollLeft = 0;


  /* ========================================
     SEAT CLICK HANDLER
  ======================================== */

  map.onclick = (event) => {
    const button = event.target.closest(
      "button[data-id]"
    );

    if (
      button &&
      !button.disabled
    ) {
      pick(button.dataset.id);
    }
  };


  /* ========================================
     ROW DROPDOWN HANDLER
  ======================================== */

  select.onchange = () => {
    scrollMap();

    if (viewing && world) {
      focusRow(
        Number(select.value)
      );
    }
  };


  // Initialise seating status

  hint();

  draw();
}


/* ==========================================
   SCROLL TO SELECTED ROW AND SEAT
========================================== */

function scrollMap(id) {
  const map = el("map");

  const line = el(
    "line" + el("row").value
  );

  if (!line) return;

  map.scrollTop = Math.max(
    0,
    map.scrollTop + line.getBoundingClientRect().top - map.getBoundingClientRect().top - 48
  );

  const button = [
    ...line.querySelectorAll(".chair")
  ].find(
    (button) =>
      button.dataset.id === id
  );

  if (button) {
    map.scrollLeft =
      map.scrollLeft + button.getBoundingClientRect().left - map.getBoundingClientRect().left -
      (
        map.clientWidth -
        button.offsetWidth
      ) / 2;
  }
}


/* ==========================================
   UPDATE BOOKING AND SEAT COLOURS
========================================== */

function draw() {
  syncProtection();
  if (
    typeof studio !== "undefined" &&
    typeof studio.update === "function"
  ) {
    studio.update();
    updateSeatRail();
    window.updateCinema?.();
  }

  if (e.model >= 3) {
    return;
  }

  if (!e.model) {
    return drawZones();
  }

  // Keep the remaining existing draw code.


  // Stadium uses separate booking logic

  if (e.model >= 3) {
    return;
  }


  // Concert standing blocks

  if (!e.model) {
    return drawZones();
  }


  for(const tier of document.querySelectorAll('#map .tier[data-base]')){
    tier.textContent=tier.dataset.label+' · '+money(window.v5Price(Number(tier.dataset.base)));
  }
  const options=el('row').options;
  for(const [r,seats] of gridRows()){
    const option=Array.from(options).find(o=>o.value===String(r));
    if(option)option.textContent=rowName(r)+' · '+money(window.v5Price(seats[0].price));
  }
  // Update 3D seat inspector

  if (viewing) {
    syncPicker();
  }


  // Synchronise 3D colours

  world?.color(
    busy,
    picks
  );


  // Preview button

  el("preview").hidden =
    !picks.length ||
    viewing ||
    !world;


  // Next selected seat button

  el("next").hidden =
    !viewing ||
    picks.length < 2;


  /* ========================================
     UPDATE ALL SEATS
  ======================================== */

  const buttons =
    el("map").querySelectorAll(".chair");

  for (const button of buttons) {
    const id = button.dataset.id;

    const selected =
      picks.includes(id);

    const booked =
      busy.has(id);


    // Disable booked seats

    button.disabled = booked;
    const label = {booked:"Booked",held:"Held",unavailable:"Unavailable"}[window.getSeatStatus(id)];
    const price = button.querySelector("small");
    if (price) price.textContent = label || money(window.v5Price(e.seats[id].price));
    if (label) button.dataset.status = label;
    else delete button.dataset.status;
    button.title = [id, label || money(window.v5Price(e.seats[id].price)),
      e.seats[id].access ? "Accessible" : "", e.seats[id].limited ? "Side view" : ""].filter(Boolean).join(" · ");
    button.setAttribute("aria-label",button.title);


    // Update selection status

    button.setAttribute(
      "aria-pressed",
      String(selected)
    );


    button.classList.toggle(
      "selected",
      selected
    );


    button.classList.toggle(
      "booked",
      booked
    );


    // Highlight current camera position

    button.classList.toggle(
      "camera-seat",
      viewing && focusId === id
    );
  }


  /* ========================================
     CALCULATE TOTAL AMOUNT
  ======================================== */

  const seatTotal = picks.reduce(
    (sum, id) =>
      sum + window.v5Price(e.seats[id].price),
    0
  );

  const total =
    seatTotal + addOnTotal();


  renderLocator();
  // Update checkout summary

  el("summary").textContent = picks.length
    ? (picks.length<=2?picks.join(", "):picks.length+" seats") + " · " + money(total)
    : "Pick up to 20 seats";

  // Enable or disable reservation

  el("reserve").disabled =
    !picks.length;
}


/* ==========================================
   FIND BEST ADJACENT SEATS
========================================== */

function best() {
  const n = Number(
    el("party").value
  );

  const r = Number(
    el("row").value
  );

  const seats =
    gridRows().find(
      ([index]) => index === r
    )?.[1] || [];

  let result = null;

  let score = Infinity;


  // Validate number of customers

  if (
    !Number.isInteger(n) ||
    n < 1 ||
    n > 20
  ) {
    return;
  }


  /* ========================================
     SEARCH FOR ADJACENT SEATS
  ======================================== */

  for (
    let i = 0;
    i + n <= seats.length;
    i++
  ) {
    const group = seats.slice(
      i,
      i + n
    );

    const first = group[0];


    // Avoid booked seats, accessible seats,
    // limited views and walking aisles

    const invalid = group.some(
      (seat, index) =>
        busy.has(seat.id) ||
        seat.access ||
        seat.limited ||
        seat.block !== first.block ||
        Number(seat.c) !==
          Number(first.c) + index
    );

    if (invalid) {
      continue;
    }


    // Prefer centre seats

    const distance = Math.abs(
      Number(first.c) +
      n / 2 -
      e.cols / 2
    );

    if (distance < score) {
      score = distance;

      result = group.map(
        (seat) => seat.id
      );
    }
  }


  // No available adjacent seats

  if (!result) {
    return notify(
      "Try another row"
    );
  }


  // Confirm replacement of existing selection

  if (
    picks.length &&
    !confirm(
      "Replace selection with " +
      result.join(", ") +
      "?"
    )
  ) {
    return;
  }


  // Select recommended seats

  picks = result;


  // Scroll to recommended seat

  scrollMap(picks[0]);


  // Update 3D camera

  if (viewing) {
    inspectSeat(picks[0]);

  } else {
    hint(picks[0]);
  }

  draw();
}


/* ==========================================
   SEAT INFORMATION AND PRICE
========================================== */

function hint(id) {
  if (!e?.model) {
    return;
  }

  const seat = e.seats[id];

  el("hint").textContent =
    seat
      ? id +
        " · " +
        seat.tier +
        " · " +
        money(window.v5Price(seat.price)) +
        (
          busy.has(id)
            ? " · Taken"
            : seat.access
              ? " · Accessible"
              : seat.limited
                ? " · Side view"
                : ""
        ) +
        (
          picks.includes(id)
            ? " · Selected"
            : ""
        )
      : "Row A is closest to the front · Select a seat";
}
// The overview navigates to full-size seats. Only the main grid changes inventory.
function revealRow(r, id) {
  const map=el('map');
  if(map.hidden)el('fold7').click();
  el('row').value=r;
  el('row').dispatchEvent(new Event('change'));
  el('rowGuide').hidden=true;
  el('allRows').setAttribute('aria-expanded','false');
  requestAnimationFrame(()=>{
    scrollMap(id);
    const target=[...map.querySelectorAll('.chair')].find(b=>b.dataset.id===id);
    if(!target)return;
    target.scrollIntoView({block:'center',inline:'center'});
    target.focus({preventScroll:true});
  });
}
document.getElementById('allRows').onclick=()=>{
  const guide=el('rowGuide');
  guide.hidden=!guide.hidden;
  el('allRows').setAttribute('aria-expanded',String(!guide.hidden));
  renderLocator();
};
function renderLocator(){
  if(!e||![1,2].includes(e.model))return;
  const guide=el('rowGuide'),tiers=el('tierJumps'),chips=el('seatChips');
  const signature=JSON.stringify([e.id,picks,Array.from(busy),guide.hidden,window.v5Price(100),window.v5Price(0)]);
  if(guide.dataset.key===signature)return;
  guide.dataset.key=signature;
  guide.replaceChildren();tiers.replaceChildren();chips.replaceChildren();
  const add=(parent,text,action)=>{
    const b=document.createElement('button');
    b.textContent=text;b.onclick=action;parent.append(b);return b;
  };
  for(const id of picks){
    const b=add(chips,id+' ×',()=>pick(id));
    b.setAttribute('aria-label','Remove seat '+id);
  }
  const bands=new Set();
  for(const [r,seats] of gridRows()){
    const free=seats.filter(s=>!busy.has(s.id));
    const price=money(window.v5Price(seats[0].price));
    const band=seats[0].tier+' · '+price;
    const jump=()=>revealRow(r,(free[Math.floor(free.length/2)]||seats[0]).id);
    if(!bands.has(band)&&free.length){add(tiers,band,jump);bands.add(band)}
    if(guide.hidden)continue;
    const b=add(guide,rowName(r),jump);
    b.disabled=!free.length;
    b.setAttribute('aria-label','Row '+rowName(r)+', '+free.length+' available, '+price);
    const dots=document.createElement('span');b.append(dots);
    seats.forEach((seat,i)=>{
      const dot=document.createElement('i');
      dot.className=busy.has(seat.id)?'taken':picks.includes(seat.id)?'mine':'';
      if(i&&seats[i-1].block!==seat.block)dot.style.marginLeft='5%';
      dots.append(dot);
    });
    b.append(price);
  }
}
