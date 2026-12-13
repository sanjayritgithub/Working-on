import { viewer, glow } from "./viewer.js";
import * as T from "./three.module.min.js";

/* ==========================================
   SEATVERSE 3D ENGINE
========================================== */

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


/* ==========================================
   CAMERA AND GLOBAL VARIABLES
========================================== */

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
let soundGroup = null;
let tools = null;


/* ==========================================
   ANIMATION ENGINE
========================================== */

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

  const speed = reducedMotion.matches
    ? 1
    : 1 - Math.exp(-dt / 170);

  cam.position.lerp(goal, speed);

  look.lerp(target, speed);

  const rotation = new T.Quaternion()
    .setFromRotationMatrix(
      new T.Matrix4().lookAt(
        goal,
        target,
        cam.up
      )
    );

  cam.quaternion.slerp(rotation, speed);

  renderer.render(scene, cam);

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
    cam.quaternion.angleTo(rotation) > 0.0002
  ) {
    frame = requestAnimationFrame(animate);
  }
}


/* ==========================================
   RESPONSIVE RENDERER
========================================== */

function resize() {
  const width = host.clientWidth;
  const height = host.clientHeight;

  if (!width || !height) return;

  cam.aspect = width / height;

  cam.updateProjectionMatrix();

  renderer.setSize(width, height);

  if (scene) {
    animate();
  }
}

new ResizeObserver(() => {
  resize();

  if (!e || !scene) return;

  if (mode === "seat") {
    applyView();
    return;
  }

  if (mode === "rear") {
    rearOverview();
    return;
  }

  if (mode === "map") {
    overview();
  }

  else if (mode === "row") {
    focusBand(band);
  }

  else if (mode === "front") {
    front();
  }

}).observe(host);

resize();


/* ==========================================
   BASIC 3D OBJECTS
========================================== */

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


/* ==========================================
   ROUNDED SEAT CUSHIONS
========================================== */

function cushion(
  width,
  height,
  depth,
  radius = 0.06
) {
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

  const minimum = limit.clone().negate();

  for (
    let i = 0;
    i < positions.count;
    i++
  ) {
    const point = v()
      .fromBufferAttribute(positions, i);

    const base = point
      .clone()
      .clamp(minimum, limit);

    const direction = point
      .clone()
      .sub(base)
      .normalize();

    base.addScaledVector(
      direction,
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
      direction.x,
      direction.y,
      direction.z
    );
  }

  geometry.computeBoundingSphere();

  return geometry;
}


/* ==========================================
   SEAT POSITION CALCULATION
========================================== */

function pos(seat) {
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

  // Curved comedy and theatre seating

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


/* ==========================================
   CUSTOMER EYE POSITION
========================================== */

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


/* ==========================================
   SCREEN INFORMATION
========================================== */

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


/* ==========================================
   ROOM VISIBILITY
========================================== */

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


/* ==========================================
   FIRST POV
   SCREEN SIDE FACING THE AUDIENCE
========================================== */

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
    (id) => pos(e.seats[id])
  );

  const bounds = new T.Box3()
    .setFromPoints(points);

  target = bounds
    .getCenter(v())
    .add(v(0, 0.65, 0));

  const forward = v(
    0,
    -0.35,
    1
  ).normalize();

  const up = v(
    0,
    1,
    0.35
  ).normalize();

  cam.zoom = 0.5;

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
    const p = point.clone().sub(target);

    distance = Math.max(
      distance,

      Math.max(
        (Math.abs(p.x) + 0.7) /
          (tan * cam.aspect * 0.91),

        (Math.abs(p.dot(up)) + 0.95) /
          (tan * 0.76)
      ) -
      p.dot(forward) +
      0.85
    );
  }

  goal = target.clone()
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
      ) +
      2;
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

  animate();
}


