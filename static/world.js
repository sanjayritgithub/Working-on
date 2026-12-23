import {lounge,clearLounge,film} from "./lounge.js";
import { viewer, glow } from "./viewer.js";
import * as T from "./three.module.min.js";

/* ==========================================================
   SEATVERSE IMMERSIVE 3D ENGINE
   ========================================================== */

const host = document.getElementById("scene");

if (!host) {
  throw new Error("Missing #scene element");
}

const renderer = new T.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: "high-performance"
});

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio || 1, innerWidth<760?1:1.5)
);

renderer.outputColorSpace = T.SRGBColorSpace;

renderer.domElement.style.display = "block";

renderer.domElement.style.touchAction = "none";

host.appendChild(renderer.domElement);

if (getComputedStyle(host).position === "static") {
  host.style.position = "relative";
}


/* ==========================================================
   CAMERA AND GLOBAL STATE
   ========================================================== */

const cam = new T.PerspectiveCamera(
  54,
  1,
  0.04,
  500
);

const ray = new T.Raycaster();

const v = (x = 0, y = 0, z = 0) =>
  new T.Vector3(x, y, z);

const clamp = (value, min, max) =>
  Math.min(max, Math.max(min, value));

const reducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
);

const DEFAULT_ZOOM = 0.5;

const COLORS = {
  VIP: "#ffcf60",
  Premium: "#fd66ae",
  Gold: "#9974ff",
  Standard: "#51cfff",

  selected: "#8B5CF6",
  booked: "#454854",
  held: "#ff9f32",
  unavailable: "#484856",
  accessible: "#429fff",
  focused: "#50f4e8"
};

let scene = null;
let e = null;

let chairs = null;
let backs = null;
let room = null;

let ids = [];
let zones = [];
let labels = [];

let current = null;

let mode = "map";
let band = 0;

let goal = v(0, 30, 50);
let target = v();
let look = v();

let frame = 0;

let lastTick = performance.now();

let yaw = 0;
let pitch = 0;

let busySeats = new Set();

let selected = [];

let stageLights = [];

let crowdGroups = [];

let soundGroup = null;

let tools = null;


/* ==========================================================
   HTML SEAT LABELS
   ========================================================== */

const tags = document.createElement("div");

tags.id = "seatTags";

tags.style.pointerEvents = "none";

host.append(tags);


/* ==========================================================
   CAMERA ANIMATION
   ========================================================== */

let houseLight, screenGlow, glide;
function animate() {

  if (!scene || !e) return;

  cancelAnimationFrame(frame);

  const now = performance.now();

  const dt = clamp(
    now - lastTick,
    8,
    100
  );

  lastTick = now;

  let speed = reducedMotion.matches
    ? 1
    : 1 - Math.exp(-dt / 180);

  if(glide && mode==="seat" && !reducedMotion.matches && glide.dest.equals(goal)){
    const t=clamp((now-glide.start)/glide.duration,0,1);
    const eased=t*t*(3-2*t);
    speed=(eased-glide.previous)/Math.max(1e-8,1-glide.previous);
    glide.previous=eased;
    if(t>=1){speed=1;glide=null;}
  }else glide=null;

  // A seated view dims the house lights while preserving the stage highlights.
  if (houseLight && e.model) {
    const blend = reducedMotion.matches ? 1 : 1 - Math.exp(-dt/220);
    houseLight.intensity += ((mode === "seat" ? 1.24 : 1.82)-houseLight.intensity)*blend;
    screenGlow.intensity += ((mode === "seat" ? 74 : 28)-screenGlow.intensity)*blend;
  }
  cam.position.lerp(
    goal,
    speed
  );

  look.lerp(
    target,
    speed
  );

  const rotation = new T.Quaternion()
    .setFromRotationMatrix(

      new T.Matrix4().lookAt(
        goal,
        target,
        cam.up
      )

    );

  cam.quaternion.slerp(
    rotation,
    speed
  );

  renderer.render(scene, cam);window.svFrame?.();

  drawTags();

  updateCompass();

  if (current) {
    coverage();
  }

  const distance =
    cam.position.distanceTo(goal) +
    look.distanceTo(target);

  if (

    distance > 0.003 ||

    cam.quaternion.angleTo(rotation) >
      0.0002

  ) {

    frame = requestAnimationFrame(
      animate
    );

  }
}


/* ==========================================================
   RESPONSIVE RENDERER
   ========================================================== */

function resize() {

  const width = host.clientWidth;

  const height = host.clientHeight;

  if (!width || !height) return;

  cam.aspect = width / height;

  cam.updateProjectionMatrix();

  renderer.setSize(width, height);
}


new ResizeObserver(() => {

  resize();

  if (!scene || !e) return;

  if (mode === "seat") {

    applyView();

  } else if (mode === "rear") {

    rearOverview();

  } else if (mode === "row") {

    focusBand(band);

  } else if (mode === "front") {

    front();

  } else {

    overview();

  }

}).observe(host);

resize();


/* ==========================================================
   BASIC 3D OBJECT
   ========================================================== */

function box(
  x,
  y,
  z,
  width,
  height,
  depth,
  color,
  lit = false,
  parent = scene
) {

  const geometry = new T.BoxGeometry(
    width,
    height,
    depth
  );

  const material = lit

    ? new T.MeshBasicMaterial({
        color
      })

    : new T.MeshStandardMaterial({

        color,

        roughness: 0.8,

        metalness: 0.05

      });

  const object = new T.Mesh(
    geometry,
    material
  );

  object.position.set(x, y, z);

  parent.add(object);

  return object;
}


/* ==========================================================
   ROUNDED CUSHION GEOMETRY
   ========================================================== */

function cushion(
  width,
  height,
  depth,
  radius = 0.06
) {

  radius = Math.min(
    radius,
    width / 2,
    height / 2,
    depth / 2
  );

  const geometry = new T.BoxGeometry(
    width,
    height,
    depth,
    4,
    4,
    4
  );

  const positions =
    geometry.attributes.position;

  const normals =
    geometry.attributes.normal;

  const limit = v(
    width / 2 - radius,
    height / 2 - radius,
    depth / 2 - radius
  );

  const minimum =
    limit.clone().negate();

  for (
    let i = 0;
    i < positions.count;
    i++
  ) {

    const point = v()
      .fromBufferAttribute(
        positions,
        i
      );

    const base = point
      .clone()
      .clamp(minimum, limit);

    const normal = point
      .clone()
      .sub(base)
      .normalize();

    base.addScaledVector(
      normal,
      radius
    );

    positions.setXYZ(
      i,
      base.x,
      base.y,
      base.z
    );

    normals.setXYZ(
      i,
      normal.x,
      normal.y,
      normal.z
    );

  }

  geometry.computeBoundingSphere();

  return geometry;
}


/* ==========================================================
   SEAT POSITION
   ========================================================== */

let survey={};
const seatPoints=new WeakMap();
const viewCache=new Map();
let blockers=[],audienceBoxes=[];
document.getElementById('crowd').addEventListener('change',()=>{
  viewCache.clear();
  if(e?.model===1)window.updateCinema?.();
});
function pos(seat) {
  if(seatPoints.has(seat))return v(...seatPoints.get(seat));

  const r = seat.r;

  const c = seat.c;

  const block = seat.block ?? 0;

  const blockCount =
    e.blocks?.length || 1;

  const x =

    c -

    (e.cols - 1) / 2 +

    (
      block -
      (blockCount - 1) / 2
    ) * 1.25;

  // Curved comedy and theatre seating.

  if (e.model === 2) {

    const radius =
      9 + r * 1.12;

    const angle =
      (x * 0.88) / radius;

    return v(

      Math.sin(angle) * radius,

      r * 0.35,

      Math.cos(angle) * radius - 6

    );

  }

  // Cinema seating.
  // Row A is closest to the screen.

  return v(

    x * (survey.seatPitch??.85),

    r * (survey.rise??.29),

    r * (survey.rowDepth??1.15) + (survey.firstRow??6)

  );
}


/* ==========================================================
   CUSTOMER EYE POSITION
   ========================================================== */

function eyePos(id) {

  const seat = e.seats[id];

  if (!seat) return null;

  if (e.model === 0) {

    return v(

      seat.x,

      1.75,

      seat.z

    );

  }

  return pos(seat).add(
    v(0, survey.eyeHeight??1.34, 0)
  );
}


/* ==========================================================
   SCREEN INFORMATION
   ========================================================== */

function screenInfo() {

  const width =

    e.model === 0

      ? 32

      : e.model === 1

        ? (survey.screenWidth??18)

        : 9;

  return {

    width,

    height: width * 0.46,

    z: -6.7

  };
}


/* ==========================================================
   SEAT STATUS
   ========================================================== */

function statusOf(id) {

  if (busySeats.has(id)) {

    const status =
      window.getSeatStatus?.(id);

    if (status === "booked") {
      return "booked";
    }

    if (status === "held") {
      return "held";
    }

    return "unavailable";

  }

  if (selected.includes(id)) {
    return "selected";
  }

  if (e?.seats?.[id]?.access) {
    return "accessible";
  }

  return "available";
}


