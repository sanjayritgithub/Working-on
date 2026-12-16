const studio = (() => {
  const mini = document.getElementById("mini");
  const ctx = mini.getContext("2d");
  let show, previous, last;
  function update() {
    if (!e || !viewing || !e.model) {
      mini.hidden = true;
      return;
    }
    if (show !== e.id) {
      show = e.id;
      previous = last = null;
    }
    if (focusId && focusId !== last) {
      previous = last;
      last = focusId;
    }
    mini.hidden = false;
    el("backSeat").disabled = !previous || busy.has(previous);
    el("pair").disabled = picks.length < 2;
    const dx = 300 / (e.cols + 2 * (e.blocks.length - 1));
    const dy = 128 / e.rows;
    ctx.clearRect(0,0,320,160);
    ctx.fillStyle = "#b7b0ff";
    ctx.fillRect(68,4,184,3);
    for (const [id,s] of Object.entries(e.seats)) {
      ctx.fillStyle = id === focusId ? "#ffcf55" : busy.has(id) ?
        "#434152" : picks.includes(id) ? "#47e9a2" : "#868aa7";
      ctx.fillRect(10+(s.c+2*s.block)*dx,19+s.r*dy,dx*.78,dy*.72);
    }
  }
  function compareViews() {
    if (picks.length < 2 || !world || !e.model) return;
    const pair = picks.slice(-2);
    modal('<h2>Last two selected seats</h2><div id="views"></div><p>Simulated views · distances estimated to screen or stage centre</p>');
    for (const id of pair) {
      const {src,distance,angle} = world.snapshot(id);
      const card = document.createElement("button");
      const img = new Image();
      img.alt = "View from " + id;
      img.src = src;
      const s = e.seats[id];
      card.append(img, id+" · "+money(s.price)+" · "+s.tier+" · ~"+distance+
        " m · "+angle+"° off centre"+(s.limited?" · Limited view":""));
      card.onclick = () => { dlg.close(); inspectSeat(id); };
      el("views").append(card);
    }
  }
  function together() {
    if (!e.model) return;
    const n = Number(el("party").value);
    const cap = Number(el("groupBudget").value) || Infinity;
    const group = adjacent(e,busy,n,cap);
    if (!group) return notify("No matching group. Try a higher budget or fewer seats.");
    if (picks.length && !confirm("Replace your selection with "+group.join(", ")+"?")) return;
    picks = group;
    el("row").value = e.seats[group[0]].r;
    draw();
    scrollMap(group[0]);
    hint(group[0]);
  }
  return {update,compareViews,together,back:()=>previous && inspectSeat(previous)};
})();
function adjacent(event,taken,n,cap) {
  if (!Number.isInteger(n) || n<1 || n>6) return null;
  const rows = new Map();
  for (const [id,s] of Object.entries(event.seats)) {
    if (!rows.has(s.r)) rows.set(s.r,[]);
    rows.get(s.r).push({id,...s});
  }
  let result=null, bestScore=Infinity;
  for (const seats of rows.values()) {
    seats.sort((a,b)=>a.c-b.c);
    for (let i=0;i+n<=seats.length;i++) {
      const group=seats.slice(i,i+n), a=group[0];
      if (group.some((s,j)=>taken.has(s.id)||s.access||s.limited||
        s.block!==a.block||s.c!==a.c+j)) continue;
      const cost=group.reduce((sum,s)=>sum+s.price,0);
      if (cost>cap) continue;
      const score=Math.abs(a.c+n/2-event.cols/2)+Math.abs(a.r-(event.rows-1)*.6);
      if (score<bestScore) {
        bestScore=score;
        result=group.map(s=>s.id);
      }
    }
  }
  return result;
}
/* ==========================================================
   SEATVERSE INTERACTIVE 3D SEATING MAP
   ========================================================== */

