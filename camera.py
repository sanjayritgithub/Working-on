from pathlib import Path
import shutil
import tempfile
import subprocess


ROOT = Path(__file__).resolve().parent

root = ROOT / "static"

files = {}


def edit(name, old, new):

    path = root / name

    text = files.get(
        path,
        path.read_text(encoding="utf8")
    )

    if text.count(old) != 1:

        raise SystemExit(
            f"Stopped before writing. "
            f"Check {name} near {old[:40]}"
        )

    files[path] = text.replace(old, new)


# ==========================================
# 1. BOOK TICKETS BUTTON
# ==========================================

edit(
    "index.html",
    "Choose show &nbsp;",
    "Book tickets &nbsp;"
)


# ==========================================
# 2. CAMERA NAVIGATION CONTROLS
# ==========================================

edit(
    "index.html",

    '<section id="inspector"',

    '''
<div id="cameraBar" hidden>

  <button onclick="frontView()">
    Front view
  </button>

  <button onclick="overview()">
    Full map
  </button>

  <button onclick="moveRow(-1)">
    ← Previous
  </button>

  <button
    id="rowZoom"
    onclick="moveRow(0)"
  >
    Zoom in
  </button>

  <button onclick="moveRow(1)">
    Next →
  </button>

</div>

<section id="inspector"'''
)


# ==========================================
# 3. CAMERA CONTROL CSS
# ==========================================

edit(

    "style.css",

    "#sportsMenu {\n  display: flex;",

    """
#cameraBar:not([hidden]) {

    display: flex;

    gap: 6px;

    justify-content: center;

    flex-wrap: wrap;

    margin: 12px auto;
}

#cameraBar button {

    padding: 9px 13px;

    font-size: 13px;
}

#cameraBar #rowZoom {

    background: #784bea;

    color: white;
}

#cameraBar button:disabled {

    opacity: .4;
}

#sportsMenu {
  display: flex;"""
)


# ==========================================
# 4. AUTOMATIC 3D BOOKING ENTRY
# ==========================================

edit(

    "discover.js",

    "  seatMode(false);",

    "  seatMode(!!world);"
)


edit(

    "discover.js",

    "  window.scrollTo(0, 0);",

    """
  if (world) {

    frontView(true);

  } else {

    window.scrollTo(0, 0);
  }
"""
)


edit(

    "discover.js",

    "    if (e.model < 3) world.build(e);",

    """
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
"""
)


# Preserve manual 2D selection

edit(

    "index.html",

    'onclick="seatMode(false)"',

    'onclick="manualMap=true;seatMode(false)"'
)


# ==========================================
# 5. INTERACTIVE ROW SELECTION
# ==========================================

edit(

    "floor.js",

    'onchange="picker(+this.value)"',

    'onchange="focusRow(+this.value)"'
)


# ==========================================
# 6. FRONT CAMERA AND AUTO ZOOM
# ==========================================

edit(

    "app.js",

    "function home() {",

    """

let tourTimer;

let rowIndex = 0;

let manualMap = false;


function stopTour() {

  clearTimeout(tourTimer);
}


function frontView(auto = false) {

  stopTour();

  if (!viewing || !world) return;

  focusId = null;

  rowIndex = e.model
    ? Math.floor(e.rows / 2)
    : 0;

  if (e.model) {

    picker(rowIndex);
  }

  lens(1);

  world.front(auto);

  draw();

  el("view").textContent =
    e.model === 1
      ? "SCREEN VIEW"
      : "STAGE VIEW";

  el("rowZoom").textContent =
    e.model
      ? "Zoom into row"
      : "Zoom into block";


  if (auto) {

    if (

      matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches

    ) {

      overview();

    } else {

      tourTimer = setTimeout(() => {

        overview();

        tourTimer = setTimeout(() => {

          focusRow(rowIndex);

        }, 1450);

      }, 1600);
    }
  }
}


function focusRow(index) {

  stopTour();

  if (!world || !viewing) return;

  const blocks = Object.keys(
    e.seats
  );

  const count = e.model
    ? e.rows
    : blocks.length;

  rowIndex = (
    index + count
  ) % count;

  focusId = null;


  if (e.model) {

    picker(rowIndex);
  }


  const label = e.model

    ? "Row " + rowName(rowIndex)

    : blocks[rowIndex];


  el("view").textContent =
    label + " · 3D";

  el("rowZoom").textContent =
    label;

  lens(1);

  world.focusBand(rowIndex);

  draw();
}


function moveRow(delta) {

  focusRow(
    rowIndex + delta
  );
}


function home() {

  stopTour();

  manualMap = false;

  el("cameraBar").hidden = true;
"""
)