function statusText(id) {

  const status = statusOf(id);

  switch (status) {

    case "booked":
      return "Booked";

    case "held":
      return "Held";

    case "unavailable":
      return "Unavailable";

    case "selected":
      return "Selected";

    case "accessible":
      return "Accessible";

    default:
      return "Available";

  }
}


function seatDescription(id) {

  const seat = e?.seats?.[id];

  if (!seat) return "";

  return (

    id +

    " · ₹" +

    Number(seat.price)
      .toLocaleString("en-IN") +

    " · " +

    statusText(id) +

    (
      seat.limited
        ? " · Limited view"
        : ""
    )

  );
}


/* ==========================================================
   ROOM VISIBILITY
   ========================================================== */

function setInterior(visible) {

  if (room) {
    room.visible = visible;
  }

  labels.forEach(label => {

    label.visible = !visible;

  });

  if (!visible && tools) {

    tools.note.textContent = "";

  }
}


/* ==========================================================
   FIRST POV
   SCREEN SIDE FACING THE THEATRE
   ========================================================== */

export function front(snap = false) {

  if (!scene || !e) return;

  if (!e.model || !ids.length) {

    overview();

    return;

  }

  current = null;

  mode = "front";

  setInterior(false);

  const points = ids.map(
    id => pos(e.seats[id])
  );

  const bounds = new T.Box3()
    .setFromPoints(points);

  target = bounds
    .getCenter(v())
    .add(v(0, 0.65, 0));

  const forward =
    v(0, -0.35, 1).normalize();

  const up =
    v(0, 1, 0.35).normalize();

  cam.zoom = DEFAULT_ZOOM;

  cam.fov = clamp(
    105 / cam.aspect,
    28,
    59
  );

  const tan =

    Math.tan(

      T.MathUtils.degToRad(
        cam.fov / 2
      )

    ) / cam.zoom;

  let distance = 4;

  for (const point of points) {

    const p = point
      .clone()
      .sub(target);

    distance = Math.max(

      distance,

      Math.max(

        (Math.abs(p.x) + 0.7) /
        (tan * cam.aspect * 0.91),

        (Math.abs(p.dot(up)) + 0.95) /
        (tan * 0.76)

      ) - p.dot(forward) + 0.85

    );

  }

  goal = target
    .clone()
    .addScaledVector(
      forward,
      -distance
    );

  if (goal.z < -5.7) {

    goal.z = -5.7;

    goal.y =

      target.y +

      Math.sqrt(

        Math.max(

          0,

          distance ** 2 -
          (target.z - goal.z) ** 2

        )

      ) + 2;

  }

  cam.updateProjectionMatrix();

  setInterior(
    goal.y < bounds.max.y + 8
  );

  if (snap) {

    cam.position.copy(goal);

    look.copy(target);

    cam.lookAt(look);

  }

  renderer.domElement.style.cursor =
    "pointer";

  color(busySeats, selected);

  animate();
}


/* ==========================================================
   REAR THEATRE OVERVIEW
   ========================================================== */

function rearOverview() {

  if (

    !scene ||

    e?.model !== 1 ||

    !ids.length

  ) {

    return;

  }

  mode = "rear";

  current = null;

  setInterior(true);

  const bounds = new T.Box3()
    .setFromPoints(

      ids.map(
        id => pos(e.seats[id])
      )

    );

  const last = bounds.max;

  const screen = screenInfo();

  goal = v(

    0,

    last.y + 1.98,

    last.z + 1.74

  );

  target = v(

    0,

    1.12,

    screen.z

  );

  cam.zoom = DEFAULT_ZOOM;

  const half = Math.max(

    11.6,

    screen.width * 0.66 /
      cam.aspect

  );

  cam.fov = T.MathUtils.radToDeg(

    2 * Math.atan(

      cam.zoom * half /
      goal.distanceTo(target)

    )

  );

  yaw = 0;

  pitch = Math.atan2(

    target.y - goal.y,

    goal.z - target.z

  );

  cam.updateProjectionMatrix();

  renderer.domElement.style.cursor =
    "grab";

  animate();
}


/* ==========================================================
   COMPLETE SEATING MAP
   ========================================================== */

export function overview() {

  if (!scene || !e) return;

  current = null;

  mode = "map";

  setInterior(false);

  cam.zoom = DEFAULT_ZOOM;

  cam.fov = 28.6;

  cam.updateProjectionMatrix();

  renderer.domElement.style.cursor =
    "default";

  const booking =

    document.body.classList.contains(
      "book"
    ) ||

    document.body.classList.contains(
      "viewing"
    );

  const mobile =
    host.clientWidth < 740;

  if (
    booking &&
    e.model === 1 &&
    ids.length
  ) {

    const bounds = new T.Box3()
      .setFromPoints(

        ids.map(
          id => pos(e.seats[id])
        )

      );

    const size =
      bounds.getSize(v());

    target = bounds
      .getCenter(v())
      .add(v(0, 0.7, -0.85));

    const tan =

      Math.tan(

        T.MathUtils.degToRad(
          cam.fov / 2
        )

      ) / cam.zoom;

    const distance = Math.max(

      (size.x / 2 + 1.7) /
        (tan * cam.aspect) + 3,

      (size.z + 4.6) /
        (2 * tan) + 1

    );

    goal = target
      .clone()
      .addScaledVector(

        v(0, 1, 0.34).normalize(),

        distance

      );

  } else if (
    booking &&
    e.model === 2 &&
    ids.length
  ) {

    const bounds = new T.Box3()
      .setFromPoints(

        ids.map(
          id => pos(e.seats[id])
        )

      );

    bounds.expandByVector(
      v(1.5, 1, 1.5)
    );

    target = bounds.getCenter(v());

    const size = bounds.getSize(v());

    const tan =

      Math.tan(

        T.MathUtils.degToRad(
          cam.fov / 2
        )

      ) / cam.zoom;

    const distance = Math.max(

      size.x / (2 * tan * cam.aspect),

      size.z / (2 * tan),

      12

    ) * 1.35;

    goal = target.clone().add(

      v(
        0,
        distance * 0.95,
        distance * 0.34
      )

    );

  } else if (
    booking &&
    e.model === 0
  ) {

    // Complete concert arena.

    const distance = Math.max(
      80,
      60 / cam.aspect
    );

    target = v(0, 1, 25);

    goal = target.clone().add(

      v(
        0,
        distance * 0.95,
        distance * 0.34
      )

    );

  } else {

    const scale =
      e.model === 0 ? 1 : 0.34;

    goal = v(

      30 * scale,

      42 * scale,

      60 * scale

    ).multiplyScalar(
      mobile ? 1.6 : 1
    );

    target = v(

      mobile ? 0 : -22 * scale,

      mobile ? 15 * scale : 0,

      17 * scale

    );

  }

  color(busySeats, selected);

  animate();
}


/* ==========================================================
   ROW AND CONCERT BLOCK ZOOM
   ========================================================== */

export function focusBand(index) {

  if (!scene || !e) return;

  mode = "row";

  current = null;

  setInterior(false);

  cam.zoom = DEFAULT_ZOOM;

  cam.fov = 22.3;

  cam.updateProjectionMatrix();

  if (e.model !== 0) {

    band = clamp(

      Number(index) || 0,

      0,

      e.rows - 1

    );

    const row = Object.values(e.seats)

      .filter(
        seat => seat.r === band
      )

      .map(pos);

    if (!row.length) {

      return overview();

    }

    const bounds = new T.Box3()
      .setFromPoints(row);

    target = bounds
      .getCenter(v())
      .add(v(0, 0.55, 0));

    const size = bounds.getSize(v());

    const distance = Math.max(

      6,

      size.x * 1.52 / cam.aspect,

      size.z * 1.8

    );

    goal = target.clone().add(

      v(
        0,
        distance * 0.86,
        distance * 0.51
      )

    );

  } else {

    const blocks =
      Object.values(e.seats);

    band = clamp(

      Number(index) || 0,

      0,

      blocks.length - 1

    );

    const block = blocks[band];

    if (!block) {

      return overview();

    }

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

  }

  color(busySeats, selected);

  animate();
}


/* ==========================================================
   360 DEGREE CAMERA
   ========================================================== */

function direction() {

  return v(

    Math.sin(yaw) * Math.cos(pitch),

    Math.sin(pitch),

    -Math.cos(yaw) * Math.cos(pitch)

  );
}


function applyView() {

  target = goal.clone().add(

    direction().multiplyScalar(10)

  );

  cam.updateProjectionMatrix();

  animate();
}


/* ==========================================================
   AUTOMATIC SCREEN ALIGNMENT
   ========================================================== */