/* ==========================================
   UPDATED OVERVIEW POV
   REAR OF THEATRE FACING THE SCREEN
========================================== */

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

  // Preserve existing theatre appearance

  setInterior(true);

  const bounds = new T.Box3()
    .setFromPoints(
      ids.map(
        (id) => pos(e.seats[id])
      )
    );

  const last = bounds.max;

  const screen = screenInfo();

  // Rear centre camera position

  goal = v(
    0,
    last.y + 1.98,
    last.z + 1.74
  );

  // Look towards the screen

  target = v(
    0,
    1.12,
    screen.z
  );

  // Default ultra-wide camera

  cam.zoom = 0.5;

  const half = Math.max(
    11.6,
    screen.width * 0.66 / cam.aspect
  );

  cam.fov = T.MathUtils.radToDeg(
    2 * Math.atan(
      cam.zoom * half /
      goal.distanceTo(target)
    )
  );

  cam.updateProjectionMatrix();

  yaw = 0;

  pitch = Math.atan2(
    target.y - goal.y,
    goal.z - target.z
  );

  renderer.domElement.style.cursor =
    "grab";

  animate();
}


/* ==========================================
   COMPLETE SEATING MAP
========================================== */

export function overview() {
  if (
    e?.model === 1 &&
    ids.length &&
    document.body.classList.contains("viewing")
  ) {
    current = null;

    mode = "map";

    setInterior(false);

    cam.zoom = 0.5;

    cam.fov = 28.6;

    cam.updateProjectionMatrix();

    // Calculate the complete seating bounds

    const bounds = new T.Box3()
      .setFromPoints(
        ids.map(
          id => pos(e.seats[id])
        )
      );

    const size = bounds.getSize(v());

    // Centre the seating matrix

    target = bounds
      .getCenter(v())
      .add(
        v(0, 0.7, -0.85)
      );

    // Calculate responsive camera distance

    const tan =
      Math.tan(
        T.MathUtils.degToRad(
          cam.fov / 2
        )
      ) / cam.zoom;

    const distance = Math.max(
      (
        size.x / 2 + 1.7
      ) / (
        tan * cam.aspect
      ) + 3,

      (
        size.z + 4.6
      ) / (
        2 * tan
      ) + 1
    );

    // Camera facing the screen
    // Row A appears at the top
    // Row J appears at the bottom

    goal = target
      .clone()
      .addScaledVector(
        v(0, 1, 0.34).normalize(),
        distance
      );

    color(busySeats, selected);

    return;
  }


  if (!scene || !e) return;

  current = null;

  mode = "map";

  setInterior(false);

  cam.zoom = 0.5;

  cam.fov = 28.6;

  cam.updateProjectionMatrix();

  renderer.domElement.style.cursor =
    "default";

  const mobile = host.clientWidth < 740;

  const booking =
    document.body.classList.contains("book") ||
    document.body.classList.contains("viewing");

  if (
    booking &&
    e.model !== 0 &&
    ids.length
  ) {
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

    const tan =
      Math.tan(
        T.MathUtils.degToRad(
          cam.fov / 2
        )
      ) / cam.zoom;

    const distance =
      Math.max(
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

  } else if (
    booking &&
    e.model === 0
  ) {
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


/* ==========================================
   ROW AND BLOCK ZOOM
========================================== */

export function focusBand(index) {
  if (!scene || !e) return;

  mode = "row";

  current = null;

  setInterior(false);

  cam.zoom = 0.5;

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
        (seat) => seat.r === band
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
    const blocks = Object.values(e.seats);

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


/* ==========================================
   360 DEGREE CAMERA
========================================== */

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


/* ==========================================
   AUTOMATIC SCREEN ALIGNMENT
========================================== */

function aimScreen() {
  const screen = screenInfo();

  const center = v(
    0,
    1 + screen.height / 2,
    screen.z
  );

  const delta = center.clone().sub(goal);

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
      Math.atan(tan * 1.08 * 0.5) *
      180 /
      Math.PI,
    54,
    95
  );
}


/* ==========================================
   SECOND POV
   SELECTED SEAT FACING THE SCREEN
========================================== */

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
    window.notify?.("Seat unavailable");
    return;
  }

  const point = eyePos(id);

  if (!point) return;

  current = id;

  mode = "seat";

  cam.zoom = 0.5;

  goal = point;

  setInterior(true);

  renderer.domElement.style.cursor =
    "grab";

  if (!keepDirection) {
    aimScreen();
  }

  applyView();
}


/* ==========================================
   CAMERA DIRECTION CONTROL
========================================== */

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


/* ==========================================
   CAMERA ZOOM
========================================== */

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


/* ==========================================
   SCREEN FRAMING PERCENTAGE
========================================== */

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
    inside / (columns * rows) * 100
  );

  tools.note.textContent =
    percentage + "% in frame · estimate";
}