# ==========================================
# 7. COMPLETE SEAT MATRIX VIEW
# ==========================================

edit(

    "app.js",

    "function overview() {",

    """
function overview() {

  stopTour();

  if (viewing) {

    el("rowZoom").textContent =
      e.model
        ? "Zoom into row"
        : "Zoom into block";

    rowIndex = e.model
      ? Math.floor(e.rows / 2)
      : 0;
  }
"""
)


# ==========================================
# 8. SWITCH BETWEEN 2D AND 3D
# ==========================================

edit(

    "app.js",

    "  viewing = on;",

    """
  stopTour();

  el("cameraBar").hidden = !on;

  viewing = on;
"""
)


# ==========================================
# 9. VIEW FROM SELECTED SEAT
# ==========================================

edit(

    "app.js",

    "function showView(id) {",

    """
function showView(id) {

  stopTour();

  rowIndex = e.model

    ? e.seats[id].r

    : Object.keys(e.seats).indexOf(id);

  el("rowZoom").textContent = e.model

    ? "Back to row"

    : "Back to block";
"""
)


# Cancel automatic camera movement
# when customer changes camera manually

edit(

    "app.js",

    "function lens(factor) {",

    """
function lens(factor) {

  stopTour();
"""
)


edit(

    "app.js",

    "  if (viewing && e.model) picker();",

    "  if (viewing && e.model) picker(rowIndex);"
)


# ==========================================
# 10. THREE.JS SMOOTH CAMERA ANIMATION
# ==========================================

w = "world.js"


edit(

    w,

    "function animate() {",

    """

let mode = "map";

let band = 0;

let lastTick = 0;


function animate() {
"""
)


edit(

    w,

    '  const k = matchMedia("(prefers-reduced-motion:reduce)").matches ? 1 : 0.105;',

    """

  const now = performance.now();

  const dt = Math.min(

    100,

    Math.max(

      8,

      now - lastTick
    )
  );

  lastTick = now;

  const k = matchMedia(

    "(prefers-reduced-motion:reduce)"

  ).matches

    ? 1

    : 1 - Math.exp(-dt / 170);

"""
)


# ==========================================
# 11. FRONT-FACING CAMERA
# ==========================================

edit(

    w,

    "export function overview() {",

    """

export function front(snap = false) {

  current = null;

  mode = "front";


  // Concert, movie and comedy screen widths

  const width = [
    32,
    18,
    9
  ][e.model];


  const distance = Math.max(

    width * 0.88,

    width * 1.13 / cam.aspect
  );


  // Front camera position

  goal = v(

    0,

    1 + width * 0.19,

    distance - 6.7
  );


  // Camera looks at the centre of the screen

  target = v(

    0,

    1 + width * 0.23,

    -6.7
  );


  cam.zoom = 1;

  cam.fov = 54;

  cam.updateProjectionMatrix();


  if (snap) {

    cam.position.copy(goal);

    look.copy(target);
  }


  animate();
}


/* =========================================
   ZOOM INTO SELECTED ROW OR BLOCK
========================================= */

export function focusBand(index) {

  current = null;

  mode = "row";

  band = index;

  cam.zoom = 1;

  cam.fov = 43;

  cam.updateProjectionMatrix();


  // Movies, theatre and stand-up

  if (e.model) {

    const row = Object.values(

      e.seats

    )

    .filter(

      seat => seat.r === index

    )

    .map(pos);


    const box = new T.Box3()

      .setFromPoints(row);


    target = box

      .getCenter(v())

      .add(
        v(0, 0.55, 0)
      );


    const span = box.getSize(v());


    const distance = Math.max(

      6,

      span.x * 1.52 / cam.aspect,

      span.z * 1.8
    );


    goal = target.clone().add(

      v(

        0,

        distance * 0.86,

        distance * 0.51
      )
    );

  } else {


    // Concert standing blocks

    const block = Object.values(

      e.seats

    )[index];


    target = v(

      block.x,

      0,

      block.z
    );


    const distance = Math.max(

      block.w * 1.5 / cam.aspect,

      block.d * 1.8
    );


    goal = target.clone().add(

      v(

        0,

        distance * 0.96,

        distance * 0.28
      )
    );


    scene.children

      .filter(

        object => object.userData.label

      )

      .forEach(

        object => object.visible = true
      );
  }


  animate();
}


export function overview() {

  mode = "map";
"""
)