function aimScreen() {

  const screen = screenInfo();

  const centre = v(

    0,

    1 + screen.height / 2,

    screen.z

  );

  const delta = centre.clone().sub(
    goal
  );

  yaw = Math.atan2(
    delta.x,
    -delta.z
  );

  pitch = Math.atan2(

    delta.y,

    Math.hypot(delta.x, delta.z)

  );

  const forward = delta
    .clone()
    .normalize();

  const right = forward
    .clone()
    .cross(v(0, 1, 0))
    .normalize();

  const up = right
    .clone()
    .cross(forward);

  let tan = 0;

  for (const x of [

    -screen.width / 2,

    screen.width / 2

  ]) {

    for (const y of [

      1,

      1 + screen.height

    ]) {

      const point = v(
        x,
        y,
        screen.z
      ).sub(goal);

      const depth = Math.max(

        point.dot(forward),

        0.1

      );

      tan = Math.max(

        tan,

        Math.abs(point.dot(right)) /
          (depth * cam.aspect),

        Math.abs(point.dot(up)) /
          depth

      );

    }
  }

  cam.fov = clamp(

    2 *
    Math.atan(
      tan * 1.08 * DEFAULT_ZOOM
    ) *
    180 /
    Math.PI,

    54,

    95

  );
}


/* ==========================================================
   SELECTED SEAT POV
   ========================================================== */

export function preview(
  id,
  keepDirection = false
) {

  if (
    !scene ||
    !e ||
    !e.seats[id]
  ) {

    return;

  }

  if (busySeats.has(id)) {

    window.notify?.(
      seatDescription(id)
    );

    return;

  }

  const point = eyePos(id);

  if (!point) return;

  current = id;

  mode = "seat";

  cam.zoom = DEFAULT_ZOOM;

  goal = point;
  glide={dest:point.clone(),start:performance.now(),previous:0,
    duration:clamp(360+cam.position.distanceTo(point)*18,380,900)};

  setInterior(true);

  renderer.domElement.style.cursor =
    "grab";

  if (!keepDirection) {

    aimScreen();

  }

  applyView();
}


/* ==========================================================
   CAMERA DIRECTION CONTROLS
   ========================================================== */

export function lookAt(where) {

  if (
    !current &&
    mode !== "rear"
  ) {

    return;

  }

  switch (where) {

    case "screen":

      aimScreen();

      break;

    case "left":

      yaw = -Math.PI / 2;

      pitch = 0;

      break;

    case "right":

      yaw = Math.PI / 2;

      pitch = 0;

      break;

    case "behind":

      yaw = Math.PI;

      pitch = 0;

      break;

    case "ceiling":

      pitch = 1.565;

      break;

    case "floor":

      pitch = -1.565;

      break;

    default:

      return;

  }

  applyView();
}

window.lookAt = lookAt;


/* ==========================================================
   CAMERA ZOOM
   ========================================================== */

export function lens(factor) {

  const zoom = Number(factor);

  if (!Number.isFinite(zoom)) {
    return;
  }

  cam.zoom = clamp(
    zoom,
    0.35,
    4
  );

  cam.updateProjectionMatrix();

  animate();
}


/* ==========================================================
   SCREEN FRAMING ESTIMATION
   ========================================================== */

function coverage() {

  if (!tools || !current) return;

  const screen = screenInfo();

  let inside = 0;

  const columns = 20;

  const rows = 10;

  for (let x = 0; x < columns; x++) {

    for (let y = 0; y < rows; y++) {

      const point = v(

        (
          (x + 0.5) / columns - 0.5
        ) * screen.width,

        1 +
          ((y + 0.5) / rows) *
          screen.height,

        screen.z

      );

      point.project(cam);

      if (

        Math.abs(point.x) <= 1 &&

        Math.abs(point.y) <= 1 &&

        Math.abs(point.z) <= 1

      ) {

        inside++;

      }

    }
  }

  const percentage = Math.round(

    inside /
    (columns * rows) *
    100

  );

  tools.note.textContent =

    percentage +

    "% in frame · estimate";
}


/* ==========================================================
   LIVE SEAT COLOUR SYSTEM
   ========================================================== */

export function color(
  busy = new Set(),
  picks = []
) {

  if (!scene || !e) return;

  busySeats = new Set(
    busy || []
  );

  const added = picks.filter(

    id => !selected.includes(id)

  );

  selected = [...picks];

  if (tools) {

    tools.refresh();

    tools.sound.hidden =
      e.model !== 1;

  }

  // Concert standing zones.

  if (e.model === 0) {

    zones.forEach(zone => {

      const active =
        selected.includes(zone.name);

      zone.material.emissive.set(

        active
          ? 0x198856
          : 0x000000

      );

      zone.material.emissiveIntensity =
        active ? 0.8 : 0;

    });

    animate();

    return;

  }

  if (!chairs || !backs) return;

  ids.forEach((id, index) => {

    const seat = e.seats[id];

    const status = statusOf(id);

    let seatColor =
      COLORS[seat.tier] ||
      COLORS.Standard;

    if (status === "booked") {

      seatColor = COLORS.booked;

    } else if (status === "held") {

      seatColor = COLORS.held;

    } else if (status === "unavailable") {

      seatColor = COLORS.unavailable;

    } else if (status === "selected") {

      seatColor = COLORS.selected;

    } else if (status === "accessible") {

      seatColor = COLORS.accessible;

    } else if (

      mode === "row" &&

      seat.r === band

    ) {

      seatColor = COLORS.focused;

    }

    const tint = new T.Color(
      seatColor
    );

    chairs.setColorAt(index, tint);

    backs.setColorAt(index, tint);

  });

  if (chairs.instanceColor) {

    chairs.instanceColor.needsUpdate =
      true;

  }

  if (backs.instanceColor) {

    backs.instanceColor.needsUpdate =
      true;

  }

  const valid = added.filter(

    id =>
      e.seats[id] &&
      !busySeats.has(id)

  );

  if (
    valid.length &&
    !reducedMotion.matches
  ) {

    glow(

      scene,

      valid.map(id =>

        pos(e.seats[id]).add(
          v(0, 0.76, 0)
        )

      ),

      animate

    );

  }

  animate();
}


/* ==========================================================
   CINEMA SCREEN AND CONCERT LED DISPLAY
   ========================================================== */

function createScreen(width) {

  const canvas =
    document.createElement("canvas");

  canvas.width = 1600;

  canvas.height = 736;

  const ctx =
    canvas.getContext("2d");

  const concert = e.model === 0;

  const gradient =
    ctx.createLinearGradient(

      0,

      0,

      concert ? 1600 : 0,

      736

    );

  if (concert) {

    gradient.addColorStop(
      0,
      "#130828"
    );

    gradient.addColorStop(
      0.45,
      "#7520ac"
    );

    gradient.addColorStop(
      1,
      "#f32176"
    );

  } else {

    gradient.addColorStop(
      0,
      "#171338"
    );

    gradient.addColorStop(
      0.45,
      "#57318b"
    );

    gradient.addColorStop(
      0.75,
      "#de5689"
    );

    gradient.addColorStop(
      1,
      "#ffb880"
    );

  }

  ctx.fillStyle = gradient;

  ctx.fillRect(
    0,
    0,
    1600,
    736
  );

  if (concert) {

    // Equalizer artwork.

    for (let i = 0; i < 100; i++) {

      const height =

        60 +

        Math.abs(
          Math.sin(i * 0.29)
        ) * 270;

      ctx.fillStyle =
        "rgba(255,255,255,0.14)";

      ctx.fillRect(

        i * 16,

        736 - height,

        8,

        height

      );

    }

    ctx.strokeStyle =
      "rgba(255,255,255,0.18)";

    ctx.lineWidth = 4;

    for (let i = 0; i < 8; i++) {

      ctx.beginPath();

      ctx.arc(

        800,

        368,

        140 + i * 47,

        0,

        Math.PI * 2

      );

      ctx.stroke();

    }

  } else {

    // Original cinema sunset.

    ctx.fillStyle = "#ffdfa5";

    ctx.beginPath();

    ctx.arc(

      800,

      556,

      110,

      0,

      Math.PI * 2

    );

    ctx.fill();

    for (let layer = 0; layer < 3; layer++) {

      ctx.fillStyle = [

        "#71316a",

        "#36254c",

        "#161533"

      ][layer];

      ctx.beginPath();

      ctx.moveTo(0, 736);

      for (

        let x = 0;

        x <= 1600;

        x += 8

      ) {

        const y =

          570 +

          layer * 55 -

          0.0003 * (x - 800) ** 2 +

          25 * Math.sin(
            x * 0.017 + layer
          );

        ctx.lineTo(x, y);

      }

      ctx.lineTo(1600, 736);

      ctx.fill();

    }

  }

  ctx.fillStyle = "#ffffff";

  ctx.textAlign = "center";

  ctx.font = "bold 36px sans-serif";

  ctx.fillText(

    concert
      ? "S E A T V E R S E   L I V E"
      : "S E A T V E R S E",

    800,

    150

  );

  ctx.font = concert

    ? "900 115px sans-serif"

    : "bold 90px sans-serif";

  ctx.fillText(

    e.title || "SeatVerse",

    800,

    concert ? 370 : 320,

    1400

  );

  if (concert) {

    ctx.font = "600 46px sans-serif";

    ctx.fillText(

      String(
        e.city || ""
      ).toUpperCase(),

      800,

      500

    );

  }

  const texture =
    new T.CanvasTexture(canvas);

  texture.colorSpace =
    T.SRGBColorSpace;

  const screen = new T.Mesh(

    new T.PlaneGeometry(

      width,

      width * 0.46

    ),

    new T.MeshBasicMaterial({

      map: texture

    })

  );

  screen.position.set(

    0,

    1 + width * 0.23,

    -6.7

  );

  scene.add(screen);
  if(e.model === 1) {
    // A blurred image of the screen fades across the polished stage.
    const mirror = document.createElement("canvas");
    mirror.width=512; mirror.height=192;
    const g=mirror.getContext("2d");
    g.save();g.translate(0,192);g.scale(1,-1);g.filter="blur(8px)";
    g.drawImage(canvas,0,0,512,192);g.restore();
    const fade=g.createLinearGradient(0,0,0,192);
    fade.addColorStop(0,"#0009");fade.addColorStop(1,"#0000");
    g.globalCompositeOperation="destination-in";g.fillStyle=fade;g.fillRect(0,0,512,192);
    const image=new T.CanvasTexture(mirror);
    image.colorSpace=T.SRGBColorSpace;
    const reflection=new T.Mesh(new T.PlaneGeometry(width,3.6),
      new T.MeshBasicMaterial({map:image,transparent:true,opacity:.52,depthWrite:false}));
    reflection.rotation.x=-Math.PI/2;
    reflection.position.set(0,.958,-4.88);
    scene.add(reflection);
    film(screen,mirror,image,e,screenGlow,animate);
  }
}


