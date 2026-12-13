import * as T from "./three.module.min.js";
const host = document.querySelector("#scene"),
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
host.append(renderer.domElement);
renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
const cam = new T.PerspectiveCamera(54, 1, 0.04, 400),
  ray = new T.Raycaster();
let scene,
  chairs,
  ids,
  e,
  goal,
  target,
  look = new T.Vector3(),
  frame;
const v = (...a) => new T.Vector3(...a);
function animate() {
  cancelAnimationFrame(frame);
  const k = matchMedia("(prefers-reduced-motion:reduce)").matches ? 1 : 0.105;
  cam.position.lerp(goal, k);
  look.lerp(target, k);
  cam.lookAt(look);
  renderer.render(scene, cam);
  if (cam.position.distanceTo(goal) + look.distanceTo(target) > 0.003)
    frame = requestAnimationFrame(animate);
}
let current = null,
  zones = [],
  backs;
export function overview() {
  current = null;
  cam.zoom = 1;
  scene.children
    .filter((o) => o.userData.label)
    .forEach((o) => (o.visible = true));
  cam.fov = 54;
  cam.updateProjectionMatrix();

  let s = e.model === 0 ? 1 : 0.34,
    mobile = host.clientWidth < 740,
    book = document.body.classList.contains("book");
  goal = v(30 * s, 42 * s, 60 * s).multiplyScalar(mobile ? 1.6 : 1);
  target = v(
    book ? 0 : mobile ? 0 : -22 * s,
    book ? 0 : mobile ? 21 * s : 0,
    17 * s,
  );
  if (book) {
    const dist =
      e.model === 0
        ? Math.max(74, 35 / cam.aspect)
        : e.model === 1
          ? Math.max(26, 18 / cam.aspect)
          : Math.max(20, 12 / cam.aspect);
    target = v(0, 1, e.model === 0 ? 25 : e.model === 1 ? 7 : 5);
    goal = target.clone().add(v(0, dist * 0.94, dist * 0.34));
  }
  animate();
}
new ResizeObserver(() => {
  if (!e || !host.clientWidth) return;
  cam.aspect = host.clientWidth / host.clientHeight;
  cam.updateProjectionMatrix();
  renderer.setSize(host.clientWidth, host.clientHeight);
  if (current) preview(current);
  else overview();
}).observe(host);
function pos({ r, c }) {
  const seat = e.seats[ids[r * e.cols + c]];
  const x =
    c -
    (e.cols - 1) / 2 +
    (seat.block - (e.blocks.length - 1) / 2) * (e.model ? 1.25 : 1.6);
  if (e.model === 2) {
    const radius = 9 + r * 1.12,
      angle = (x * 0.88) / radius;
    return v(Math.sin(angle) * radius, r * 0.35, Math.cos(angle) * radius - 6);
  }
  return v(
    x * 0.85,
    r * (e.model === 1 ? 0.29 : 0.08),
    r * 1.15 + (e.model === 1 ? 6 : 2),
  );
}
export function preview(id) {
  yaw = 0;
  current = id;
  scene.children
    .filter((o) => o.userData.label)
    .forEach((o) => (o.visible = false));
  goal = e.model
    ? pos(e.seats[id]).add(v(0, 1.34, 0))
    : v(e.seats[id].x, 1.75, e.seats[id].z);
  const [w, h, z] = [
    [32, 14.72, -6.6],
    [18, 8.28, -6.7],
    [9, 4.14, -6.7],
  ][e.model];
  target = v(0, 1 + h / 2, z);
  // Project each corner at the actual eye position. Allow margin for controls.
  const forward = target.clone().sub(goal).normalize();
  const right = forward
    .clone()
    .cross(v(0, 1, 0))
    .normalize();
  const up = right.clone().cross(forward);
  let tan = 0;
  for (const x of [-w / 2, w / 2])
    for (const y of [1, 1 + h]) {
      const d = v(x, y, z).sub(goal),
        depth = d.dot(forward);
      tan = Math.max(
        tan,
        Math.abs(d.dot(right)) / (depth * cam.aspect),
        Math.abs(d.dot(up)) / depth,
      );
    }
  cam.fov = Math.min(
    135,
    Math.max(47, (2 * Math.atan(tan * 1.18) * 180) / Math.PI),
  );
  cam.updateProjectionMatrix();
  animate();
}
export function color(busy, picks) {
  if (!e.model) {
    zones.forEach((o) => {
      o.material.emissive.set(picks.includes(o.name) ? 0x645944 : 0x000000);
    });
    animate();
    return;
  }
  ids.forEach((id, i) =>
    chairs.setColorAt(
      i,
      new T.Color(
        picks.includes(id)
          ? "#caff55"
          : busy.has(id)
            ? "#353340"
            : ["#ffcf60", "#fd66ae", "#9974ff", "#51cfff"][
                ["VIP", "Premium", "Gold", "Standard"].indexOf(e.seats[id].tier)
              ],
      ),
    ),
  );
  chairs.instanceColor.needsUpdate = true;
  backs.instanceColor = chairs.instanceColor;
  animate();
}
export function build(event) {
  if (scene)
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
      o.dispose?.();
    });
  e = event;
  scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xffeeff, 0x653194, 2));
  let light = new T.DirectionalLight(0xffddee, 2);
  light.position.set(10, 30, -10);
  scene.add(light);
  function box(x, y, z, w, h, d, col, lit = false) {
    let o = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      lit
        ? new T.MeshBasicMaterial({ color: col })
        : new T.MeshStandardMaterial({ color: col }),
    );
    o.position.set(x, y, z);
    scene.add(o);
    return o;
  }
  const s = e.model ? 0.34 : 1,
    w = e.model === 1 ? 18 : e.model ? 9 : 32;
  box(0, -0.5, 15 * s, e.model ? 26 : 120, 0.8, 90 * s, 0x18142d);
  box(0, 0.45, -6, w, 1, 6, 0x443570);
  box(0, 1, -3, w, 0.1, 0.1, 0xc9aaff, true);
  box(
    0,
    1 + w * 0.23,
    -7,
    w,
    w * 0.46,
    0.5,
    e.model === 1 ? 0xe4deff : 0x301349,
    true,
  );
  if (e.model === 1) {
    // Procedural pre-show title card. No external artwork.
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 736;
    const ctx = canvas.getContext("2d");
    const sky = ctx.createLinearGradient(0, 0, 0, 736);
    ["#191a56", "#743b98", "#ed6788", "#ffbd8a"].forEach((c, i) =>
      sky.addColorStop(i / 3, c),
    );
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1600, 736);
    ctx.fillStyle = "#ffdfa5";
    ctx.beginPath();
    ctx.arc(800, 566, 116, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ["#71316a", "#3a245c", "#161533"][i];
      ctx.beginPath();
      ctx.moveTo(0, 736);
      for (let x = 0; x <= 1600; x += 8)
        ctx.lineTo(
          x,
          575 +
            i * 56 -
            0.00031 * (x - 800) ** 2 +
            24 * Math.sin(x * 0.017 + i * 9) +
            9 * Math.sin(x * 0.061),
        );
      ctx.lineTo(1600, 736);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText("S E A T V E R S E    /    C I N E M A", 800, 156);
    ctx.font = "bold 91px sans-serif";
    ctx.fillText(e.title, 800, 315, 1390);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const screen = new T.Mesh(
      new T.PlaneGeometry(18, 8.28),
      new T.MeshBasicMaterial({ map: texture }),
    );
    screen.position.set(0, 5.14, -6.73);
    scene.add(screen);
  }
  if (e.model === 2) {
    box(0, 1.8, -4, 0.06, 1.6, 0.06, 0xeeeeee);
    box(0, 2.6, -4, 0.24, 0.15, 0.16, 0xffca73, true);
  }
  if (!e.model) {
    for (let i = -15; i <= 15; i++)
      box(
        i,
        6,
        -6.6,
        0.7,
        3 + Math.cos(i * 0.6) * 2,
        0.1,
        i % 2 ? 0xff50ae : 0x9b68ff,
        true,
      );
    for (let x = -16; x <= 16; x += 4) {
      let beam = new T.Mesh(
        new T.ConeGeometry(4, 26, 24, 1, true),
        new T.MeshBasicMaterial({
          color: 0xb490ff,
          transparent: true,
          opacity: 0.13,
          side: T.DoubleSide,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      beam.position.set(x * 1.35, 13, -5);
      beam.rotation.z = Math.PI - x * 0.04;
      scene.add(beam);
      box(x, 1.2, -5, 1, 0.3, 1, 0xffffff, true);
    }
    for (let j = 0; j < 3; j++) {
      let ring = new T.Mesh(
        new T.TorusGeometry(63, 0.18, 6, 130, 2.46),
        new T.MeshBasicMaterial({ color: j === 1 ? 0xff509d : 0x9977ff }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = 0.34;
      ring.position.set(0, 16 + j, -10);
      scene.add(ring);
    }
  }
  zones = [];
  if (!e.model) {
    for (const [name, t] of Object.entries(e.seats)) {
      const o = box(t.x, 0.03, t.z, t.w, 0.18, t.d, t.color);
      o.name = name;
      zones.push(o);
      const pts = [];
      for (let i = 0; i < Math.floor(t.w * t.d * 0.76); i++) {
        const a = (i * 0.754877666) % 1,
          b = (i * 0.56984029) % 1;
        pts.push(
          t.x + (a - 0.5) * t.w,
          0.55 + (i % 5) * 0.14,
          t.z + (b - 0.5) * t.d,
        );
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
      scene.add(
        new T.Points(g, new T.PointsMaterial({ color: 0xfff4da, size: 0.19 })),
      );
      const cv = document.createElement("canvas");
      cv.width = 768;
      cv.height = 144;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#15152bed";
      ctx.fillRect(0, 0, 768, 144);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 74px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(name.toUpperCase(), 384, 100);
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      const label = new T.Mesh(
        new T.PlaneGeometry(12, 2.25),
        new T.MeshBasicMaterial({ map: tex, transparent: true }),
      );
      label.userData.label = true;
      label.rotation.x = -Math.PI / 2;
      label.position.set(t.x, 1.25, t.z);
      scene.add(label);
    }
    cam.position.set(0, 64, 96);
    overview();
    return;
  }
  ids = Object.keys(e.seats).sort(
    (a, b) => e.seats[a].r - e.seats[b].r || e.seats[a].c - e.seats[b].c,
  );
  if (e.model) {
    for (let row = 0; row < e.rows; row++) {
      let p = pos({ r: row, c: 0 });
      if (e.model === 2) {
        const radius = 9 + row * 1.12;
        const arc = 6.55 / radius;
        for (let j = 0; j < 32; j++) {
          const a = arc * ((j + 0.5) / 16 - 1);
          const step = box(
            Math.sin(a) * radius,
            p.y - 0.19,
            Math.cos(a) * radius - 6,
            0.46,
            0.37,
            1.15,
            0x332339,
          );
          step.rotation.y = a;
        }
        continue;
      }
      box(0, p.y - 0.17, p.z, 26, 0.32, 1.14, 0x242037);
      box(0, p.y - 0.03, p.z - 0.55, 26, 0.04, 0.03, 0x846ae8, true);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++)
        box(
          side * (w / 2 + 0.35 + i * 0.21),
          3.7,
          -6.45,
          0.18,
          7,
          0.42,
          i % 2 ? 0x82224c : 0x511235,
        );
      for (let i = 0; i < 7; i++)
        box(side * 12.75, 3.1, -5 + i * 3, 0.08, 4, 0.12, 0xd65a83, true);
    }
  }
  chairs = new T.InstancedMesh(
    new T.BoxGeometry(0.71, 0.21, 0.66),
    new T.MeshStandardMaterial(),
    ids.length,
  );
  backs = new T.InstancedMesh(
    new T.BoxGeometry(0.7, 0.7, 0.15),
    new T.MeshStandardMaterial(),
    ids.length,
  );
  ids.forEach((id, i) => {
    const p = pos(e.seats[id]),
      angle = e.model === 2 ? Math.atan2(p.x, p.z + 6) : 0;
    const m = new T.Matrix4().makeRotationY(angle);
    chairs.setMatrixAt(i, m.setPosition(p.x, p.y + 0.42, p.z));
    backs.setMatrixAt(
      i,
      m.setPosition(
        p.x + Math.sin(angle) * 0.29,
        p.y + 0.72,
        p.z + Math.cos(angle) * 0.29,
      ),
    );
  });
  scene.add(backs);
  scene.add(chairs);
  cam.position.set(0, 64, 96);
  overview();
  color(new Set(), []);
}
renderer.domElement.onclick = (ev) => {
  if (current || !document.body.classList.contains("viewing")) return;
  let b = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(
    {
      x: (2 * (ev.clientX - b.left)) / b.width - 1,
      y: 1 - (2 * (ev.clientY - b.top)) / b.height,
    },
    cam,
  );
  if (!e.model) {
    const h = ray.intersectObjects(zones)[0];
    if (h) window.selectZone(h.object.name);
    return;
  }
  let hit = ray.intersectObjects([chairs, backs])[0];
  if (hit) window.pick(ids[hit.instanceId]);
};
let hoverFrame;
renderer.domElement.addEventListener("pointermove", (ev) => {
  if (current || !document.body.classList.contains("viewing") || hoverFrame)
    return;
  hoverFrame = requestAnimationFrame(() => {
    hoverFrame = 0;
    const b = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: (2 * (ev.clientX - b.left)) / b.width - 1,
        y: 1 - (2 * (ev.clientY - b.top)) / b.height,
      },
      cam,
    );
    if (!e.model || current) return;
    const hit = ray.intersectObjects([chairs, backs])[0];
    renderer.domElement.style.cursor = hit ? "pointer" : "default";
    window.hint(hit ? ids[hit.instanceId] : null);
  });
});

let pressed = null,
  yaw = 0;
renderer.domElement.style.touchAction = "pan-y";
renderer.domElement.onpointerdown = (ev) => {
  if (current) {
    pressed = ev.clientX;
    renderer.domElement.setPointerCapture(ev.pointerId);
  }
};
renderer.domElement.onpointermove = (ev) => {
  if (current && pressed !== null) {
    const change = (ev.clientX - pressed) * 0.008;
    pressed = ev.clientX;
    yaw += change;
    target
      .sub(goal)
      .applyAxisAngle(v(0, 1, 0), change)
      .add(goal);
    animate();
  }
};
renderer.domElement.onpointercancel = renderer.domElement.onpointerup = () => {
  pressed = null;
};
export function lens(factor) {
  cam.zoom = factor;
  cam.updateProjectionMatrix();
  animate();
}
