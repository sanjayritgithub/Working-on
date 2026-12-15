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
        ? "Taken"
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