/* ==========================================================
   CINEMA RECLINERS
   ========================================================== */

function recliners() {

  const parts = [

    [-0.34, 0.59, 0, 0.1, 0.23, 0.67],

    [0.34, 0.59, 0, 0.1, 0.23, 0.67],

    [0, 1.04, 0.29, 0.62, 0.23, 0.2],
    [0, 1.045, 0.19, 0.47, 0.17, 0.085],
    [0, 0.66, 0.18, 0.56, 0.19, 0.12],
    [0, 0.30, -0.44, 0.57, 0.17, 0.10],

    [0, 0.29, -0.37, 0.62, 0.26, 0.18],

    [0, 0.2, 0, 0.58, 0.3, 0.48]

  ];

  for (const [

    x,

    y,

    z,

    width,

    height,

    depth

  ] of parts) {

    const mesh = new T.InstancedMesh(

      cushion(

        width,

        height,

        depth,

        0.035

      ),

      new T.MeshStandardMaterial({

        color: y > 1 ? "#773047" : "#431a2a",

        roughness: 0.85

      }),

      ids.length

    );

    ids.forEach((id, index) => {

      const point = pos(
        e.seats[id]
      );

      const matrix = new T.Matrix4()
        .makeTranslation(

          point.x + x,

          point.y + y,

          point.z + z

        );

      mesh.setMatrixAt(
        index,
        matrix
      );

    });

    scene.add(mesh);

  }

  const holders = new T.InstancedMesh(

    new T.CylinderGeometry(

      0.055,

      0.05,

      0.025,

      12

    ),

    new T.MeshStandardMaterial({

      color: "#141414",

      metalness: 0.7,

      roughness: 0.4

    }),

    ids.length

  );

  ids.forEach((id, index) => {

    const point = pos(e.seats[id]);

    const matrix = new T.Matrix4()
      .makeTranslation(

        point.x + 0.34,

        point.y + 0.715,

        point.z - 0.17

      );

    holders.setMatrixAt(
      index,
      matrix
    );

  });

  scene.add(holders);
}


/* ==========================================================
   CINEMA INTERIOR
   ========================================================== */

function createRoom() {

  const bounds = new T.Box3();

  ids.forEach(id => {

    bounds.expandByPoint(
      pos(e.seats[id])
    );

  });

  const halfWidth = Math.max(

    14,

    Math.abs(bounds.min.x) + 3,

    Math.abs(bounds.max.x) + 3

  );

  const height =
    bounds.max.y + 9;

  const back =
    bounds.max.z + 4;

  const frontZ = -8.5;

  const depth =
    back - frontZ;

  room = new T.Group();

  room.userData.interior = true;

  const shell = new T.Mesh(

    new T.BoxGeometry(

      halfWidth * 2,

      height + 0.3,

      depth

    ),

    new T.MeshStandardMaterial({

      color: "#1b162b",

      side: T.BackSide,

      roughness: 0.9

    })

  );

  shell.position.set(

    0,

    (height - 0.3) / 2,

    (frontZ + back) / 2

  );

  room.add(shell);
  // Alternating acoustic wall panels and recessed amber uplights.
  for (const side of [-1,1]) {
    for(let z=frontZ+1;z<back-.6;z+=1.35){
      box(side*(halfWidth-.035),height*.45,z,.06,height*.82,1.31,"#302339",false,room);
      box(side*(halfWidth-.081),.55,z,.045,.035,1.28,"#faad6c",true,room);
    }
  }

  for (let z = -5; z < back; z += 4) {

    for (const x of [

      -halfWidth * 0.6,

      0,

      halfWidth * 0.6

    ]) {

      box(

        x,

        height - 0.12,

        z,

        2.2,

        0.06,

        0.35,

        "#ffe0ad",

        true,

        room

      );

    }

    for (const side of [-1, 1]) {

      box(

        side * (halfWidth - 0.1),

        3.5,

        z,

        0.08,

        3.5,

        0.12,

        "#ff9c73",

        true,

        room

      );

    }

  }

  // Exit indicators.

  for (const x of [

    -halfWidth + 3,

    halfWidth - 3

  ]) {

    box(

      x,

      3.4,

      back - 0.1,

      1.4,

      0.4,

      0.05,

      "#4dff88",

      true,

      room

    );

  }

  room.visible = false;

  scene.add(room);
}


/* ==========================================================
   CINEMA AND COMEDY SEATING MATRIX
   ========================================================== */

function upholstery() {
  const fabric=document.createElement("canvas");
  fabric.width=fabric.height=128;
  const ctx=fabric.getContext("2d");
  ctx.fillStyle="#f3f3f3";ctx.fillRect(0,0,128,128);
  for(let y=0;y<128;y+=2) for(let x=0;x<128;x+=2){
    ctx.fillStyle=(x+y)%4 ? "#cbcbcb" : "#fff";
    ctx.fillRect(x,y,1,2);
  }
  for(const x of [8,119]){
    ctx.fillStyle="#969696";ctx.fillRect(x,0,1,128);
    ctx.fillStyle="#fff";
    for(let y=0;y<128;y+=5)ctx.fillRect(x+1,y,1,3);
  }
  const texture=new T.CanvasTexture(fabric);
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}
function createSeating() {
  const cloth=upholstery();

  const rug=document.createElement('canvas');
  rug.width=rug.height=128;
  const brush=rug.getContext('2d');
  brush.fillStyle='#281f30';brush.fillRect(0,0,128,128);
  for(let y=0;y<128;y+=4)for(let x=0;x<128;x+=4){
    brush.fillStyle=(x+y)%8?'#382635':'#241c2c';
    brush.fillRect(x,y,2,3);
  }
  const weave=new T.CanvasTexture(rug);
  weave.colorSpace=T.SRGBColorSpace;
  weave.wrapS=weave.wrapT=T.RepeatWrapping;
  weave.repeat.set(12,1);
  ids = Object.keys(e.seats)
    .sort(

      (a, b) =>

        e.seats[a].r - e.seats[b].r ||

        e.seats[a].c - e.seats[b].c

    );

  for (

    let row = 0;

    row < e.rows;

    row++

  ) {

    if (e.model === 2) {

      const radius =
        9 + row * 1.12;

      const arc =
        6.55 / radius;

      for (let j = 0; j < 32; j++) {

        const angle =

          arc * ((j + 0.5) / 16 - 1);

        const step = box(

          Math.sin(angle) * radius,

          row * 0.35 - 0.19,

          Math.cos(angle) * radius - 6,

          0.46,

          0.37,

          1.15,

          "#332339"

        );

        step.rotation.y = angle;

      }

    } else {

      const y = row * (survey.rise??.29);

      const z = row * (survey.rowDepth??1.15)+(survey.firstRow??6);

      const riser=box(

        0,

        y - 0.17,

        z,

        28,

        0.32,

        (survey.rowDepth??1.15)-.01,

        "#ffffff"

      );
      riser.material.map=weave;
      for(let block=1;block<e.blocks.length;block++){
        const first=Object.values(e.seats).find(s=>s.r===row && s.block===block);
        if(first)box(pos(first).x-.96,y+.004,z-.51,.79,.021,.06,"#ffbf78",true);
      }

      box(

        0,

        y - 0.03,

        z - 0.55,

        28,

        0.035,

        0.03,

        "#665175",

        true

      );

    }

  }

  chairs = new T.InstancedMesh(

    cushion(
      0.71,
      0.21,
      0.66
    ),

    new T.MeshStandardMaterial({

      map:cloth, roughness: 0.82

    }),

    ids.length

  );

  backs = new T.InstancedMesh(

    cushion(
      0.7,
      0.7,
      0.15
    ),

    new T.MeshStandardMaterial({

      map:cloth, roughness: 0.8

    }),

    ids.length

  );

  // One instanced soft contact shadow per seat, with no shadow-map pass.
  const tile=document.createElement("canvas");
  tile.width=tile.height=64;
  const g=tile.getContext("2d"),shade=g.createRadialGradient(32,32,4,32,32,32);
  shade.addColorStop(0,"#000d");shade.addColorStop(.65,"#0008");shade.addColorStop(1,"#0000");
  g.fillStyle=shade;g.fillRect(0,0,64,64);
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1.06,1.06),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(tile),transparent:true,depthWrite:false}),ids.length);
  scene.add(shadows);
  ids.forEach((id, index) => {

    const point = pos(e.seats[id]);

    shadows.setMatrixAt(index,new T.Matrix4().makeRotationX(-Math.PI/2)
      .setPosition(point.x,point.y+.004,point.z));
    const angle =

      e.model === 2

        ? Math.atan2(
            point.x,
            point.z + 6
          )

        : 0;

    const matrix = new T.Matrix4()
      .makeRotationY(angle);

    chairs.setMatrixAt(

      index,

      matrix.setPosition(

        point.x,

        point.y + 0.42,

        point.z

      )

    );

    backs.setMatrixAt(

      index,

      matrix.setPosition(

        point.x + Math.sin(angle) * 0.29,

        point.y + 0.72,

        point.z + Math.cos(angle) * 0.29

      )

    );

  });

  scene.add(chairs);

  scene.add(backs);

  if (e.model === 1) {

    recliners();
    const points=ids.filter(id=>!e.seats[id].access).map(id=>pos(e.seats[id]));
    audienceBoxes=points.filter((_,i)=>i%7===2||i%11===4).map(p=>
      new T.Box3().setFromCenterAndSize(p.clone().add(v(0,1.18,-.075)),v(.218,.27,.23)));
    lounge(scene,points,animate);

  }

  createRoom();
}