# ==========================================
# 12. MAINTAIN CAMERA WHEN RESIZING
# ==========================================

edit(

    w,

    "  if (current) preview(current);\n  else overview();",

    """

  const previousZoom = cam.zoom;

  if (current) {

    preview(current);

  } else if (mode === "front") {

    front();

  } else if (mode === "row") {

    focusBand(band);

  } else {

    overview();
  }

  lens(previousZoom);

"""
)


# ==========================================
# 13. PREVENT ACCIDENTAL FRONT VIEW BOOKING
# ==========================================

edit(

    w,

    '  if (current || !document.body.classList.contains("viewing")) return;',

    """
  if (

    mode === "front" ||

    current ||

    !document.body.classList.contains("viewing")

  ) return;
"""
)


edit(

    w,

    "  yaw = 0;\n  current = id;",

    """

  mode = "seat";

  yaw = 0;

  current = id;

"""
)


# ==========================================
# 14. HIGHLIGHT THE SELECTED ROW
# ==========================================

edit(

    w,

    '            : ["#ffcf60",',

    '            : mode==="row" && e.seats[id].r===band ? "#50f4e8" : ["#ffcf60",'
)


edit(

    "app.js",

    "  if (world) lens(1);",

    """

  if (world) lens(1);

  if (viewing) draw();

"""
)


edit(

    "app.js",

    "  lens(0.5);",

    """

  lens(0.5);

  draw();

"""
)


# ==========================================
# 15. SPORTS STADIUM CAMERA BUTTONS
# ==========================================

s = "stadium.js"


edit(

    "stadium.html",

    '<button id="wide">',

    '''

<button id="prevBlock">

  ← Section

</button>

<button id="nextBlock">

  Section →

</button>

<button id="wide">'''
)


# ==========================================
# 16. EXPLORE DIFFERENT STADIUM SECTIONS
# ==========================================

edit(

    s,

    "setup();\nresize();",

    """

let fieldTimer;


function shiftBlock(delta) {

  if (flat) return;

  sector = (

    sector + delta + 16

  ) % 16;


  zoom = 1;

  closeView = true;

  pov = false;

  update();
}


$("prevBlock").onclick = () => {

  shiftBlock(-1);
};


$("nextBlock").onclick = () => {

  shiftBlock(1);
};


setup();

resize();

"""
)


edit(

    s,

    "function camera() {",

    """

function camera() {

  clearTimeout(fieldTimer);

  $("prevBlock").disabled = flat;

  $("nextBlock").disabled = flat;

"""
)


# ==========================================
# 17. STADIUM AUTOMATIC INTRO ANIMATION
# ==========================================

edit(

    s,

    "cam.position.set(97, 103, 110);\nupdate();",

    """

sector = 4;


const intro =

  !flat &&

  !matchMedia(

    "(prefers-reduced-motion: reduce)"

  ).matches;


pov = intro;

zoom = 1;

update();


if (intro) {

  cam.position.copy(goal);

  look.copy(aim);

  tick();


  fieldTimer = setTimeout(

    () => shiftBlock(0),

    1600
  );
}

"""
)


# ==========================================
# 18. CREATE BACKUP BEFORE UPDATING
# ==========================================

backup = Path(

    tempfile.mkdtemp(

        prefix="SeatVerse-backup-",

        dir=ROOT.parent
    )
)


for path, text in files.items():

    # Optional JavaScript syntax validation

    if (

        path.suffix == ".js"

        and shutil.which("node")

    ):

        subprocess.run(

            [

                "node",

                "--input-type=module",

                "--check"
            ],

            input=text,

            text=True,

            check=True
        )


    shutil.copy2(

        path,

        backup / path.name
    )


# ==========================================
# 19. SAVE UPDATED FILES
# ==========================================

try:

    for path, text in files.items():

        path.write_text(

            text,

            encoding="utf8"
        )

        print("Updated:", path.name)


except Exception:

    for path in files:

        shutil.copy2(

            backup / path.name,

            path
        )

    raise


print()

print("====================================")

print("SEATVERSE CAMERA UPDATE COMPLETED")

print("====================================")

print("Front screen camera enabled")

print("Automatic seat zoom enabled")

print("Previous and next row enabled")

print("Concert block navigation enabled")

print("Current row highlighting enabled")

print("Stadium camera updated")

print("Existing backend unchanged")

print("Backup saved:", backup)

print("====================================")