/* ==========================================
   EXISTING SEAT COLOURS
========================================== */

export function color(
  busy = new Set(),
  picks = []
) {
  if (!scene || !e) return;

  busySeats = new Set(busy || []);

  const added = picks.filter(
    (id) => !selected.includes(id)
  );

  selected = [...picks];

  if (tools) {
    tools.refresh();

    tools.sound.hidden =
      e.model !== 1;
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
      seatColor = "#353340";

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


/* ==========================================
   EXISTING CINEMA SCREEN
========================================== */

function createScreen(width) {
  const canvas =
    document.createElement("canvas");

  canvas.width = 1600;
  canvas.height = 736;

  const ctx = canvas.getContext("2d");

  const gradient =
    ctx.createLinearGradient(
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

    for (let x = 0; x <= 1600; x += 8) {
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

  const texture = new T.CanvasTexture(
    canvas
  );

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


/* ==========================================
   RECLINER SEAT ACCESSORIES
========================================== */

function recliners() {
  const parts = [
    [-0.34, 0.59, 0, 0.1, 0.23, 0.67],
    [0.34, 0.59, 0, 0.1, 0.23, 0.67],
    [0, 1.04, 0.29, 0.62, 0.23, 0.2],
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
        color: "#4d2038",
        roughness: 0.85
      }),

      ids.length
    );

    ids.forEach((id, index) => {
      const point = pos(e.seats[id]);

      const matrix = new T.Matrix4();

      matrix.makeTranslation(
        point.x + x,
        point.y + y,
        point.z + z
      );

      mesh.setMatrixAt(index, matrix);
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

    holders.setMatrixAt(index, matrix);
  });

  scene.add(holders);
}


/* ==========================================
   EXISTING CINEMA INTERIOR
========================================== */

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

  // Ceiling lights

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

    // Side wall lights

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

  // Exit indicator lights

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


/* ==========================================
   ORIGINAL SEATING MATRIX
========================================== */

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
    cushion(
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
    cushion(
      0.7,
      0.7,
      0.15
    ),

    new T.MeshStandardMaterial({
      roughness: 0.8
    }),

    ids.length
  );

  ids.forEach((id, index) => {
    const point = pos(e.seats[id]);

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
  }

  createRoom();
}


/* ==========================================
   CONCERT ZONE LABELS
========================================== */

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

  const texture = new T.CanvasTexture(
    canvas
  );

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


/* ==========================================
   CONCERT STAGE AND CROWD
========================================== */

function createConcert() {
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

    beam.rotation.z = Math.PI;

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
    const stageLight = new T.PointLight(
      "#c856ff",
      230,
      40
    );

    stageLight.position.set(
      side * 12,
      9,
      2
    );

    scene.add(stageLight);

    stageLights.push(stageLight);

    for (let i = 0; i < 7; i++) {
      box(
        side * 17,
        2 + i * 1.1,
        -4,
        1.4,
        1,
        1.2,
        "#171722"
      );
    }
  }

  for (
    const [name, block] of
    Object.entries(e.seats)
  ) {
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
      const a =
        (i * 0.754877666) % 1;

      const b =
        (i * 0.56984029) % 1;

      points.push(
        block.x + (a - 0.5) * block.w,

        0.6 + (i % 5) * 0.15,

        block.z + (b - 0.5) * block.d
      );
    }

    const geometry = new T.BufferGeometry();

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


/* ==========================================
   RELEASE OLD SCENE MEMORY
========================================== */

function disposeScene() {
  cancelAnimationFrame(frame);

  if (!scene) return;

  scene.traverse((object) => {
    object.geometry?.dispose();

    const materials =
      Array.isArray(object.material)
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


/* ==========================================
   BUILD COMPLETE VENUE
========================================== */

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

  // Venue floor

  box(
    0,
    -0.5,
    15 * scale,
    e.model ? 30 : 120,
    0.8,
    90 * scale,
    "#18142d"
  );

  // Main stage

  box(
    0,
    0.45,
    -6,
    width,
    1,
    6,
    "#443570"
  );

  // Stage strip lighting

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

  // Comedy microphone and stool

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

    // Theatre curtains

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

  color(new Set(), []);
}


/* ==========================================
   BEST VIEWING ANGLE
========================================== */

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


/* ==========================================
   SURROUND SPEAKER VISUALIZATION
========================================== */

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


/* ==========================================
   INTERACTIVE VIEWER INTEGRATION
========================================== */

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
        (id) => !busySeats.has(id)
      )
      .sort(
        (a, b) => score(a) - score(b)
      )[0];
  },

  label: (id) => {
    const seat = e?.seats?.[id];

    if (!seat) return "";

    return (
      id +
      " · ₹" +
      Number(seat.price)
        .toLocaleString("en-IN") +
      (
        busySeats.has(id)
          ? " · Taken"
          : ""
      )
    );
  },


  /* Detect clicked seat */

  hit(x, y) {
    if (!scene || !e) return null;

    ray.setFromCamera(
      { x, y },
      cam
    );

    if (e.model === 0) {
      if (current) return null;

      const hit = ray.intersectObjects(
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

      if (id) {
        return id;
      }
    }

    return null;
  },


  /* Select and unselect seats */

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

    if (window.pick) {
      window.pick(id);
    } else {
      preview(id);
    }
  },

  immediate: true,


  /* Preview controls */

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


  /* Drag and explore */

  pan(dx, dy) {
    if (!scene || !e) return;

    // Allow 360 rotation from seat and rear POV

    if (current || mode === "rear") {
      const speed =
        Math.PI / Math.max(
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


/* ==========================================
   KEYBOARD CAMERA CONTROL
========================================== */

window.addEventListener(
  "keydown",
  (event) => {
    if (!current || !e) return;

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


/* ==========================================
   CONCERT LIGHTING ANIMATION
========================================== */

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


/* ==========================================
   SEAT NUMBER AND PRICE LABELS
========================================== */

const tags = document.createElement("div");

tags.id = "seatTags";

host.append(tags);

function drawTags() {
  tags.replaceChildren();
  if (
    mode === "map" &&
    e?.model === 1 &&
    document.body.classList.contains("viewing")
  ) {
    cinemaRows();

    return;
  }



  if (
    !e.model ||
    !document.body.classList.contains(
      "viewing"
    ) ||
    (
      mode !== "row" &&
      !(
        mode === "map" &&
        cam.zoom >= 0.7
      )
    )
  ) {
    return;
  }

  const width = host.clientWidth;

  const height = host.clientHeight;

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
      x < 21 ||
      x > width - 21 ||
      y < 17 ||
      y > height - 17
    ) {
      continue;
    }

    if (
      occupied.some(
        ([a, b]) =>
          Math.abs(x - a) < 43 &&
          Math.abs(y - b) < 33
      )
    ) {
      continue;
    }

    occupied.push([x, y]);

    const label =
      document.createElement("span");

    label.style.left = x + "px";

    label.style.top = y + "px";

    label.textContent =
      id +
      "\n" +
      (
        busySeats.has(id)
          ? "Taken"
          : "₹" + seat.price
      );

    tags.append(label);
  }
}


/* ==========================================
   SIDE-BY-SIDE SEAT COMPARISON
========================================== */

export function snapshot(id) {
  const eye = pos(e.seats[id])
    .add(v(0, 1.34, 0));

  const centre = v(
    0,
    1 + (e.model === 1 ? 18 : 9) * 0.23,
    -6.7
  );

  const camera = new T.PerspectiveCamera(
    74,
    16 / 9,
    0.04,
    400
  );

  camera.position.copy(eye);

  camera.lookAt(centre);

  const shells = scene.children.filter(
    (object) => object.userData.interior
  );

  const oldVisibility = shells.map(
    (object) => object.visible
  );

  const renderTarget =
    new T.WebGLRenderTarget(640, 360);

  renderTarget.texture.colorSpace =
    T.SRGBColorSpace;

  const previousTarget =
    renderer.getRenderTarget();

  try {
    shells.forEach((object) => {
      object.visible = true;
    });

    renderer.setRenderTarget(renderTarget);

    renderer.render(scene, camera);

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

    const ctx = canvas.getContext("2d");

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

    ctx.putImageData(data, 0, 0);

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

    shells.forEach((object, index) => {
      object.visible = oldVisibility[index];
    });

    renderTarget.dispose();
  }
}


/* ==========================================
   GOOGLE MAPS STYLE 360 DEGREE CONTROLS
========================================== */

const compass = document.createElement("div");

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

  <button type="button"></button>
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
    !current ||
    !document.body.classList.contains(
      "viewing"
    );

  if (compass.hidden) {
    return;
  }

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

  toggle.hidden = !e.model;

  toggle.textContent =
    (
      selected.includes(current)
        ? "Remove "
        : "Add "
    ) + current;
}


/* ==========================================
   OVERVIEW BUTTON
   REAR CAMERA WITHOUT CHANGING FULL MAP
========================================== */

const overviewButton = document.querySelector(
  '#controls button[onclick="overview()"]'
);

if (overviewButton) {
  overviewButton.onclick = () => {
    // Update existing booking controls

    window.overview();

    // Apply rear POV only for cinema booking

    if (
      document.body.classList.contains(
        "viewing"
      )
    ) {
      rearOverview();
    }
  };
}
/* ==========================================
   CINEMA ROW LABELS
   SCREEN → A → B → C → J
========================================== */

function cinemaRows() {
  const width = host.clientWidth;

  const height = host.clientHeight;

  const rows = new Map();


  // Group seats by their original row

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

      x: (1 + point.x) * width / 2,

      y: (1 - point.y) * height / 2
    });
  }


  // ========================================
  // Create projected labels
  // ========================================

  function tag(text, x, y, css) {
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
      "left:" + x + "px;" +
      "top:" + y + "px;" +
      css;

    tags.append(element);
  }


  // ========================================
  // Render rows in ascending order
  // ========================================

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
      "padding:0 4px;";


    // Left side row letter

    tag(
      name,
      first.x - 22,
      first.y,
      rowStyle
    );


    // Right side row letter

    tag(
      name,
      last.x + 22,
      last.y,
      rowStyle
    );


    // ======================================
    // Screen indicator above Row A
    // ======================================

    if (rowIndex === 0) {
      const screenWidth = Math.min(
        width * 0.7,
        Math.abs(
          last.x - first.x
        ) + 20
      );

      tag(
        "SCREEN",

        (first.x + last.x) / 2,

        first.y - 30,

        "width:" + screenWidth + "px;" +
        "border-top:2px solid #83d9ff;" +
        "border-radius:50%;" +
        "text-align:center;" +
        "letter-spacing:3px;" +
        "color:#98dafc;" +
        "font:600 11px system-ui;" +
        "padding-top:4px;"
      );
    }


    // ======================================
    // Individual seat numbers
    // ======================================

    const gap =
      row.length > 1
        ? Math.abs(
            row[1].x - first.x
          )
        : 30;

    for (
      const { id, seat, x, y } of row
    ) {
      // Prevent overlapping labels
      // on smaller displays

      if (gap < 13) {
        continue;
      }

      const text =
        gap >= 44
          ? id +
            "\\n" +
            (
              busySeats.has(id)
                ? "Taken"
                : "₹" + seat.price
            )
          : String(seat.c + 1);

      tag(
        text,

        x,

        y,

        "font:600 10px/12px system-ui;" +
        "padding:0 1px;" +
        "background:#10111abf;" +
        "color:white;" +
        "white-space:pre;"
      );
    }
  }
}