/* ==========================================================
   CONCERT ZONE LABELS
   ========================================================== */

function createZoneLabel(name, block) {

  const canvas =
    document.createElement("canvas");

  canvas.width = 768;

  canvas.height = 160;

  const ctx =
    canvas.getContext("2d");

  ctx.fillStyle = "#15152bea";

  ctx.fillRect(
    0,
    0,
    768,
    160
  );

  ctx.textAlign = "center";

  ctx.fillStyle = "#ffffff";

  ctx.font = "bold 48px sans-serif";

  ctx.fillText(

    name.toUpperCase(),

    384,

    65,

    730

  );

  ctx.font = "bold 40px sans-serif";

  ctx.fillStyle = "#9ffff0";

  ctx.fillText(

    "₹" +
    Number(block.price).toLocaleString(
      "en-IN"
    ),

    384,

    123

  );

  const texture =
    new T.CanvasTexture(canvas);

  texture.colorSpace =
    T.SRGBColorSpace;

  const label = new T.Mesh(

    new T.PlaneGeometry(

      Math.min(12, block.w),

      2.5

    ),

    new T.MeshBasicMaterial({

      map: texture,

      transparent: true,

      side: T.DoubleSide

    })

  );

  label.position.set(

    block.x,

    2.35,

    block.z

  );

  label.rotation.x =
    -Math.PI / 2;

  labels.push(label);

  scene.add(label);
}


/* ==========================================================
   CONCERT AUDIENCE
   INSTANCED 3D PEOPLE
   ========================================================== */

function createConcertCrowd(block) {

  const mobile =
    host.clientWidth < 740;

  const spacing =
    mobile ? 1.4 : 1.05;

  const people = [];

  // Create distributed crowd positions.

  for (

    let x = -block.w / 2 + 1;

    x < block.w / 2 - 0.6;

    x += spacing

  ) {

    for (

      let z = -block.d / 2 + 1;

      z < block.d / 2 - 0.6;

      z += spacing * 1.05

    ) {

      // Keep camera position clear.

      if (Math.hypot(x, z) < 1.8) {

        continue;

      }

      const index = people.length;

      people.push({

        x:
          block.x +
          x +
          Math.sin(index * 3.7) * 0.16,

        z:
          block.z +
          z +
          Math.cos(index * 2.3) * 0.16,

        height:
          0.92 +
          (index % 7) * 0.022

      });

    }
  }

  if (!people.length) return;

  const count = people.length;

  const group = new T.Group();

  // Torso.

  const bodies = new T.InstancedMesh(

    new T.CapsuleGeometry(

      0.18,

      0.43,

      3,

      6

    ),

    new T.MeshStandardMaterial({

      roughness: 0.9

    }),

    count

  );

  // Heads.

  const heads = new T.InstancedMesh(

    new T.SphereGeometry(

      0.135,

      8,

      6

    ),

    new T.MeshStandardMaterial({

      roughness: 0.9

    }),

    count

  );

  // Legs.

  const legs = new T.InstancedMesh(

    new T.CylinderGeometry(

      0.075,

      0.065,

      0.78,

      5

    ),

    new T.MeshStandardMaterial({

      color: "#252637",

      roughness: 0.95

    }),

    count * 2

  );

  // Arms.

  const arms = new T.InstancedMesh(

    new T.CapsuleGeometry(

      0.055,

      0.42,

      2,

      5

    ),

    new T.MeshStandardMaterial({

      roughness: 0.9

    }),

    count * 2

  );

  const shirts = [

    "#8a355e",

    "#443b91",

    "#23608a",

    "#437469",

    "#ac7541",

    "#763b96",

    "#424556",

    "#86384c",

    "#c7c9db"

  ];

  const skin = [

    "#e2b28e",

    "#b97853",

    "#8b573e",

    "#70442f",

    "#c58d66"

  ];

  const dummy = new T.Object3D();

  people.forEach((person, index) => {

    const x = person.x;

    const z = person.z;

    const scale = person.height;

    const angle = Math.atan2(
      x,
      z + 6
    );

    const skinColor = new T.Color(

      skin[index % skin.length]

    );

    dummy.scale.setScalar(scale);

    dummy.rotation.set(
      0,
      angle,
      0
    );

    // Body.

    dummy.position.set(

      x,

      1.08 * scale + 0.12,

      z

    );

    dummy.updateMatrix();

    bodies.setMatrixAt(
      index,
      dummy.matrix
    );

    bodies.setColorAt(

      index,

      new T.Color(
        shirts[index % shirts.length]
      )

    );

    // Head.

    dummy.position.set(

      x,

      1.60 * scale + 0.12,

      z

    );

    dummy.updateMatrix();

    heads.setMatrixAt(
      index,
      dummy.matrix
    );

    heads.setColorAt(
      index,
      skinColor
    );

    // Legs and arms.

    for (let side = 0; side < 2; side++) {

      const sign =
        side === 0 ? -1 : 1;

      const legOffset =
        sign * 0.09;

      dummy.rotation.set(
        0,
        angle,
        0
      );

      dummy.position.set(

        x + Math.cos(angle) * legOffset,

        0.39 * scale + 0.12,

        z - Math.sin(angle) * legOffset

      );

      dummy.updateMatrix();

      legs.setMatrixAt(

        index * 2 + side,

        dummy.matrix

      );

      // A portion of the crowd
      // raises their arms.

      const raised =
        index % 5 === 0;

      const armOffset =
        sign * 0.23;

      dummy.position.set(

        x + Math.cos(angle) * armOffset,

        (
          raised ? 1.56 : 1.09
        ) * scale + 0.12,

        z - Math.sin(angle) * armOffset

      );

      dummy.rotation.set(

        0,

        angle,

        raised
          ? -sign * 0.45
          : sign * 0.12

      );

      dummy.updateMatrix();

      arms.setMatrixAt(

        index * 2 + side,

        dummy.matrix

      );

      arms.setColorAt(

        index * 2 + side,

        skinColor

      );

    }

  });

  group.add(
    bodies,
    heads,
    legs,
    arms
  );

  group.userData.phase =
    crowdGroups.length * 1.8;

  crowdGroups.push(group);

  scene.add(group);
}


/* ==========================================================
   CONCERT BARRICADES
   ========================================================== */

