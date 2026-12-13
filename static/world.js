import { viewer, glow } from "./viewer.js";
import * as T from "./three.module.min.js";

/* =========================================
   SEATVERSE 3D WORLD
========================================= */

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
  Math.min(window.devicePixelRatio || 1, 1.5)
);

renderer.outputColorSpace = T.SRGBColorSpace;

renderer.domElement.style.display = "block";
renderer.domElement.style.touchAction = "none";

host.appendChild(renderer.domElement);

if (getComputedStyle(host).position === "static") {
  host.style.position = "relative";
}

/* =========================================
   CAMERA
========================================= */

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

let scene = null;
let e = null;

let chairs = null;
let backs = null;
let room = null;

let ids = [];
let zones = [];
let labels = [];
let stageLights = [];

let current = null;
let mode = "map";
let band = 0;

let busySeats = new Set();
let selected = [];

let goal = v(0, 30, 50);
let target = v(0, 0, 0);
let look = v(0, 0, 0);

let frame = 0;
let lastTick = performance.now();

let yaw = 0;
let pitch = 0;

let soundGroup = null;
let tools = null;

/* =========================================
   CAMERA ANIMATION
========================================= */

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

  const k = reducedMotion.matches
    ? 1
    : 1 - Math.exp(-dt / 170);

  cam.position.lerp(goal, k);

  look.lerp(target, k);

  cam.lookAt(look);

  renderer.render(scene, cam);

  if (current) {
    coverage();
  }

  const distance =
    cam.position.distanceTo(goal) +
    look.distanceTo(target);

  if (distance > 0.003) {
    frame = requestAnimationFrame(animate);
  }
}

/* =========================================
   RESPONSIVE VIEWER
========================================= */

function resize() {
  const width = host.clientWidth;
  const height = host.clientHeight;

  if (!width || !height) return;

  cam.aspect = width / height;

  cam.updateProjectionMatrix();

  renderer.setSize(width, height);

  if (scene) animate();
}

new ResizeObserver(() => {
  resize();

  if (!e || !scene) return;

  if (mode === "map") {
    overview();
  } else if (mode === "row") {
    focusBand(band);
  } else if (mode === "front") {
    front();
  }
}).observe(host);

resize();

/* =========================================
   COMMON GEOMETRY
========================================= */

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
        roughness: 0.78,
        metalness: 0.08
      });

  const object = new T.Mesh(
    geometry,
    material
  );

  object.position.set(x, y, z);

  parent.add(object);

  return object;
}

/* =========================================
   SEAT POSITION
========================================= */

function pos(seat) {
  const r = seat.r;
  const c = seat.c;

  const block = seat.block ?? 0;

  const blockCount = e.blocks?.length || 1;

  const x =
    c -
    (e.cols - 1) / 2 +
    (block - (blockCount - 1) / 2) * 1.25;

  // Curved stand-up comedy and theatre seating

  if (e.model === 2) {
    const radius = 9 + r * 1.12;

    const angle = (x * 0.88) / radius;

    return v(
      Math.sin(angle) * radius,
      r * 0.35,
      Math.cos(angle) * radius - 6
    );
  }

  // Cinema seating

  return v(
    x * 0.85,
    r * 0.29,
    r * 1.15 + 6
  );
}

/* =========================================
   EYE POSITION
========================================= */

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
    v(0, 1.34, 0)
  );
}

/* =========================================
   SCREEN MEASUREMENTS
========================================= */

function screenInfo() {
  const width =
    e.model === 0
      ? 32
      : e.model === 1
        ? 18
        : 9;

  return {
    width,
    height: width * 0.46,
    z: -6.7
  };
}

/* =========================================
   VISIBILITY HELPERS
========================================= */

function setInterior(visible) {
  if (room) {
    room.visible = visible;
  }

  labels.forEach((label) => {
    label.visible = !visible;
  });

  if (!visible && tools) {
    tools.note.textContent = "";
  }
}

/* =========================================
   FRONT CAMERA
========================================= */