(() => {
  const scene = document.getElementById("scene");
  const mini = document.getElementById("mini");

  if (!scene || !mini) {
    console.warn("SeatVerse viewer elements unavailable.");
    return;
  }

  if (document.getElementById("seatDock")) {
    return;
  }

  const dock = document.createElement("div");

  dock.id = "seatDock";
  dock.hidden = true;

  dock.innerHTML = `
    <button
      type="button"
      id="seatDockToggle"
      aria-expanded="true"
    >
      Seat map
    </button>

    <div id="seatDockGrid"></div>

    <small
      id="seatDockInfo"
      aria-live="polite"
    ></small>
  `;

  scene.append(dock);
  if (matchMedia("(max-width: 850px)").matches) {gridHidden()}
  function gridHidden(){dock.children[1].hidden=true; dock.children[2].hidden=true;dock.children[0].setAttribute("aria-expanded","false")}

  const [toggle, grid, info] = dock.children;

  const originalUpdate = studio.update;

  let currentEvent = null;

  const buttons = new Map();

  /* ----------------------------------------------------------
     COLLAPSE AND EXPAND
  ---------------------------------------------------------- */

  toggle.onclick = () => {
    grid.hidden = !grid.hidden;

    info.hidden = grid.hidden;

    toggle.setAttribute(
      "aria-expanded",
      String(!grid.hidden)
    );

    toggle.textContent =
      (grid.hidden ? "Show seats" : "Hide seats") +
      " · " +
      picks.length;
  };

  /* ----------------------------------------------------------
     PREVENT CAMERA MOVEMENT WHILE USING MAP
  ---------------------------------------------------------- */

  for (const type of [
    "wheel",
    "pointermove",
    "keydown"
  ]) {
    dock.addEventListener(type, (event) => {
      event.stopPropagation();
    });
  }

  /* ----------------------------------------------------------
     SEAT INFORMATION
  ---------------------------------------------------------- */

  function describeSeat(id) {
    const seat = e.seats[id];

    if (!seat) {
      return "";
    }

    return [
      id,

      money(seat.price),

      busy.has(id)
        ? window.getSeatStatus(id)
        : picks.includes(id)
          ? "Selected"
          : "Available",

      seat.access && "Accessible",

      seat.limited && "Limited view"
    ]
      .filter(Boolean)
      .join(" · ");
  }

  /* ----------------------------------------------------------
     BUILD INTERACTIVE SEATING MATRIX
  ---------------------------------------------------------- */

  function buildSeatingMap() {
    buttons.clear();

    grid.replaceChildren();

    const seats = Object.entries(e.seats)
      .sort(
        (a, b) =>
          a[1].r - b[1].r ||
          a[1].c - b[1].c
      );

    const columns = new Map();

    for (const [, seat] of seats) {
      columns.set(
        seat.c,
        seat.block
      );
    }

    const sortedColumns = [
      ...columns.keys()
    ].sort((a, b) => a - b);

    const tracks = ["22px"];

    const columnPositions = new Map();

    /* Create seat columns and walking aisles */

    for (
      const [index, column] of
      sortedColumns.entries()
    ) {
      if (
        index > 0 &&
        columns.get(column) !==
          columns.get(
            sortedColumns[index - 1]
          )
      ) {
        tracks.push("10px");
      }

      tracks.push("32px");

      columnPositions.set(
        column,
        tracks.length
      );
    }

    grid.style.gridTemplateColumns =
      tracks.join(" ");

    let previousRow = null;

    for (const [id, seat] of seats) {
      /* Row letters A, B, C ... J */

      if (previousRow !== seat.r) {
        previousRow = seat.r;

        const label =
          document.createElement("b");

        label.textContent =
          seat.row ||
          String.fromCharCode(
            65 + seat.r
          );

        label.style.gridArea =
          seat.r + 1 + " / 1";

        label.className = "dockRow";

        grid.append(label);
      }

      /* Individual seat */

      const button =
        document.createElement("button");

      button.type = "button";

      button.className = "dockSeat";

      button.dataset.seat = id;

      button.style.gridArea =
        seat.r +
        1 +
        " / " +
        columnPositions.get(seat.c);

      button.textContent = id;

      /* Accessibility */

      if (seat.access) {
        button.classList.add(
          "dockAccessible"
        );
      }

      /* Obstructed or side view */

      if (seat.limited) {
        button.classList.add(
          "dockLimited"
        );
      }

      /* Select and deselect */

      button.onclick = () => {
        if (busy.has(id)) {
          notify("Seat unavailable");
          return;
        }

        pick(id);
      };

      /* Floating price information */

      button.onpointerenter = () => {
        info.textContent =
          describeSeat(id);
      };

      button.onfocus = () => {
        info.textContent =
          describeSeat(id);
      };

      button.onpointerleave = () => {
        if (
          focusId &&
          buttons.has(focusId)
        ) {
          info.textContent =
            describeSeat(focusId);
        } else {
          info.textContent =
            "Select a seat to preview";
        }
      };

      grid.append(button);

      buttons.set(id, button);
    }

    grid.scrollTop = 0;
    grid.scrollLeft = 0;
  }

  /* ----------------------------------------------------------
     SYNCHRONIZE 2D, 3D AND BOOKING STATE
  ---------------------------------------------------------- */

  studio.update = function () {
    const active =
      viewing &&
      [1, 2].includes(e?.model);

    dock.hidden = !active;

    if (!active) {
      mini.hidden = true;

      currentEvent = null;

      return;
    }

    /* Preserve existing comparison functionality */

    originalUpdate();

    /* Hide old non-interactive mini-map */

    mini.hidden = true;

    /* Rebuild only when changing shows */

    if (currentEvent !== e) {
      currentEvent = e;

      buildSeatingMap();
    }

    /* Update all seats */

    for (const [id, button] of buttons) {
      const selected =
        picks.includes(id);

      const unavailable =
        busy.has(id);

      const focused =
        focusId === id;

      button.disabled = unavailable;
      button.dataset.status = window.getSeatStatus(id);

      button.setAttribute(
        "aria-pressed",
        String(selected)
      );

      button.setAttribute(
        "aria-current",
        String(focused)
      );

      button.title = describeSeat(id);

      button.setAttribute(
        "aria-label",
        button.title
      );
    }

    /* Selected ticket count */

    toggle.textContent =
      (grid.hidden
        ? "Show seats"
        : "Hide seats") +
      " · " +
      picks.length +
      "/6";

    /* Current seat details */

    info.textContent =
      buttons.has(focusId)
        ? describeSeat(focusId)
        : "Choose a seat · tap again to remove";
  };
})();