function createBarricades(block) {

  const left =
    block.x - block.w / 2;

  const right =
    block.x + block.w / 2;

  const frontZ =
    block.z - block.d / 2;

  const backZ =
    block.z + block.d / 2;

  const metal = "#788096";

  for (const x of [left, right]) {

    // Side rails.

    for (const y of [0.45, 0.95]) {

      box(

        x,

        y,

        block.z,

        0.06,

        0.06,

        block.d,

        metal

      );

    }

    // Vertical supports.

    for (

      let z = frontZ;

      z <= backZ;

      z += 2

    ) {

      box(

        x,

        0.52,

        z,

        0.07,

        1.04,

        0.07,

        metal

      );

    }

  }

  // Front rails.

  for (const y of [0.45, 0.95]) {

    box(

      block.x,

      y,

      frontZ,

      block.w,

      0.06,

      0.06,

      metal

    );

  }

  for (

    let x = left;

    x <= right;

    x += 2

  ) {

    box(

      x,

      0.52,

      frontZ,

      0.07,

      1.04,

      0.07,

      metal

    );

  }

  // Illuminated boundary.

  box(

    block.x,

    0.15,

    frontZ,

    block.w,

    0.035,

    0.08,

    block.color || "#8e68ff",

    true

  );

  // Rear entrance.

  const entrance = Math.min(

    3,

    block.w * 0.3

  );

  const segment =

    (block.w - entrance) / 2;

  for (const side of [-1, 1]) {

    box(

      block.x +

        side *
        (entrance + segment) / 2,

      0.95,

      backZ,

      segment,

      0.06,

      0.06,

      metal

    );

  }
}


/* ==========================================================
   CONCERT STAGE AND LIGHTING
   ========================================================== */

function createConcert() {

  // Upper stage lighting truss.

  box(

    0,

    16,

    -5,

    36,

    0.32,

    0.32,

    "#46465b"

  );

  for (const side of [-1, 1]) {

    // Vertical truss.

    box(

      side * 17,

      8,

      -5,

      0.32,

      16,

      0.32,

      "#46465b"

    );

    // Stage speaker arrays.

    for (let i = 0; i < 7; i++) {

      const speaker = box(

        side * 18,

        3 + i * 1.1,

        -4,

        1.6,

        1,

        1.2,

        "#15151e"

      );

      speaker.rotation.x =
        -0.035 * (7 - i);

      box(

        side * 18,

        3 + i * 1.1,

        -3.38,

        1.4,

        0.82,

        0.04,

        "#313141"

      );

    }

    // Stage lights.

    const light = new T.PointLight(

      "#c856ff",

      230,

      40

    );

    light.position.set(

      side * 12,

      9,

      2

    );

    scene.add(light);

    stageLights.push(light);

  }

  // Moving light beams.

  for (let x = -16; x <= 16; x += 4) {

    const beam = new T.Mesh(

      new T.ConeGeometry(

        4,

        26,

        24,

        1,

        true

      ),

      new T.MeshBasicMaterial({

        color:

          x % 8 === 0

            ? "#b490ff"

            : "#ff69b4",

        transparent: true,

        opacity: 0.12,

        side: T.DoubleSide,

        depthWrite: false,

        blending: T.AdditiveBlending

      })

    );

    beam.position.set(

      x * 1.25,

      13,

      -5

    );

    beam.rotation.z = Math.PI;

    scene.add(beam);

    stageLights.push(beam);

    box(

      x,

      1.25,

      -5,

      0.85,

      0.3,

      0.85,

      "#ffffff",

      true

    );

  }

  // Stage front LED strip.

  box(

    0,

    1.05,

    -2.92,

    32,

    0.12,

    0.12,

    "#ff438e",

    true

  );

  // Concert arena side lights.

  for (const side of [-1, 1]) {

    for (let z = 0; z <= 56; z += 8) {

      box(

        side * 27,

        3,

        z,

        0.12,

        6,

        0.12,

        "#38374a"

      );

      box(

        side * 27,

        6,

        z,

        0.45,

        0.25,

        0.45,

        "#b998ff",

        true

      );

    }

  }

  // Standing zones.

  for (

    const [name, block] of

    Object.entries(e.seats)

  ) {

    const zone = box(

      block.x,

      0.03,

      block.z,

      block.w,

      0.12,

      block.d,

      block.color || "#6949aa"

    );

    zone.name = name;

    zone.material.roughness = 0.95;

    zone.material.metalness = 0.03;

    zones.push(zone);

    createConcertCrowd(block);

    createBarricades(block);

    createZoneLabel(
      name,
      block
    );

  }
}


/* ==========================================================
   RELEASE SCENE MEMORY
   ========================================================== */

function disposeScene() {

  cancelAnimationFrame(frame);

  if (!scene) return;

  const geometries = new Set();

  const materials = new Set();

  const textures = new Set();

  scene.traverse(object => {

    if (object.geometry) {

      geometries.add(
        object.geometry
      );

    }

    const list = Array.isArray(
      object.material
    )

      ? object.material

      : [object.material];

    for (const material of list) {

      if (!material) continue;

      materials.add(material);

      if (material.map) {

        textures.add(
          material.map
        );

      }

    }

    if (object.isInstancedMesh) {

      object.dispose();

    }

  });

  geometries.forEach(
    geometry => geometry.dispose()
  );

  materials.forEach(
    material => material.dispose()
  );

  textures.forEach(
    texture => texture.dispose()
  );

  scene.clear();

  tags.replaceChildren();
}


/* ==========================================================
   BUILD COMPLETE VENUE
   ========================================================== */

export function build(event) {

  if (!event || !event.seats) {

    throw new Error(
      "Invalid venue data"
    );

  }

  clearLounge();
  disposeScene();

  e = event;
  survey=event.model===1?(event.survey||{}):{};

  viewCache.clear();audienceBoxes=[];
  for(const [id,seat] of Object.entries(e.seats)){
    seatPoints.delete(seat);
    if(survey.positions?.[id])seatPoints.set(seat,survey.positions[id]);
  }
  blockers=(survey.obstacles||[]).map(([x,y,z,w,h,d])=>new T.Box3().setFromCenterAndSize(v(x,y,z),v(w,h,d)));
  current = null;

  room = null;

  chairs = null;

  backs = null;

  ids = [];

  zones = [];

  labels = [];

  stageLights = [];

  crowdGroups = [];

  selected = [];

  busySeats = new Set();

  soundGroup = null;

  band = 0;

  mode = "map";

  yaw = 0;

  pitch = 0;

  scene = new T.Scene();

  scene.background = new T.Color(

    e.model === 0

      ? "#090713"

      : "#0b0917"

  );

  const ambient = new T.HemisphereLight(

    "#ffeeff",

    "#583c77",

    e.model === 0 ? 1.25 : 1.8

  );

  scene.add(ambient);
  houseLight = ambient;
  screenGlow = new T.PointLight(0xbabaff,22,32,1.65);
  screenGlow.position.set(0,4,-4);
  if(e.model) scene.add(screenGlow);

  const light = new T.DirectionalLight(

    "#ffdfed",

    e.model === 0 ? 1.65 : 2.2

  );

  light.position.set(
    10,
    30,
    -10
  );

  scene.add(light);

  const width = screenInfo().width;

  const scale =
    e.model ? 0.34 : 1;

  // Venue floor.

  box(

    0,

    -0.5,

    15 * scale,

    e.model ? 30 : 120,

    0.8,

    90 * scale,

    "#18142d"

  );

  // Main stage.

  box(

    0,

    0.45,

    -6,

    width,

    1,

    6,

    "#443570"

  );

  // Stage strip.

  box(

    0,

    1,

    -3,

    width,

    0.1,

    0.1,

    "#c9aaff",

    true

  );

  createScreen(width);

  // Stand-up comedy microphone.

  if (e.model === 2) {

    box(
      0, 1.8, -4,
      0.06, 1.6, 0.06,
      "#eeeeee"
    );

    box(
      0, 2.6, -4,
      0.24, 0.15, 0.16,
      "#ffca73",
      true
    );

    box(
      1.8, 1.4, -4.5,
      0.1, 0.9, 0.1,
      "#925638"
    );

    box(
      1.8, 1.9, -4.5,
      0.7, 0.12, 0.7,
      "#b77a4b"
    );

  }

  if (e.model === 0) {

    createConcert();

  } else {

    createSeating();
    for(const [x,y,z,w,h,d] of survey.obstacles||[])box(x,y,z,w,h,d,'#393540');

    // Theatre curtains.

    for (const side of [-1, 1]) {

      for (let i = 0; i < 9; i++) {

        box(

          side * (

            width / 2 +

            0.35 +

            i * 0.21

          ),

          3.7,

          -6.45,

          0.18,

          7,

          0.42,

          i % 2

            ? "#82224c"

            : "#511235"

        );

      }

    }

  }

  resize();

  cam.position.set(
    0,
    64,
    96
  );

  overview();

  color(
    new Set(),
    []
  );
}


/* ==========================================================
   BEST VIEW RECOMMENDATION
   ========================================================== */