export function front(snap = false) {
  if (!scene || !e) return;

  mode = "front";

  current = null;

  setInterior(true);

  const screen = screenInfo();

  const distance = Math.max(
    screen.width * 0.88,
    screen.width * 1.13 / cam.aspect
  );

  goal = v(
    0,
    1 + screen.width * 0.19,
    distance + screen.z
  );

  target = v(
    0,
    1 + screen.height / 2,
    screen.z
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
   COMPLETE SEATING OVERVIEW
========================================= */

export function overview() {
  if (!scene || !e) return;

  mode = "map";

  current = null;

  setInterior(false);

  cam.zoom = 1;
  cam.fov = 54;

  cam.updateProjectionMatrix();

  const mobile = host.clientWidth < 740;

  const booking =
    document.body.classList.contains("book") ||
    document.body.classList.contains("viewing");

  if (booking && e.model !== 0 && ids.length) {

    const bounds = new T.Box3();

    ids.forEach((id) => {
      bounds.expandByPoint(
        pos(e.seats[id])
      );
    });

    bounds.expandByVector(
      v(1.5, 1, 1.5)
    );

    const center = bounds.getCenter(v());

    const size = bounds.getSize(v());

    const tan = Math.tan(
      T.MathUtils.degToRad(cam.fov / 2)
    );

    const distance = Math.max(
      size.x / (2 * tan * cam.aspect),
      size.z / (2 * tan),
      12
    ) * 1.35;

    target = center;

    goal = center.clone().add(
      v(
        0,
        distance * 0.95,
        distance * 0.34
      )
    );

  } else if (booking && e.model === 0) {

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

    const scale = e.model === 0
      ? 1
      : 0.34;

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

/* =========================================
   ZOOM INTO ROW OR CONCERT BLOCK
========================================= */

export function focusBand(index) {
  if (!scene || !e) return;

  current = null;

  mode = "row";

  setInterior(false);

  cam.zoom = 1;
  cam.fov = 43;

  cam.updateProjectionMatrix();

  if (e.model !== 0) {

    band = clamp(
      Number(index) || 0,
      0,
      e.rows - 1
    );

    const row = Object.values(e.seats)
      .filter((seat) => seat.r === band)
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

    const blocks = Object.values(e.seats);

    band = clamp(
      Number(index) || 0,
      0,
      blocks.length - 1
    );

    const block = blocks[band];

    if (!block) return overview();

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

/* =========================================
   360 DEGREE CAMERA
========================================= */

function direction() {
  return v(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    -Math.cos(yaw) * Math.cos(pitch)
  );
}

function applyView() {
  target = goal
    .clone()
    .add(
      direction().multiplyScalar(10)
    );

  cam.updateProjectionMatrix();

  animate();
}

/* =========================================
   AUTOMATIC SCREEN ALIGNMENT
========================================= */

function aimScreen() {
  const screen = screenInfo();

  const center = v(
    0,
    1 + screen.height / 2,
    screen.z
  );

  const delta = center
    .clone()
    .sub(goal);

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
        Math.abs(point.dot(up)) / depth
      );
    }
  }

  const fit = T.MathUtils.radToDeg(
    2 * Math.atan(tan * 1.15)
  );

  cam.fov = clamp(
    fit,
    47,
    125
  );
}

/* =========================================
   PREVIEW FROM A PARTICULAR SEAT
========================================= */

export function preview(
  id,
  keepDirection = false
) {
  if (!scene || !e || !e.seats[id]) {
    return;
  }

  if (busySeats.has(id)) {
    window.notify?.("Seat unavailable");
    return;
  }

  const position = eyePos(id);

  if (!position) return;

  current = id;

  mode = "seat";

  setInterior(true);

  goal = position;

  renderer.domElement.style.cursor = "grab";

  if (!keepDirection) {
    aimScreen();
  }

  applyView();
}

/* =========================================
   CAMERA DIRECTION BUTTONS
========================================= */

export function lookAt(where) {
  if (!current) return;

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
      pitch = 1.15;
      break;

    default:
      return;
  }

  applyView();
}

window.lookAt = lookAt;

/* =========================================
   CAMERA LENS
========================================= */

export function lens(factor) {
  if (!Number.isFinite(Number(factor))) {
    return;
  }

  cam.zoom = clamp(
    Number(factor),
    0.35,
    4
  );

  cam.updateProjectionMatrix();

  animate();
}

/* =========================================
   SCREEN FRAMING ESTIMATE
========================================= */

function coverage() {
  if (!tools || !current) return;

  const screen = screenInfo();

  let inside = 0;

  const columns = 20;
  const rows = 10;

  for (let x = 0; x < columns; x++) {

    for (let y = 0; y < rows; y++) {

      const point = v(
        ((x + 0.5) / columns - 0.5)
          * screen.width,

        1 + ((y + 0.5) / rows)
          * screen.height,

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
    inside / (columns * rows) * 100
  );

  tools.note.textContent =
    percentage + "% in frame · estimate";
}

/* =========================================
   SEAT COLOURS
========================================= */

export function color(
  busy = new Set(),
  picks = []
) {
  if (!e || !scene) return;

  busySeats = new Set(busy || []);

  const added = picks.filter(
    (id) => !selected.includes(id)
  );

  selected = [...picks];

  if (tools) {
    tools.refresh();

    tools.sound.hidden = e.model !== 1;
  }

  if (e.model === 0) {

    zones.forEach((zone) => {

      zone.material.emissive.set(
        selected.includes(zone.name)
          ? 0x76512f
          : 0x000000
      );

    });

    animate();
    return;
  }

  if (!chairs || !backs) return;

  const tierColors = {
    VIP: "#ffcf60",
    Premium: "#fd66ae",
    Gold: "#9974ff",
    Standard: "#51cfff"
  };

  ids.forEach((id, index) => {

    const seat = e.seats[id];

    let seatColor =
      tierColors[seat.tier] || "#9974ff";

    if (busySeats.has(id)) {

      seatColor = "#363746";

    } else if (selected.includes(id)) {

      seatColor = "#baff54";

    } else if (
      mode === "row" &&
      seat.r === band
    ) {

      seatColor = "#50f4e8";

    }

    chairs.setColorAt(
      index,
      new T.Color(seatColor)
    );

    backs.setColorAt(
      index,
      new T.Color(seatColor)
    );

  });

  if (chairs.instanceColor) {
    chairs.instanceColor.needsUpdate = true;
  }

  if (backs.instanceColor) {
    backs.instanceColor.needsUpdate = true;
  }

  const valid = added.filter(
    (id) => e.seats[id]
  );

  if (valid.length) {

    glow(
      scene,

      valid.map((id) =>
        pos(e.seats[id]).add(
          v(0, 0.76, 0)
        )
      ),

      animate
    );

  }

  animate();
}

/* =========================================
   CINEMA SCREEN
========================================= */

function createScreen(width) {

  const canvas = document.createElement("canvas");

  canvas.width = 1600;
  canvas.height = 736;

  const ctx = canvas.getContext("2d");

  const gradient = ctx.createLinearGradient(
    0,
    0,
    0,
    736
  );

  gradient.addColorStop(0, "#171338");
  gradient.addColorStop(0.45, "#57318b");
  gradient.addColorStop(0.75, "#de5689");
  gradient.addColorStop(1, "#ffb880");

  ctx.fillStyle = gradient;

  ctx.fillRect(0, 0, 1600, 736);

  ctx.fillStyle = "#ffdfa5";

  ctx.beginPath();
  ctx.arc(800, 556, 110, 0, Math.PI * 2);
  ctx.fill();

  for (let layer = 0; layer < 3; layer++) {

    ctx.fillStyle = [
      "#71316a",
      "#36254c",
      "#161533"
    ][layer];

    ctx.beginPath();

    ctx.moveTo(0, 736);

    for (let x = 0; x <= 1600; x += 8) {

      const y =
        570 +
        layer * 55 -
        0.0003 * (x - 800) ** 2 +
        25 * Math.sin(x * 0.017 + layer);

      ctx.lineTo(x, y);
    }

    ctx.lineTo(1600, 736);

    ctx.fill();
  }

  ctx.fillStyle = "#ffffff";

  ctx.textAlign = "center";

  ctx.font = "bold 36px sans-serif";

  ctx.fillText(
    "S E A T V E R S E",
    800,
    150
  );

  ctx.font = "bold 90px sans-serif";

  ctx.fillText(
    e.title || "SeatVerse",
    800,
    320,
    1400
  );

  const texture = new T.CanvasTexture(canvas);

  texture.colorSpace = T.SRGBColorSpace;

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
}

/* =========================================
   CINEMA RECLINERS
========================================= */

function recliners() {

  const parts = [

    [-0.34, 0.59, 0, 0.1, 0.23, 0.67],

    [0.34, 0.59, 0, 0.1, 0.23, 0.67],

    [0, 1.04, 0.29, 0.62, 0.23, 0.2],

    [0, 0.29, -0.37, 0.62, 0.26, 0.18],

    [0, 0.2, 0, 0.58, 0.3, 0.48]

  ];

  for (const [
    x, y, z, width, height, depth
  ] of parts) {

    const mesh = new T.InstancedMesh(

      new T.BoxGeometry(
        width,
        height,
        depth
      ),

      new T.MeshStandardMaterial({

        color: "#4d2038",

        roughness: 0.85,

        metalness: 0.04

      }),

      ids.length

    );

    ids.forEach((id, i) => {

      const point = pos(e.seats[id]);

      const matrix = new T.Matrix4();

      matrix.makeTranslation(
        point.x + x,
        point.y + y,
        point.z + z
      );

      mesh.setMatrixAt(i, matrix);

    });

    scene.add(mesh);
  }
}

/* =========================================
   THEATRE INTERIOR
========================================= */

function createRoom() {

  const bounds = new T.Box3();

  ids.forEach((id) => {
    bounds.expandByPoint(
      pos(e.seats[id])
    );
  });

  const halfWidth = Math.max(
    14,
    Math.abs(bounds.min.x) + 3,
    Math.abs(bounds.max.x) + 3
  );

  const height = bounds.max.y + 9;

  const back = bounds.max.z + 4;

  const frontZ = -8.5;

  const depth = back - frontZ;

  room = new T.Group();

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

  room.visible = false;

  scene.add(room);
}

/* =========================================
   CINEMA AND COMEDY SEATING
========================================= */

function createSeating() {

  ids = Object.keys(e.seats).sort(
    (a, b) =>
      e.seats[a].r - e.seats[b].r ||
      e.seats[a].c - e.seats[b].c
  );

  for (let row = 0; row < e.rows; row++) {

    if (e.model === 2) {

      const radius = 9 + row * 1.12;

      const arc = 6.55 / radius;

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

      const y = row * 0.29;

      const z = row * 1.15 + 6;

      box(
        0,
        y - 0.17,
        z,
        28,
        0.32,
        1.14,
        "#262135"
      );

      box(
        0,
        y - 0.03,
        z - 0.55,
        28,
        0.035,
        0.03,
        "#ab79ff",
        true
      );

    }
  }

  chairs = new T.InstancedMesh(

    new T.BoxGeometry(
      0.71,
      0.21,
      0.66
    ),

    new T.MeshStandardMaterial({
      roughness: 0.82
    }),

    ids.length

  );

  backs = new T.InstancedMesh(

    new T.BoxGeometry(
      0.7,
      0.7,
      0.15
    ),

    new T.MeshStandardMaterial({
      roughness: 0.8
    }),

    ids.length

  );

  ids.forEach((id, i) => {

    const point = pos(e.seats[id]);

    const angle = e.model === 2
      ? Math.atan2(point.x, point.z + 6)
      : 0;

    const matrix =
      new T.Matrix4().makeRotationY(angle);

    chairs.setMatrixAt(

      i,

      matrix.setPosition(
        point.x,
        point.y + 0.42,
        point.z
      )

    );

    backs.setMatrixAt(

      i,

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
  }

  createRoom();
}

/* =========================================
   CONCERT STAGE
========================================= */

function createConcert() {

  for (let i = -15; i <= 15; i++) {

    box(
      i,
      6,
      -6.85,
      0.7,
      3 + Math.cos(i * 0.6) * 2,
      0.1,
      i % 2 ? "#ff50ae" : "#9b68ff",
      true
    );

  }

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

        color: "#b490ff",

        transparent: true,

        opacity: 0.13,

        side: T.DoubleSide,

        depthWrite: false,

        blending: T.AdditiveBlending

      })

    );

    beam.position.set(
      x * 1.35,
      13,
      -5
    );

    beam.rotation.z =
      Math.PI - x * 0.04;

    scene.add(beam);

    stageLights.push(beam);

    box(
      x,
      1.2,
      -5,
      1,
      0.3,
      1,
      "#ffffff",
      true
    );
  }

  for (const side of [-1, 1]) {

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

  for (const [name, block] of Object.entries(
    e.seats
  )) {

    const zone = box(

      block.x,
      0.03,
      block.z,

      block.w,
      0.18,
      block.d,

      block.color || "#6949aa"

    );

    zone.name = name;

    zones.push(zone);

    const points = [];

    const count = Math.floor(
      block.w * block.d * 0.76
    );

    for (let i = 0; i < count; i++) {

      const a = (i * 0.754877666) % 1;

      const b = (i * 0.56984029) % 1;

      points.push(

        block.x + (a - 0.5) * block.w,

        0.55 + (i % 5) * 0.14,

        block.z + (b - 0.5) * block.d

      );
    }

    const geometry =
      new T.BufferGeometry();

    geometry.setAttribute(

      "position",

      new T.Float32BufferAttribute(
        points,
        3
      )

    );

    const crowd = new T.Points(

      geometry,

      new T.PointsMaterial({
        color: "#fff0da",
        size: 0.22
      })

    );

    scene.add(crowd);

    createZoneLabel(name, block);
  }
}

/* =========================================
   CONCERT BLOCK LABELS
========================================= */

function createZoneLabel(name, block) {

  const canvas =
    document.createElement("canvas");

  canvas.width = 768;
  canvas.height = 160;

  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#15152be8";

  ctx.fillRect(0, 0, 768, 160);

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
    "₹" + block.price,
    384,
    123
  );

  const texture =
    new T.CanvasTexture(canvas);

  texture.colorSpace = T.SRGBColorSpace;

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
    1.3,
    block.z
  );

  label.rotation.x = -Math.PI / 2;

  labels.push(label);

  scene.add(label);
}

/* =========================================
   CLEAN OLD SCENE
========================================= */

function disposeScene() {

  cancelAnimationFrame(frame);

  if (!scene) return;

  scene.traverse((object) => {

    object.geometry?.dispose();

    const materials = Array.isArray(
      object.material
    )
      ? object.material
      : [object.material];

    materials.forEach((material) => {

      material?.map?.dispose();

      material?.dispose();

    });

    if (object.isInstancedMesh) {
      object.dispose();
    }
  });
}

/* =========================================
   BUILD COMPLETE VENUE
========================================= */

export function build(event) {

  if (!event || !event.seats) {
    throw new Error("Invalid venue data");
  }

  disposeScene();

  e = event;

  current = null;

  room = null;

  chairs = null;
  backs = null;

  ids = [];
  zones = [];
  labels = [];
  stageLights = [];

  selected = [];

  busySeats = new Set();

  soundGroup = null;

  band = 0;
  mode = "map";

  scene = new T.Scene();

  scene.background = new T.Color(
    "#0b0917"
  );

  const ambient = new T.HemisphereLight(

    "#ffeeff",

    "#583c77",

    1.8

  );

  scene.add(ambient);

  const light = new T.DirectionalLight(

    "#ffdfed",

    2.2

  );

  light.position.set(
    10,
    30,
    -10
  );

  scene.add(light);

  const width = screenInfo().width;

  const scale = e.model ? 0.34 : 1;

  box(
    0,
    -0.5,
    15 * scale,
    e.model ? 30 : 120,
    0.8,
    90 * scale,
    "#18142d"
  );

  box(
    0,
    0.45,
    -6,
    width,
    1,
    6,
    "#443570"
  );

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

  if (e.model === 2) {

    box(
      0,
      1.8,
      -4,
      0.06,
      1.6,
      0.06,
      "#eeeeee"
    );

    box(
      0,
      2.6,
      -4,
      0.24,
      0.15,
      0.16,
      "#ffca73",
      true
    );

    box(
      1.8,
      1.4,
      -4.5,
      0.1,
      0.9,
      0.1,
      "#925638"
    );

    box(
      1.8,
      1.9,
      -4.5,
      0.7,
      0.12,
      0.7,
      "#b77a4b"
    );
  }

  if (e.model === 0) {

    createConcert();

  } else {

    createSeating();

    for (const side of [-1, 1]) {

      for (let i = 0; i < 9; i++) {

        box(

          side * (
            width / 2 + 0.35 + i * 0.21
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

  color(new Set(), []);
}

/* =========================================
   BEST VIEW RECOMMENDATION
========================================= */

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
      Math.max(point.z - screen.z, 0.1)

    )

  );

  return (

    Math.abs(angle - 42) +

    2 * Math.abs(point.x) +

    (seat.limited ? 100 : 0)

  );
}

/* =========================================
   SURROUND SPEAKERS
========================================= */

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

/* =========================================
   INTERACTIVE VIEWER CONTROLS

   Uses the existing viewer.js file.
   Mouse, touch and pinch are handled there.
========================================= */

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

      .filter((id) =>
        !busySeats.has(id)
      )

      .sort((a, b) =>
        score(a) - score(b)
      )[0];

  },

  label: (id) => {

    const seat = e?.seats?.[id];

    if (!seat) return "";

    return (
      id +
      " · ₹" +
      Number(seat.price).toLocaleString(
        "en-IN"
      ) +
      (
        busySeats.has(id)
          ? " · Taken"
          : ""
      )
    );
  },

  /* Seat detection */

  hit(x, y) {

    if (!scene || !e) return null;

    if (mode === "front") return null;

    ray.setFromCamera(
      { x, y },
      cam
    );

    if (e.model === 0) {

      if (current) return null;

      const hit =
        ray.intersectObjects(zones)[0];

      return hit?.object?.name || null;
    }

    if (!chairs || !backs) return null;

    const hits = ray.intersectObjects(
      [chairs, backs],
      false
    );

    for (const hit of hits) {

      const id = ids[hit.instanceId];

      if (id && id !== current) {
        return id;
      }

    }

    return null;
  },

  /* Single click */

  select(id) {

    if (!e?.seats?.[id]) return;

    if (busySeats.has(id)) {

      window.notify?.(
        "This seat is already booked"
      );

      return;
    }

    if (e.model === 0) {

      window.selectZone?.(id);

      return;
    }

    // Already previewing a seat.
    // Move the camera without adding tickets.

    if (current) {

      if (window.inspectSeat) {

        window.inspectSeat(id);

      } else {

        preview(id);

      }

      window.onSeatJump?.(id);

      return;
    }

    // Map selection adds a seat to the cart.

    if (window.pick) {

      window.pick(id);

    } else {

      preview(id);

    }
  },

  /* Double click or saved preview */

  preview(id) {

    if (!e?.seats?.[id]) return;

    if (busySeats.has(id)) {

      window.notify?.(
        "Position unavailable"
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

  /* Drag camera */

  pan(dx, dy) {

    if (!scene || !e) return;

    if (current) {

      const speed =
        0.006 / Math.max(cam.zoom, 0.5);

      yaw += dx * speed;

      pitch = clamp(

        pitch + dy * speed,

        -1.45,

        1.45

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

    const limit = e.model ? 16 : 40;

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

/* =========================================
   KEYBOARD CAMERA CONTROLS
========================================= */

window.addEventListener(
  "keydown",
  (event) => {

    if (!current || !e) return;

    if (
      !document.body.classList.contains(
        "viewing"
      )
    ) return;

    if (
      event.target.closest?.(
        "input,textarea,select,button,[contenteditable]"
      )
    ) return;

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
          -1.45,
          1.45
        );
        break;

      case "ArrowDown":
        pitch = clamp(
          pitch - step,
          -1.45,
          1.45
        );
        break;

      default:
        return;
    }

    event.preventDefault();

    applyView();
  }
);

/* =========================================
   CONCERT LIGHTING ANIMATION
========================================= */

setInterval(() => {

  if (
    !scene ||
    !e ||
    e.model !== 0 ||
    document.hidden ||
    reducedMotion.matches ||
    !host.offsetWidth
  ) return;

  const time = performance.now() / 1000;

  stageLights.forEach((object, index) => {

    if (object.isPointLight) {

      object.position.x =
        14 * Math.sin(time + index);

      object.color.setHSL(
        (time * 0.12 + index * 0.15) % 1,
        0.9,
        0.6
      );

    } else {

      object.rotation.z =
        Math.PI +
        Math.sin(
          time * 0.8 + index
        ) * 0.3;

    }
  });

  scene.children.forEach((object) => {

    if (object.isPoints) {

      object.position.y =
        0.12 * Math.sin(
          time * 5 + object.id
        );

    }
  });

  animate();

}, 80);