function score(id) {

  const seat = e.seats[id];

  if (!seat) return Infinity;

  const point = e.model

    ? pos(seat)

    : v(seat.x, 0, seat.z);

  const screen = screenInfo();

  const angle = T.MathUtils.radToDeg(

    2 * Math.atan(

      screen.width / 2 /

      Math.max(

        point.z - screen.z,

        0.1

      )

    )

  );

  return (

    Math.abs(angle - 42) +

    2 * Math.abs(point.x) +

    (seat.limited ? 100 : 0)

  );
}


/* ==========================================================
   SURROUND SPEAKER VISUALIZATION
   ========================================================== */

function toggleSpeakers() {

  if (!scene || !e || e.model !== 1) {

    return "Cinema only";

  }

  if (!soundGroup) {

    soundGroup = new T.Group();

    for (const side of [-1, 1]) {

      for (const z of [1, 6, 11, 16]) {

        for (const height of [4, 7]) {

          box(

            side * (
              height === 7 ? 4 : 11
            ),

            height,

            z,

            0.46,

            0.74,

            0.46,

            height === 7

              ? "#60ffdf"

              : "#ffbe65",

            true,

            soundGroup

          );

        }

      }

    }

    scene.add(soundGroup);

  } else {

    soundGroup.visible =
      !soundGroup.visible;

  }

  animate();

  return soundGroup.visible

    ? "Surround + overhead speakers"

    : "Speakers off";
}


/* ==========================================================
   INTERACTIVE VIEWER
   ========================================================== */

tools = viewer({

  host,

  cam,

  canvas: renderer.domElement,

  active: () =>

    Boolean(e) &&

    document.body.classList.contains(
      "viewing"
    ),

  id: () => e?.id,

  current: () => current,

  draw: animate,

  stop: () => {

    window.stopTour?.();

  },

  reset: () => {

    if (window.overview) {

      window.overview();

    } else {

      overview();

    }

  },

  best: () => {

    if (!e) return null;

    return Object.keys(e.seats)

      .filter(

        id => !busySeats.has(id)

      )

      .sort(

        (a, b) => score(a) - score(b)

      )[0];

  },

  label: id => {

    return seatDescription(id);

  },

  hit(x, y) {

    if (!scene || !e) return null;

    ray.setFromCamera(
      { x, y },
      cam
    );

    if (e.model === 0) {

      if (current) return null;

      const hit =
        ray.intersectObjects(

          zones,

          false

        )[0];

      return hit?.object?.name || null;

    }

    if (!chairs || !backs) {

      return null;

    }

    const hits = ray.intersectObjects(

      [chairs, backs],

      false

    );

    for (const hit of hits) {

      const id = ids[hit.instanceId];

      if (id) return id;

    }

    return null;

  },

  select(id) {

    if (!e?.seats?.[id]) return;

    if (busySeats.has(id)) {

      window.notify?.(
        seatDescription(id)
      );

      return;

    }

    if (e.model === 0) {

      window.selectZone?.(id);

      return;

    }

    if (window.pick) {

      window.pick(id);

    } else {

      preview(id);

    }

  },

  immediate: true,

  preview(id) {

    if (!e?.seats?.[id]) return;

    if (busySeats.has(id)) {

      window.notify?.(
        seatDescription(id)
      );

      return;

    }

    if (e.model === 0) {

      if (window.showView) {

        window.showView(id);

      } else {

        preview(id);

      }

    } else {

      if (window.inspectSeat) {

        window.inspectSeat(id);

      } else {

        preview(id);

      }

    }

  },

  pan(dx, dy) {

    if (!scene || !e) return;

    if (
      current ||
      mode === "rear"
    ) {

      const speed =

        Math.PI /

        Math.max(
          320,
          host.clientWidth
        );

      yaw -= dx * speed;

      pitch = clamp(

        pitch + dy * speed,

        -1.565,

        1.565

      );

      applyView();

      return;

    }

    const scale =

      goal.distanceTo(target) /

      Math.max(host.clientHeight, 1) /

      cam.zoom;

    const next = target.clone().add(

      v(

        -dx * scale,

        0,

        -dy * scale

      )

    );

    const limit =
      e.model ? 16 : 40;

    next.x = clamp(
      next.x,
      -limit,
      limit
    );

    next.z = clamp(
      next.z,
      -5,
      e.model ? 22 : 65
    );

    goal.add(
      next.clone().sub(target)
    );

    target = next;

    animate();

  },

  sound: toggleSpeakers

});

tools.refresh();


/* ==========================================================
   KEYBOARD CAMERA CONTROL
   ========================================================== */

window.addEventListener(
  "keydown",
  event => {

    if (
      !e ||
      (!current && mode !== "rear")
    ) {

      return;

    }

    if (

      !document.body.classList.contains(
        "viewing"
      )

    ) {

      return;

    }

    if (

      event.target.closest?.(

        "input,textarea,select,button,[contenteditable]"

      )

    ) {

      return;

    }

    const step = 0.08;

    switch (event.key) {

      case "ArrowLeft":

        yaw -= step;

        break;

      case "ArrowRight":

        yaw += step;

        break;

      case "ArrowUp":

        pitch = clamp(
          pitch + step,
          -1.565,
          1.565
        );

        break;

      case "ArrowDown":

        pitch = clamp(
          pitch - step,
          -1.565,
          1.565
        );

        break;

      default:

        return;

    }

    event.preventDefault();

    applyView();

  }
);


/* ==========================================================
   CONCERT LIGHTING AND CROWD ANIMATION
   ========================================================== */

setInterval(() => {

  if (

    !scene ||

    !e ||

    e.model !== 0 ||

    document.hidden ||

    reducedMotion.matches ||

    !host.offsetWidth

  ) {

    return;

  }

  const time =
    performance.now() / 1000;

  stageLights.forEach(
    (object, index) => {

      if (object.isPointLight) {

        object.position.x =

          14 * Math.sin(

            time + index

          );

        object.color.setHSL(

          (
            time * 0.12 +
            index * 0.15
          ) % 1,

          0.9,

          0.6

        );

      } else {

        object.rotation.z =

          Math.PI +

          Math.sin(

            time * 0.8 +

            index

          ) * 0.3;

      }

    }
  );

  // Subtle audience movement.

  crowdGroups.forEach(
    (group, index) => {

      group.position.y =

        0.025 *

        (
          1 +

          Math.sin(

            time * 3.2 +

            index * 1.8

          )
        );

    }
  );

  animate();

}, 80);


/* ==========================================================
   SEAT LABEL HELPER
   ========================================================== */

function createTag(
  text,
  x,
  y,
  css = ""
) {

  const width = host.clientWidth;

  const height = host.clientHeight;

  if (

    x < 5 ||

    x > width - 5 ||

    y < 5 ||

    y > height - 5

  ) {

    return;

  }

  const element =
    document.createElement("span");

  element.textContent = text;

  element.style.cssText =

    "position:absolute;" +

    "transform:translate(-50%,-50%);" +

    "pointer-events:none;" +

    "white-space:pre;" +

    "text-align:center;" +

    "left:" + x + "px;" +

    "top:" + y + "px;" +

    css;

  tags.append(element);
}


/* ==========================================================
   SEAT NUMBERS AND PRICE LABELS
   ========================================================== */

function drawTags() {

  tags.replaceChildren();

  if (!e || !e.model) return;

  if (

    !document.body.classList.contains(
      "viewing"
    )

  ) {

    return;

  }

  if (
    mode === "map" &&
    e.model === 1
  ) {

    cinemaRows();

    return;

  }

  if (

    mode !== "row" &&

    !(

      (
        mode === "map" ||
        mode === "front"
      ) &&

      cam.zoom >= 0.7

    )

  ) {

    return;

  }

  const width =
    host.clientWidth;

  const height =
    host.clientHeight;

  const occupied = [];

  for (const id of ids) {

    const seat = e.seats[id];

    if (

      mode === "row" &&

      seat.r !== band

    ) {

      continue;

    }

    const point = pos(seat)

      .add(v(0, 1.13, 0))

      .project(cam);

    if (Math.abs(point.z) > 1) {

      continue;

    }

    const x =
      (1 + point.x) * width / 2;

    const y =
      (1 - point.y) * height / 2;

    if (

      x < 24 ||

      x > width - 24 ||

      y < 17 ||

      y > height - 17

    ) {

      continue;

    }

    if (

      occupied.some(

        ([a, b]) =>

          Math.abs(x - a) < 48 &&

          Math.abs(y - b) < 33

      )

    ) {

      continue;

    }

    occupied.push([x, y]);

    const status = statusOf(id);

    const text =

      id +

      "\n" +

      (

        busySeats.has(id)

          ? statusText(id)

          : "₹" + seat.price

      );

    const color =

      COLORS[status] ||

      "#ffffff";

    createTag(

      text,

      x,

      y,

      "font:600 10px/13px system-ui;" +

      "background:#10111aeb;" +

      "padding:3px 5px;" +

      "border-radius:6px;" +

      "color:" + color + ";"

    );

  }
}


/* ==========================================================
   CINEMA ROW LABELS
   SCREEN → A → B → C → J
   ========================================================== */

function cinemaRows() {

  const width =
    host.clientWidth;

  const height =
    host.clientHeight;

  const rows = new Map();

  for (const id of ids) {

    const seat = e.seats[id];

    const point = pos(seat)

      .add(v(0, 0.62, 0))

      .project(cam);

    if (Math.abs(point.z) > 1) {

      continue;

    }

    if (!rows.has(seat.r)) {

      rows.set(seat.r, []);

    }

    rows.get(seat.r).push({

      id,

      seat,

      x:
        (1 + point.x) * width / 2,

      y:
        (1 - point.y) * height / 2

    });

  }

  for (const [rowIndex, row] of rows) {

    row.sort(

      (a, b) =>

        a.seat.c - b.seat.c

    );

    const first = row[0];

    const last = row.at(-1);

    const name =

      first.seat.row ||

      String.fromCharCode(
        65 + rowIndex
      );

    const rowStyle =

      "font:bold 12px system-ui;" +

      "color:white;" +

      "background:#10111a;" +

      "padding:2px 4px;";

    createTag(

      name,

      first.x - 22,

      first.y,

      rowStyle

    );

    createTag(

      name,

      last.x + 22,

      last.y,

      rowStyle

    );

    // Screen position above row A.

    if (rowIndex === 0) {

      const screenWidth = Math.min(

        width * 0.7,

        Math.abs(
          last.x - first.x
        ) + 20

      );

      createTag(

        "SCREEN",

        (first.x + last.x) / 2,

        first.y - 30,

        "width:" + screenWidth + "px;" +

        "border-top:2px solid #83d9ff;" +

        "border-radius:50%;" +

        "letter-spacing:3px;" +

        "color:#98dafc;" +

        "font:600 11px system-ui;" +

        "padding-top:4px;"

      );

    }

    const gap =

      row.length > 1

        ? Math.abs(

            row[1].x - first.x

          )

        : 30;

    for (const {

      id,

      seat,

      x,

      y

    } of row) {

      if (gap < 13) {

        continue;

      }

      const status = statusOf(id);

      const text =

        gap >= 48

          ? id +

            "\n" +

            (

              busySeats.has(id)

                ? statusText(id)

                : "₹" + seat.price

            )

          : String(seat.c + 1);

      createTag(

        text,

        x,

        y,

        "font:600 10px/12px system-ui;" +

        "padding:1px 2px;" +

        "background:#10111ac9;" +

        "border-radius:4px;" +

        "color:" +

          (COLORS[status] || "#ffffff") +

        ";"

      );

    }

  }
}


/* ==========================================================
   SIDE-BY-SIDE SEAT COMPARISON
   ========================================================== */

export function sightline(id) {
  if(!e?.seats[id] || !e.model)return null;
  if(viewCache.has(id))return viewCache.get(id);
  const eye=eyePos(id),screen=screenInfo();
  let hits=0;
  const boxes=document.getElementById('crowd').checked?blockers.concat(audienceBoxes.filter(b=>b.distanceToPoint(eye)>.65)):blockers;
  if(boxes.length){
    const ray=new T.Ray(),hit=new T.Vector3();
    for(let j=0;j<5;j++)for(let k=0;k<9;k++){
      const end=v((k-4)*screen.width/9,1+(j+.5)*screen.height/5,screen.z);
      ray.set(eye,end.clone().sub(eye).normalize());
      if(boxes.some(b=>ray.intersectBox(b,hit)&&eye.distanceToSquared(hit)<eye.distanceToSquared(end)))hits++;
    }
  }
  const depth=Math.max(.1,eye.z-screen.z);
  const distance=eye.distanceTo(v(0,1+screen.height/2,screen.z));
  const angle=Math.atan2(Math.abs(eye.x),depth)*180/Math.PI;
  const span=2*Math.atan(screen.width/(2*distance))*180/Math.PI;
  const score=clamp(Math.round(100-hits*100/45-angle*1.15-Math.abs(span-48)*.86-(e.seats[id].limited?35:0)),0,100);
  const result={angle:Math.round(angle),distance:distance.toFixed(1),score,blocked:hits>0,blockedRays:hits};
  viewCache.set(id,result);return result;
}

export function snapshot(id) {

  if (
    !scene ||
    !e?.seats?.[id]
  ) {

    throw new Error(
      "Invalid preview position."
    );

  }

  const eye = eyePos(id);

  const screen = screenInfo();

  const centre = v(

    0,

    1 + screen.height / 2,

    screen.z

  );

  const camera = new T.PerspectiveCamera(

    74,

    16 / 9,

    0.04,

    400

  );

  camera.position.copy(eye);

  camera.lookAt(centre);

  const previousRoom =
    room?.visible;

  const previousLabels =
    labels.map(label => label.visible);

  const renderTarget =
    new T.WebGLRenderTarget(
      640,
      360
    );

  renderTarget.texture.colorSpace =
    T.SRGBColorSpace;

  const previousTarget =
    renderer.getRenderTarget();

  try {

    if (room) {
      room.visible = true;
    }

    labels.forEach(label => {
      label.visible = false;
    });

    renderer.setRenderTarget(
      renderTarget
    );

    renderer.render(
      scene,
      camera
    );

    const pixels = new Uint8Array(

      640 * 360 * 4

    );

    renderer.readRenderTargetPixels(

      renderTarget,

      0,

      0,

      640,

      360,

      pixels

    );

    const canvas =
      document.createElement("canvas");

    canvas.width = 640;

    canvas.height = 360;

    const ctx =
      canvas.getContext("2d");

    const data = ctx.createImageData(

      640,

      360

    );

    for (let i = 0; i < 360; i++) {

      data.data.set(

        pixels.subarray(

          i * 2560,

          (i + 1) * 2560

        ),

        (359 - i) * 2560

      );

    }

    ctx.putImageData(
      data,
      0,
      0
    );

    return {

      src: canvas.toDataURL(

        "image/jpeg",

        0.9

      ),

      distance: eye

        .distanceTo(centre)

        .toFixed(1),

      angle: Math.round(

        Math.atan2(

          Math.abs(eye.x),

          eye.z - centre.z

        ) *

        180 /

        Math.PI

      )

    };

  } finally {

    renderer.setRenderTarget(
      previousTarget
    );

    if (room) {

      room.visible = previousRoom;

    }

    labels.forEach((label, index) => {

      label.visible =
        previousLabels[index];

    });

    renderTarget.dispose();

  }
}


/* ==========================================================
   GOOGLE MAPS STYLE CAMERA CONTROLS
   ========================================================== */

const compass =
  document.createElement("div");

compass.className = "povCompass";

compass.innerHTML = `

  <button type="button">
    Face screen
  </button>

  <label>

    Turn 360°

    <input
      type="range"
      aria-label="Turn left or right"
      min="-180"
      max="180"
      step="0.1"
    >

  </label>

  <label>

    Tilt

    <input
      type="range"
      aria-label="Look up or down"
      min="-89.7"
      max="89.7"
      step="0.1"
    >

  </label>

  <button type="button">
    All seats
  </button>

  <button type="button">
  </button>

`;

compass.hidden = true;

host.append(compass);

const [turn, tilt] =
  compass.querySelectorAll("input");

const [centre, all, toggle] =
  compass.querySelectorAll("button");


centre.onclick = () => {

  lookAt("screen");

};


all.onclick = () => {

  window.frontView?.();

};


toggle.onclick = () => {

  if (current) {

    window.pick?.(current);

  }

};


turn.oninput = () => {

  yaw = T.MathUtils.degToRad(

    Number(turn.value)

  );

  applyView();

};


tilt.oninput = () => {

  pitch = T.MathUtils.degToRad(

    Number(tilt.value)

  );

  applyView();

};


function updateCompass() {

  compass.hidden =

    (
      !current &&
      mode !== "rear"
    ) ||

    !document.body.classList.contains(
      "viewing"
    );

  if (compass.hidden) return;

  turn.value = T.MathUtils.radToDeg(

    Math.atan2(

      Math.sin(yaw),

      Math.cos(yaw)

    )

  );

  tilt.value = T.MathUtils.radToDeg(
    pitch
  );

  centre.textContent =

    e.model === 1

      ? "Face screen"

      : "Face stage";

  all.textContent =

    e.model === 0

      ? "All blocks"

      : "All seats";

  toggle.hidden =
    !e.model || !current;

  if (current) {

    toggle.textContent =

      (

        selected.includes(current)

          ? "Remove "

          : "Add "

      ) + current;

  }
}


/* ==========================================================
   REAR OVERVIEW BUTTON
   ========================================================== */

const overviewButton =
  document.querySelector(

    '#controls button[onclick="overview()"]'

  );

if (overviewButton) {

  overviewButton.onclick = () => {

    if (window.overview) {

      window.overview();

    } else {

      overview();

    }

    if (

      e?.model === 1 &&

      document.body.classList.contains(
        "viewing"
      )

    ) {

      rearOverview();

    }

  };

}