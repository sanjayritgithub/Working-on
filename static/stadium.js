import { size, surface } from "./surfaces.js";
import {viewer,glow} from "./viewer.js";
import * as T from "./three.module.min.js";
function renderer() {
  try {
    return new T.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return {
      fallback: true,
      domElement: document.createElement("canvas"),
      setSize() {},
      setPixelRatio() {},
      render() {},
    };
  }
}
const $ = (id) => document.getElementById(id),
  host = $("scene"),
  ren = renderer(),
  cam = new T.PerspectiveCamera(49, 1, 0.1, 800),
  v = (...a) => new T.Vector3(...a);
host.append(ren.domElement);
ren.setPixelRatio(Math.min(devicePixelRatio, innerWidth<760?1:1.5));
let chairBack,
  chairMesh,
  closeView = false,
  zoom = 0.5,
  tapAdds = true;
const ray = new T.Raycaster();
let roof = [],
  reveal = 1,
  roofGoal = 0,
  tour = false,
  crowd = null;
let flat = !!ren.fallback||localStorage.svLite7==="1",
  day = false,
  az = 0,
  paidSeats = new Set(), tempSeats = new Set(), held = new Set(),
  cart = [];
const show = Number(new URLSearchParams(location.search).get("id"));
const fixture = await (await fetch("/fixture/" + show)).json();
let stadiumPricing=(await (await fetch("/discover/options")).json()).pricing;
const inventory=fixture.prices;
const seatsOutside=new Set();
for(let t=0;t<3;t++)for(let i=0;i<16;i++)for(let j=0;j<8;j++)for(let k=0;k<12;k++){
  const key=seatKey(t,i,j,k);
  if(!Object.hasOwn(inventory,key)){held.add(key);seatsOutside.add(key)}
}
let discount7=0, pending7=false, key7='',timer7,clock7,chain7=Promise.resolve(),sequence7=0,ready7=false;
const venue=fixture.geometry || (await (await fetch("/static/venues.json")).json())[fixture.venue] || {};
let s,
  sport = fixture.model - 3,
  tier = 0,
  sector = 0,
  r = 3,
  n = 6,
  saved = [],
  labels = [],
  pov = false,
  goal,
  aim,
  look = v(),
  frame,
  rx,
  rz;
const sports = [
    "Cricket",
    "Basketball",
    "Football",
    "Kabaddi",
    "Badminton",
    "Tennis",
  ],
  venues = ["Garden City Oval", "Metro Arena", "South End Stadium"],
  sides = ["East", "South", "West", "North"];
const number = (i = sector) => 100 * (tier + 1) + i + 1;
function seat(i, j, k, t) {
  const a = ((i + (k - 5.5) / 13) * Math.PI) / 8;
  return v(
    (rx + t * 10 + j * (venue.depth??.91)) * Math.cos(a),
    1.8 + t * 6 + j * (venue.rise??.48),
    (rz + t * 10 + j * (venue.depth??.91)) * Math.sin(a),
  );
}
function box(x, y, z, w, h, d, color) {
  const mesh = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color }),
  );
  mesh.position.set(x, y, z);
  s.add(mesh);
  return mesh;
}
function circle(x, z, a, b, y = 0.08) {
  const geom = new T.BufferGeometry().setFromPoints(
    Array.from({ length: 129 }, (_, i) =>
      v(
        x + a * Math.cos((i * Math.PI) / 64),
        y,
        z + b * Math.sin((i * Math.PI) / 64),
      ),
    ),
  );
  s.add(new T.Line(geom, new T.LineBasicMaterial({ color: 0xffffff })));
}
function field() {
  if(sport===2) return pitch();
  const white = 0xf7f8ed;
  if (sport >= 6) return surface(sport - 6, box, circle);
  if (sport >= 3) {
    const [w, d] =
      sport === 3 ? [13, 10] : sport === 4 ? [13.4, 6.1] : [23.77, 10.97];
    box(0, -0.08, 0, w, 0.16, d, [0x7549b5, 0x118579, 0x287bcd][sport - 3]);
    for (const sign of [-1, 1]) {
      box((sign * w) / 2, 0.04, 0, 0.075, 0.05, d, white);
      box(0, 0.04, (sign * d) / 2, w, 0.05, 0.075, white);
      box(sign * w * 0.27, 0.04, 0, 0.07, 0.05, d, white);
      if (sport !== 3) {
        box(0, 0.04, sign * d * 0.39, w, 0.04, 0.06, white);
        box(0, 0.7, (sign * d) / 2, 0.08, 1.4, 0.08, white);
      }
    }
    box(0, 0.04, 0, 0.08, 0.04, d, white);
    if (sport !== 3) {
      for (let j = 0; j < 12; j++) box(0, j * 0.1, 0, 0.03, 0.016, d, 0x15202a);
      box(0, 1.2, 0, 0.06, 0.08, d, white);
    }
    return;
  }
  if (!sport) {
    const grass = new T.Mesh(
      new T.CircleGeometry(1, 128),
      new T.MeshBasicMaterial({ color: 0x27895b }),
    );
    grass.rotation.x = -Math.PI / 2;
    grass.scale.set(45, 37, 1);
    s.add(grass);
    circle(0, 0, 43, 35);
    circle(0, 0, 21, 17);
    box(0, 0.04, 0, 16, 0.04, 2.6, 0xe7ba77);
    for (const sign of [-1, 1]) {
      box(sign * 6, 0.1, 0, 0.12, 0.04, 4, white);
      for (let i = -1; i <= 1; i++)
        box(sign * 7, 0.45, i * 0.19, 0.08, 0.8, 0.08, white);
    }
  } else {
    const court = sport === 1,
      w = court ? 28 : 78,
      d = court ? 15 : 49;
    for (let j = 0; j < 16; j++)
      box(
        ((j - 7.5) * w) / 16,
        -0.12,
        0,
        w / 16,
        0.24,
        d,
        court ? (j % 2 ? 0xe0a76b : 0xedb97f) : j % 2 ? 0x268b57 : 0x33965e,
      );
    circle(0, 0, d * 0.13, d * 0.13);
    for (let i = -1; i <= 1; i++)
      box((i * w) / 2, 0.04, 0, 0.095, 0.04, d, white);
    for (let i of [-1, 1]) {
      box(0, 0.04, (i * d) / 2, w, 0.04, 0.1, white);
      const x = i * (w / 2 - w * 0.16);
      for (let m of [-1, 1])
        box(i * w * 0.42, 0.04, m * d * 0.23, w * 0.16, 0.07, 0.1, white);
      box(x, 0.04, 0, 0.1, 0.06, d * 0.46, white);
      if (court) {
        box(i * 12.6, 3.3, 0, 0.1, 1.1, 1.9, white);
        box(i * 13.5, 1.65, 0, 0.18, 3.3, 0.18, 0x314872);
        circle(i * 12.2, 0, 0.3, 0.3, 3);
        circle(i * 8, 0, 1.9, 1.9);
      } else {
        for (const z of [-3, 3]) box(i * 39, 1.2, z, 0.15, 2.4, 0.15, white);
        box(i * 39, 2.4, 0, 0.15, 0.15, 6, white);
      }
    }
  }
}
let board=null;
function upgrades(){
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=200;
 const paint=canvas.getContext('2d'),screen=new T.CanvasTexture(canvas);screen.colorSpace=T.SRGBColorSpace;
 board=()=>{
   paint.fillStyle='#091321';paint.fillRect(0,0,768,200);paint.textAlign='center';
   paint.font='bold 45px sans-serif';paint.fillStyle='#f4f8ff';paint.fillText(fixture.title,384,83,734);
   paint.font='32px monospace';paint.fillStyle='#63ebc2';
   paint.fillText('PREVIEW   •   '+new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST',384,151);
   screen.needsUpdate=true;
 };
 board();
 for(const sign of [-1,1]){
   const panel=new T.Mesh(new T.PlaneGeometry(22,5.73),new T.MeshBasicMaterial({map:screen}));
   panel.position.set(0,23,sign*(rz+22));panel.lookAt(0,8,0);s.add(panel);
   for(let i=-2;i<=2;i++){
      box(sign*(rx+28),18,i*5.3,4,3.2,5,0x28364d);
      box(sign*(rx+25.95),18,i*5.3,.11,2.3,4.7,day?0x608ca0:0xe1ae6c);
   }
   for(const z of [-1,1]){
     const x=sign*(rx+20)*.78,q=z*(rz+20)*.78;
     box(x,15,q,.55,30,.55,0x606875);
     const lamp=box(x,30,q,8,3,.45,0xe6eeff);
     lamp.lookAt(0,0,0);lamp.material.emissive.set(day?0x666666:0xffffff);
   }
 }
 if(sport===0){
   const path=new T.CatmullRomCurve3(Array.from({length:96},(_,i)=>v(43*Math.cos(i*Math.PI/48),.11,35*Math.sin(i*Math.PI/48))),true);
   s.add(new T.Mesh(new T.TubeGeometry(path,160,.085,6,true),new T.MeshStandardMaterial({color:0xffe499})));
 }
 if(sport<=2){
   const tile=document.createElement('canvas');tile.width=tile.height=256;
   const ctx=tile.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,256,256);
   for(let i=0;i<16000;i++){
     ctx.fillStyle='rgba(26,19,4,'+Math.random()*.24+')';
     ctx.fillRect(Math.random()*256,Math.random()*256,sport===1?18:1,sport===1?1:3);
   }
   const grain=new T.CanvasTexture(tile);grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(2,7);
   s.traverse(obj=>{
     const p=obj.geometry?.parameters;
     if(obj.geometry?.type==='CircleGeometry'||(p?.depth>=14&&p.height<.4&&p.width>1)){
       obj.material.map=grain;obj.material.needsUpdate=true;
     }
   });
 }
}
function build() {
  roof = [];
  if (s)
    s.traverse((o) => {
      o.dispose?.();
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
    });
  s = new T.Scene();
  if(!day) s.background=new T.Color(0x111d38);
  if (day) s.background = new T.Color(0x97c9ee);
  s.add(new T.HemisphereLight(0xffffff, 0x9185c9, 2));
  let sun = new T.DirectionalLight(0xffefd9, 2);
  sun.position.set(20, 85, 15);
  s.add(sun);
  [rx, rz] = [
    [49, 41],
    [21, 15],
    [77, 55],
    [16, 13],
    [17, 12],
    [20, 14],
    ...size,
  ][sport];
  if(venue.radius)[rx,rz]=venue.radius;
  box(0, -0.65, 0, 2 * rx + 6, 1, 2 * rz + 6, 0x222c40);
  field();
  upgrades();
  if(sport===2) terraces();
  // Exterior shell, radial canopy, access concourse and surrounding city.
  const count = 96;
  const rim = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: 0x46516d }),
    count,
  );
  const buildings = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshStandardMaterial({ color: day ? 0xc2c7d0 : 0x263249 }),
    count,
  );
  const dots = [];
  for (let l = 0; l < count; l++) {
    const a = (l * 2 * Math.PI) / count,
      x = Math.cos(a),
      z = Math.sin(a),
      w = (Math.hypot((rx + 30) * z, (rz + 30) * x) * 2 * Math.PI) / count;
    const rot = Math.atan2(x, z);
    rim.setMatrixAt(
      l,
      new T.Matrix4()
        .makeRotationY(rot)
        .scale(v(w, 17, 1.6))
        .setPosition((rx + 30) * x, 7, (rz + 30) * z),
    );
    const dist = 53 + (l % 7) * 5,
      h = 4 + ((l * 13) % 21);
    buildings.setMatrixAt(
      l,
      new T.Matrix4()
        .makeRotationY(rot)
        .scale(v(5, h, 7))
        .setPosition((rx + dist) * x, h / 2 - 2, (rz + dist) * z),
    );
    if (l % 3 === 0) {
      const panel = box(
        (rx + 24) * x,
        18,
        (rz + 24) * z,
        w * 2.95,
        0.55,
        15,
        0xb5cadc,
      );
      panel.rotation.y = rot;
      panel.material.transparent = true;
      panel.material.opacity = reveal;
      roof.push(panel);
      const lamp = box(
        (rx + 29) * x,
        17,
        (rz + 29) * z,
        w * 2.5,
        0.4,
        0.4,
        0xffffff,
      );
      lamp.rotation.y = rot;
      lamp.material.emissive.set(0xb6dfff);
    }
    for (let d = 0; d < 16; d++) {
      const b = a + d * 0.004;
      dots.push(
        Math.cos(b) * (rx + 32 + (l % 3)),
        0.4,
        Math.sin(b) * (rz + 32 + (l % 3)),
      );
    }
  }
  s.add(rim, buildings);
  box(0, -2, 0, 380, 1, 380, day ? 0x728a7e : 0x101724);
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(dots, 3));
  crowd = new T.Points(g, new T.PointsMaterial({ color: 0xffda86, size: 0.4 }));
  s.add(crowd);
  const chairs = new T.InstancedMesh(
    new T.BoxGeometry(1, 0.24, 0.69),
    new T.MeshStandardMaterial(),
    4608,
  );
  chairBack = new T.InstancedMesh(
    new T.BoxGeometry(0.98, 0.65, 0.13),
    new T.MeshStandardMaterial(),
    4608,
  );
  let idx = 0;
  for (let t = 0; t < 3; t++)
    for (let i = 0; i < 16; i++) {
      let pos = seat(i, 3.5, 5.5, t),
        a = (i * Math.PI) / 8;
      let width =
        Math.hypot(
          (rx + t * 10 + 3) * Math.sin(a),
          (rz + t * 10 + 3) * Math.cos(a),
        ) * 0.36;
      let base = box(pos.x, t * 6 + .55, pos.z, width, 1, 7.7, 0x222a40);
      base.rotation.y = Math.PI / 2 - a;
      for (let j = 0; j < 8; j++)
        for (let k = 0; k < 12; k++) {
          let p = seat(i, j, k, t),
            m = new T.Matrix4()
              .makeRotationY(Math.PI / 2 - a)
              .scale(v(width / 14, 1, 1));
          if(seatsOutside.has(seatKey(t,i,j,k)))m.makeScale(0,0,0);
          chairs.setMatrixAt(idx, m.setPosition(p.x, p.y - 0.12, p.z));
          chairBack.setMatrixAt(
            idx,
            m.setPosition(
              p.x + 0.29 * Math.cos(a),
              p.y + 0.2,
              p.z + 0.29 * Math.sin(a),
            ),
          );
          let color = new T.Color(
            [0xff627a, 0x65dbc6, 0xffad60, 0x659eff][
              Math.floor(((i + 2) % 16) / 4)
            ],
          );
          if (t !== tier) color.multiplyScalar(0.24);
          else if (i === sector) color.set(0xffe59a);
          const key = seatKey(t, i, j, k);
          if (held.has(key)) color.set(paidSeats.has(key)?0xe44066:tempSeats.has(key)?0xffae42:0x353848);
          if (cart.includes(key)) color.set(0x58ffbc);
          if (
            !held.has(key) &&
            !cart.includes(key) &&
            t === tier &&
            i === sector &&
            r === j &&
            n === k
          )
            color.set(0xffffff);
          chairs.setColorAt(idx++, color);
        }
    }
  chairBack.instanceColor = chairs.instanceColor;
  chairMesh = chairs;


  s.add(chairs, chairBack);

  if (venue.glb) {

    loadVenue(s);
  }


}
const seatTags = Array.from({ length: 96 }, (_, index) => {
  const tag = document.createElement("span");
  tag.className = "seatNumber";
  tag.textContent =
    String.fromCharCode(65 + Math.floor(index / 12)) + ((index % 12) + 1);
  tag.hidden = true;
  tag.onclick=()=>{const row=Math.floor(index/12),col=index%12;chooseSeat(tier,sector,row,col)};

  host.append(tag);
  return tag;
});
let lastFrame = 0;
setInterval(()=>{if(!document.hidden&&!flat&&board&&!matchMedia("(prefers-reduced-motion: reduce)").matches){board();tick()}},1000);
function tick() {
  cancelAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.max(12, Math.min(200, now - lastFrame));
  lastFrame = now;
  const k = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1-Math.exp(-dt/112);
  reveal += (roofGoal - reveal) * k;
  roof.forEach((p) => {
    p.visible = reveal > 0.015;
    p.material.opacity = reveal * 0.93;
  });
  cam.position.lerp(goal, k);
  look.lerp(aim, k);
  cam.lookAt(look);


  ren.render(s, cam);

  if (sportTools && pov) {

    const a = sport === 2
      ? 52.5
      : rx * 0.72;

    const b = sport === 2
      ? 34
      : rz * 0.7;


    let visible = 0;


    for (let i = 0; i < 20; i++) {

      for (let j = 0; j < 10; j++) {

        const point = v(

          a * (
            (i + 0.5) / 10 - 1
          ),

          0,

          b * (
            (j + 0.5) / 5 - 1
          )

        ).project(cam);


        if (

          Math.max(

            Math.abs(point.x),

            Math.abs(point.y),

            Math.abs(point.z)

          ) <= 1

        ) {

          visible++;
        }
      }
    }


    sportTools.note.textContent =

      visible / 2 +

      "% field in frame · est.";
  }


  const showTags =
    closeView &&
    !flat &&
    !pov &&
    !tour &&
    cam.position.distanceTo(goal) < 0.3 &&
    zoom >= 1;
  seatTags.forEach((tag, index) => {
    tag.hidden = !showTags;
    if (!showTags) return;
    const row = Math.floor(index / 12),
      col = index % 12;
    const pt = seat(sector, row, col, tier).project(cam);
    tag.dataset.key=seatKey(tier,sector,row,col);
    tag.style.left = (pt.x + 1) * 50 + "%";
    tag.style.top = (1 - pt.y) * 50 + "%";
    tag.style.color = held.has(seatKey(tier, sector, row, col))
      ? "white"
      : "#23142f";
  });
  labels.forEach((b, i) => {
    let p = seat(i, 4, 5.5, tier).project(cam);
    b.style.left = (p.x + 1) * 50 + "%";
    b.style.top = (1 - p.y) * 50 + "%";
    b.hidden = closeView || tour || pov || cam.position.y < goal.y * 0.97;
  });
  if (
    Math.abs(roofGoal - reveal) > 0.02 ||
    cam.position.distanceTo(goal) + look.distanceTo(aim) > 0.01
  )
    frame = requestAnimationFrame(tick);
}




function camera() {

  sportTools?.refresh();



  clearTimeout(fieldTimer);

  $("prevBlock").disabled = flat;

  $("nextBlock").disabled = flat;


  lastFrame = performance.now()-16;
  goal = pov
    ? seat(sector, r, n, tier).add(v(0, 1.05, 0))
    : v(0, Math.max((rx + 34) / cam.aspect, rz + 34) * 2.35, 1);
  aim = v(0, 0, 0);
  const sectionMode = closeView && !pov && !tour && !flat;
  const activeZoom = pov || sectionMode ? zoom : 1;
  cam.zoom = activeZoom;
  if (pov)
    cam.fov =
      (2 *
        Math.atan(Math.tan((35 * Math.PI) / 180) / Math.min(1.5, cam.aspect)) *
        180) /
      Math.PI;
  else cam.fov = 49;
  cam.updateProjectionMatrix();
  if (sectionMode) {
    aim = seat(sector, 3.5, 5.5, tier);
    const a = (sector * Math.PI) / 8,
      span =
        Math.hypot(
          (rx + tier * 10 + 3) * Math.sin(a),
          (rz + tier * 10 + 3) * Math.cos(a),
        ) * 0.4;
    const d = Math.max(10, span / cam.aspect) * 1.32;
    goal = aim
      .clone()
      .add(v(-Math.cos(a) * d * 0.36, d, -Math.sin(a) * d * 0.36));
  }
  $("lens").hidden = flat || tour;
  $("lens").style.display = flat || tour ? "none" : "flex";
  document
    .querySelectorAll("[data-zoom]")
    .forEach((b) => b.classList.toggle("on", +b.dataset.zoom === activeZoom));
  for (let id of ["wide", "eye", "closeup"])
    $(id).classList.toggle(
      "on",
      !flat &&
        !tour &&
        (id === "eye" ? pov : id === "wide" ? !pov && !closeView : sectionMode),
    );
  $("instruction").textContent = flat
    ? "Choose a section and use the row selector."
    : tour
      ? "Open the roof to explore the stands."
      : pov
        ? "Drag to look around. Choose Section to try a different seat."
        : sectionMode
          ? "Tap a chair to " +
            (tapAdds ? "add it. Choose Seat view to look around." : "preview without adding.")
          : "Choose a numbered section or tap a visible 3D seat.";
  $("quickAdd").textContent =
    (cart.includes(seatKey()) ? "Remove " : "Add ") + seatKey();
  $("quickAdd").disabled = held.has(seatKey());
  $("quickHold").disabled = !cart.length||pending7||!ready7;
  for (let id of ["eye", "closeup", "wide", "reverse", "intent"])
    $(id).disabled = flat;
  if (pov && az) {
    const dir = aim
      .clone()
      .sub(goal)
      .applyAxisAngle(v(0, 1, 0), az);
    aim = goal.clone().add(dir);
  }
  if (pov) aim.y += tilt * goal.length();
  if (flat) {
    $("status").textContent = "Choose a section, row and seat";
    return;
  }
  if (tour) {
    goal = v(rx + 62, rz + 42, rz + 63);
    aim = v(0, 5, 0);
  }
  roofGoal = tour ? 1 : 0;
  $("tour").textContent = tour ? "Open roof" : "Exterior";
  $("status").textContent = tour
    ? "Exterior · Tap Open roof to explore the stands"
    : pov
      ? "Simulated view · " +
        number() +
        " / " +
        String.fromCharCode(65 + r) +
        (n + 1) +
        " · Select another seat to move"
      : "Select a numbered section to explore its seats";
  if (sectionMode)
    $("status").textContent =
      "Section " + number() + " · " + (tapAdds ? "Tap to add" : "Preview only");
  tick();
}
function tabs(id, list, active, fn) {
  $(id).replaceChildren(
    ...list.map((txt, i) => {
      let b = document.createElement("button");
      b.textContent = txt;
      b.className = i === active ? "on" : "";
      b.onclick = () => fn(i);
      return b;
    }),
  );
}
function update() {
  tour = false;
  $("name").textContent = fixture.title;
  $("sub").textContent =
    fixture.city + " / " + fixture.venue + " / " + fixture.when;
  $("guide").textContent =
    "Gate " +
    (venue.gates?.[Math.floor(sector/2)]??(1+Math.floor(sector/2))) +
    " · " +
    sides[Math.floor(((sector + 2) % 16) / 4)] +
    " stand · " +
    ["Lower", "Middle", "Upper"][tier] +
    " tier";
  $("sports").textContent = fixture.kind + " • DEMO";
  az = tilt = 0;
  tabs("rings", ["Lower", "Middle", "Upper"], tier, (i) => {
    closeView = false;
    tier = i;
    pov = false;
    update();
  });
  $("section").textContent =
    sides[Math.floor(((sector + 2) % 16) / 4)] + " stand";
  $("blocks").innerHTML = Array.from(
    { length: 16 },
    (_, i) => "<option>Section " + number(i) + "</option>",
  ).join("");
  $("blocks").selectedIndex = sector;
  $("blocks").onchange = () => {
    closeView = true;
    zoom = 1;
    sector = $("blocks").selectedIndex;
    pov = false;
    update();
  };
  $("row").selectedIndex = r;
  tabs(
    "seats",
    Array.from({ length: 12 }, (_, i) => i + 1),
    n,
    (i) => {
      chooseSeat(tier,sector,r,i);
    },
  );
  $("price").textContent =
    String.fromCharCode(65 + r) +
    (n + 1) +
    "  ·  ₹" +
    cost(seatKey()).toLocaleString(
      "en-IN",
    );
  tabs(
    "choices",
    saved.map(
      ([t, i, j, k]) =>
        (t + 1) * 100 + i + 1 + " / " + String.fromCharCode(65 + j) + (k + 1),
    ),
    -1,
    (i) => {
      [tier, sector, r, n] = saved[i];
      pov = true;
      update();
    },
  );
  labels.forEach((b) => b.remove());
  labels = Array.from({ length: 16 }, (_, i) => {
    let b = document.createElement("button");
    b.textContent = number(i);
    b.className = i === sector ? "on" : "";
    b.onclick = () => {
      closeView = true;
      zoom = 1;
      pov = false;
      sector = i;
      update();
    };
    host.append(b);
    return b;
  });
  host.classList.toggle("flat", flat);
  if (flat) {
    seatTags.forEach((t) => (t.hidden = true));
    cancelAnimationFrame(frame);
    labels.forEach((b, i) => {
      const a = (i * Math.PI) / 8;
      b.style.left = 50 + 38 * Math.cos(a) + "%";
      b.style.top = 50 + 38 * Math.sin(a) + "%";
    });
  } else build();
  camera();
  mark();
}
$("row").innerHTML = [..."ABCDEFGH"]
  .map((a) => "<option>" + a + "</option>")
  .join("");
$("row").onchange = () => {
  r = $("row").selectedIndex;
  update();
};
$("tour").onclick = () => {
  closeView = false;
  tour = !tour;
  pov = false;
  camera();
};
$("go").onclick = () => {
  tour = false;
  pov = true;
  zoom = 0.5;
  camera();
  host.scrollIntoView({ block: "nearest" });
};
$("back").onclick = () => {
  closeView = false;
  tour = false;
  pov = false;
  camera();
};
$("save").onclick = () => {
  let a = [tier, sector, r, n];
  capture(a);
  saved = [a, ...saved.filter((b) => b.join() != a.join())].slice(0, 3);
  update();
};
function resize() {
  cam.aspect = host.clientWidth / host.clientHeight;
  cam.updateProjectionMatrix();
  ren.setSize(host.clientWidth, host.clientHeight);
}
function seatKey(t = tier, i = sector, j = r, k = n) {
  return 100 * (t + 1) + i + 1 + "-" + String.fromCharCode(65 + j) + (k + 1);
}
function cost(key) {
  return Object.hasOwn(inventory,key)?Math.floor(inventory[key]*(100-discount7)/100)+stadiumPricing.fee+stadiumPricing.tax:0;
}
function protect7(){
  const seats=[...cart],key=seats.join(',');
  if(key===key7||pending7)return;
  key7=key;
  clearTimeout(timer7);clearInterval(clock7);
  const status=$('lease7');
  status.textContent=key?'Checking availability…':'';
  timer7=setTimeout(()=>{
    chain7=chain7.then(async()=>{
      if(key!==key7||pending7)return;
      const start=Date.now();
      try{
        const result=await api('preview',{seats});
        if(!key||key!==key7)return;
        clearInterval(clock7);
        const tick=()=>{
          const left=Math.ceil((start+result.seconds*1000-Date.now())/1000);
          status.textContent=left>0?'Protected · '+left+'s':'Protection ended. Hold to recheck seats.';
          if(left<=0)clearInterval(clock7);
        };
        clock7=setInterval(tick,1000);tick();
      }catch{
        if(key!==key7)return;
        status.textContent='Selection unprotected. Hold to confirm.';
        await sync().catch(()=>{});
      }
    });
  },180);
}
function mark() {
  protect7();
  $('price').textContent=seatsOutside.has(seatKey())?'Not offered':seatKey()+' · ₹'+cost(seatKey());
  Array.from($("seats").children).forEach((b, k) => {
    const key = seatKey(tier, sector, r, k);
    b.disabled = held.has(key);
    b.classList.toggle("sold", b.disabled);
    b.classList.toggle("picked", cart.includes(key));
  });
  $("add").textContent = held.has(seatKey())
    ? "Taken"
    : cart.includes(seatKey())
      ? "Remove"
      : "Add seat";
  $("add").disabled = held.has(seatKey());
  $("basket").textContent = cart.length
    ? cart.join(", ") +
      " · ₹" +
      (
        cart.reduce((a, k) => a + cost(k), 0) +
        ($("parking").checked ? 150 : 0) +
        ($("snack").checked ? 220 : 0)
      ).toLocaleString("en-IN")
    : "No seats added";
  $("hold").disabled = !cart.length||pending7||!ready7;
  summary();
  $("quickHold").disabled = !cart.length||pending7||!ready7;
  $("cartList").replaceChildren(
    ...cart.map((key) => {
      const b = document.createElement("button");
      b.textContent = key + " ×";
      b.onclick = () => {
        cart = cart.filter((x) => x !== key);
        update();
      };
      return b;
    }),
  );
  $("flat").textContent = flat ? "3D venue" : "2D map";
  $("go").disabled = $("tour").disabled = $("night").disabled = flat;
}
$("parking").onchange = $("snack").onchange = mark;
$("flat").disabled = !!ren.fallback;
$("flat").onclick = () => {
  closeView = false;
  flat = !flat;
  pov = false;
  update();
};
$("night").onclick = () => {
  day = !day;
  $("night").textContent = day ? "Night" : "Daylight";
  update();
};
$("add").onclick = () => {
  let k = seatKey();
  if (cart.includes(k)) cart = cart.filter((x) => x !== k);
  else if (cart.length < 20) cart.push(k);
  else return ($("msg").textContent = "Maximum 20 seats");
  update();
};
function view(mode) {
  tour = false;
  closeView = mode === "section";
  pov = mode === "seat";
  az = 0;
  camera();
}
$("wide").onclick = () => view("stadium");
$("eye").onclick = () => {
  zoom = 0.5;
  view("seat");
};
$("closeup").onclick = () => {
  zoom = 1;
  view("section");
};
$("reverse").onclick = () => {
  sector = (sector + 8) % 16;
  pov = true;
  update();
};
$("intent").onclick = () => {
  tapAdds = !tapAdds;
  translate();
  camera();
};
$("quickAdd").onclick = () => $("add").click();
$("quickHold").onclick = () => $("hold").click();
document.querySelectorAll("[data-zoom]").forEach(
  (b) =>
    (b.onclick = () => {
      zoom = +b.dataset.zoom;
      if (!closeView && !pov) closeView = true;
      camera();
    }),
);
let startTap;
ren.domElement.addEventListener("pointerdown", (ev) => {
  startTap = [ev.clientX, ev.clientY];
});
ren.domElement.addEventListener("click", (ev) => {
  if (
    flat ||
    tour ||
    pov ||
    !chairMesh ||
    !startTap ||
    Math.hypot(ev.clientX - startTap[0], ev.clientY - startTap[1]) > 7
  )
    return;
  const rect = ren.domElement.getBoundingClientRect();
  ray.setFromCamera(
    {
      x: (2 * (ev.clientX - rect.left)) / rect.width - 1,
      y: 1 - (2 * (ev.clientY - rect.top)) / rect.height,
    },
    cam,
  );
  const hit = ray.intersectObjects([chairMesh, chairBack], false)[0];
  if (!hit) return;
  const ix = hit.instanceId;
  const t = Math.floor(ix / 1536),
    i = Math.floor(ix / 96) % 16,
    j = Math.floor(ix / 12) % 8,
    k = ix % 12;
  chooseSeat(t,i,j,k);
});
function chooseSeat(t,i,j,k){
  const key = seatKey(t, i, j, k);
  if (held.has(key)) {
    $("status").textContent = "Already reserved · " + key;
    return;
  }
  if (tapAdds && !cart.includes(key)) {
    if (cart.length >= 20) {
      $("status").textContent =
        "Twenty seats selected. Remove one or use Preview only.";
      return;
    }
  

  cart.push(key);

  requestAnimationFrame(() => {

    if (!flat) {

      glow(

        s,

        [seat(i, j, k, t)],

        tick
      );
    }
  });

  }

  tier = t;


  sector = i;
  r = j;
  n = k;
  zoom = 0.5;
  pov = !flat && (!tapAdds || $("autoEye").checked);
  if (!pov && !flat) { closeView=true; zoom=1 }
  update();
}
let down;
ren.domElement.onpointerdown = (ev) => {
  if (pov) {
    lastY=ev.clientY; down = ev.clientX;
    ren.domElement.setPointerCapture(ev.pointerId);
  }
};
ren.domElement.onpointermove = (ev) => {
  if (down != null && pov) {
    tilt=Math.max(-1,Math.min(1,tilt+(ev.clientY-lastY)*0.005)); lastY=ev.clientY;
    az += (ev.clientX - down) * 0.008;
    down = ev.clientX;
    camera();
  }
};
ren.domElement.onpointerup = ren.domElement.onpointercancel = () =>
  (down = null);
async function api(action, d = {}) {
  let res = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ show, ...d }),
  });
  let data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}


window.seatFeed = () => show;

window.seatRefresh = () => sync();

import("./feed.js");

async function sync() {

  if(pending7)return;
  const seq=++sequence7;
  const data = await api("state");
  if(seq!==sequence7||pending7)return;
  ready7=true;
  discount7=data.automatic||0;
  stadiumPricing=data.pricing;
  const changed = JSON.stringify([[...held].filter(k=>!seatsOutside.has(k)),[...paidSeats],[...tempSeats]]) !== JSON.stringify([data.busy,data.booked,data.held]);
  paidSeats = new Set(data.booked);
  tempSeats = new Set(data.held);
  held = new Set([...seatsOutside,...data.busy]);
  const removed=cart.filter(k=>held.has(k));
  if(removed.length){
    $('notice7').textContent='Unavailable · '+removed.join(', ')+'. Review alternatives below.';
    $('party').value=String(cart.length);
    suggest();
  }
  cart = cart.filter((k) => !held.has(k));
  if (changed) {
    if (!flat) build();
    camera();
    mark();
  } else mark();
}
$("hold").onclick = async () => {
  if(pending7||!cart.length||!ready7)return;
  pending7=true;
  ++sequence7;
  $("hold").disabled = $("quickHold").disabled = true;
  try {
    sessionStorage.partySize=$("friends").value==="1"?2:$("friends").value;
    const reservation=await api("hold", {
      seats: cart,quote:cart.reduce((total,key)=>total+cost(key),0),
      parking: $("parking").checked,
      snack: $("snack").checked, drinks:+$("juice").value,
    });
    try{localStorage.svResume=JSON.stringify({show,batch:reservation.batch})}catch{}
    location.assign("/static/checkout.html?show="+show+"&batch="+encodeURIComponent(reservation.batch));
  } catch (err) {
    pending7=false;
    $("notice7").textContent = err.message||'Check your connection and My tickets before retrying.';
    await sync().catch(()=>mark());
  }
};
setInterval(() => {
  if (!document.hidden) {
    sync().catch(()=>{$("notice7").textContent="Reconnecting to availability…"});
    api("queue").then((d) => {
      $("msg").textContent = d.position ? "Queue position " + d.position : "";
    });
  }
}, 5000);
let tilt=0,lastY=0;
function pitch(){
 const white=0xfffcf1;
 box(0,-.16,0,112,.29,74,0x206849);
 for(let i=0;i<18;i++)box((i-8.5)*105/18,-.05,0,105/18,.1,68,i%2?0x287d4b:0x359357);
 const line=(x,z,w,d)=>box(x,.033,z,w,.04,d,white);
 circle(0,0,9.15,9.15);line(0,0,.14,68);line(0,0,.4,.4);
 for(const u of [-1,1]){
  line(52.5*u,0,.12,68);line(0,34*u,105,.12);
  for(const [w,d] of [[16.5,40.32],[5.5,18.32]]){
   line(u*(52.5-w),0,.14,d);
   for(const z of [-1,1])line(u*(52.5-w/2),z*d/2,w,.14);
  }
  line(41.5*u,0,.3,.3);
  for(const z of [-1,1]){
   box(52.5*u,1.22,3.66*z,.13,2.44,.13,white);
   box(52.5*u,.85,34*z,.08,1.7,.08,white);
   box(52.5*u,1.5,34*z,.65,.39,.05,0xffa320);
  }
  box(52.5*u,2.44,0,.13,.13,7.45,white);
  const net=new T.Mesh(new T.PlaneGeometry(7.32,2.44,32,12),new T.MeshBasicMaterial({wireframe:true,color:white,transparent:true,opacity:.42,side:T.DoubleSide}));
  net.rotation.y=Math.PI/2;net.position.set(54.2*u,1.22,0);s.add(net);
  for(let j=0;j<11;j++){
   const x=u*[49,35,33,33,35,20,18,20,8,4,8][j],z=[0,-23,-8,8,23,-18,0,18,-24,0,24][j];
   box(x,1.09,z,.52,.78,.38,!j?0xffbf21:u>0?0xe93944:0x498bff);
   box(x,1.64,z,.32,.33,.32,0xbd855d);
   for(const k of [-1,1])box(x,.36,z+k*.13,.18,.72,.16,0x172036);
  }
 }
}
function terraces(){
 const steps=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color:0x394962}),384);
 let m=0;
 for(let t=0;t<3;t++)for(let i=0;i<16;i++)for(let j=0;j<8;j++){
  const a=i*Math.PI/8,p=seat(i,j,5.5,t),w=seat(i,j,0,t).distanceTo(seat(i,j,11,t))*1.1;
  steps.setMatrixAt(m++,new T.Matrix4().makeRotationY(Math.PI/2-a).scale(v(w,.52,1.08)).setPosition(p.x,p.y-.58,p.z));
 }
 s.add(steps);
}
const copy={
 wide:['Stadium','ಕ್ರೀಡಾಂಗಣ','स्टेडियम'],closeup:['Section','ವಿಭಾಗ','सेक्शन'],eye:['Seat view','ಆಸನದ ದೃಶ್ಯ','सीट का दृश्य'],
 reverse:['Opposite','ಎದುರು','सामने'],save:['Compare +','ಹೋಲಿಸಿ','तुलना करें'],findGroup:['Find together','ಒಟ್ಟಿಗೆ ಹುಡುಕಿ','साथ में खोजें'],
 hold:['Hold & review','ಕಾಯ್ದಿರಿಸಿ','सीट रोकें'],quickHold:['Hold & review','ಕಾಯ್ದಿರಿಸಿ','सीट रोकें'],
 accessibleLabel:['Step-free only','ಮೆಟ್ಟಿಲಿಲ್ಲದ ಪ್ರವೇಶ','बिना सीढ़ी'],budgetLabel:['Total budget ₹','ಒಟ್ಟು ಬಜೆಟ್ ₹','कुल बजट ₹'],
 partyLabel:['Seats','ಆಸನಗಳು','सीटें'],routeLabel:['Demo gate route','ಮಾದರಿ ಪ್ರವೇಶ ಮಾರ್ಗ','नमूना प्रवेश मार्ग'],
 splitLabel:['Split estimate','ವೆಚ್ಚ ಹಂಚಿಕೆ','हिस्सा'],theme:['Light / dark','ಬೆಳಕು / ಕತ್ತಲೆ','हल्का / गहरा'],
 addMode:['Tap to add','ಸೇರಿಸಿ','जोड़ें'],previewMode:['Preview only','ನೋಟ ಮಾತ್ರ','केवल देखें'],
 warning:['Possible rail obstruction','ತಡೆಗೋಡೆ ಇರಬಹುದು','रेलिंग से बाधा संभव'],clear:['No demo flag','ಮಾದರಿ ಎಚ್ಚರಿಕೆ ಇಲ್ಲ','कोई नमूना चेतावनी नहीं']
};
const tr=id=>copy[id][+$('lang').value];
function translate(){
 for(const id in copy) if($(id))$(id).textContent=tr(id);
 $('intent').textContent=tr(tapAdds?'addMode':'previewMode');
 localStorage.svLanguage=$('lang').value;
 document.documentElement.lang=['en','kn','hi'][+$('lang').value];
}
function setup(){
 document.querySelector('header').insertAdjacentHTML('beforeend','<div><select id="lang" aria-label="Language"><option value="0">English</option><option value="1">ಕನ್ನಡ</option><option value="2">हिन्दी</option></select> <button id="theme"></button></div>');
 $('steps').insertAdjacentHTML('afterend','<label><input id="autoEye" type="checkbox"> Open 0.5× after each pick</label>');
 $('guide').insertAdjacentHTML('afterend','<div id="metrics"></div><details open><summary id="routeLabel"></summary><div id="route"></div></details><div id="compare"></div>');
 $('section').insertAdjacentHTML('beforebegin',`<div class="finder">
 <label><span id="partyLabel"></span><select id="party"><option>1</option><option selected>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option><option>8</option><option>9</option><option>10</option><option>11</option><option>12</option><option>13</option><option>14</option><option>15</option><option>16</option><option>17</option><option>18</option><option>19</option><option>20</option></select></label>
 <label><span id="budgetLabel"></span><input type="number" min="1" value="5000" id="budget"></label>
 <label><input type="checkbox" id="access"><span id="accessibleLabel"></span></label>
 <button id="findGroup"></button><output id="match"></output></div>`);
 $('extras').insertAdjacentHTML('afterend','<div class="finder"><label>Juice ₹80 <select id="juice">'+[0,1,2,3,4,5,6].map(i=>'<option>'+i+'</option>').join('')+'</select></label><label><span id="splitLabel"></span><select id="friends">'+[1,2,3,4,5,6].map(i=>'<option>'+i+'</option>').join('')+'</select></label><output id="shares"></output></div>');
 $('juice').onchange=$('friends').onchange=mark;
 $('findGroup').onclick=suggest;
 for(const id of ['party','budget','access','juice','snack','parking'])$(id).addEventListener('input',()=>{$('match').textContent=''});
 $('metrics').setAttribute('aria-live','polite');
 $('lang').value=localStorage.svLanguage||'0';
 $('lang').onchange=()=>{translate();mark()};
 $('theme').onclick=()=>{localStorage.svLight=document.body.classList.toggle('light')?'1':'0'};
 document.body.classList.toggle('light',localStorage.svLight==='1');
 translate();
}
const stepFree=(t,j)=>venue.stepFreeRows?.includes((t+1)+'-'+String.fromCharCode(65+j))??(t===0&&j===0);
const restricted=(t,j,k,i=sector)=>venue.obstructed?.includes(seatKey(t,i,j,k))??(t>0&&j===0&&(k<2||k>9));
function fee(){return 150*$('parking').checked+220*$('snack').checked+80*+$('juice').value}
function summary(){
 const key=seatKey(),distance=seat(sector,r,n,tier).length().toFixed(1);
 $('metrics').textContent=key+' · ₹'+cost(key)+' · '+distance+' m to centre · '+tr(restricted(tier,r,n)?'warning':'clear')+(stepFree(tier,r)?' · ♿ Step-free demo':'');
 const gate=venue.gates?.[Math.floor(sector/2)]??(1+Math.floor(sector/2));
 $('route').textContent='Gate '+gate+' → '+sides[Math.floor(((sector+2)%16)/4)]+' → '+(stepFree(tier,r)?'ramp':'level '+(tier+1))+' → '+key+' · Illustrative only';
 if(venue.entrances?.[gate]){
    const a=document.createElement('a');
    a.textContent='Directions to gate '+gate+' ↗';
    a.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(venue.entrances[gate].join(','));
    a.target='_blank';a.rel='noopener noreferrer';a.style.color='#65e4bd';
    $('route').append(document.createElement('br'),a);
 }
 for(const [i,b] of [...$('seats').children].entries()){
  const code=seatKey(tier,sector,r,i);
  b.hidden=seatsOutside.has(code);
  b.textContent=code.split('-')[1]+(restricted(tier,r,i)?' ⚠':'')+' ₹'+cost(code);
  if(held.has(code))b.textContent=code.split('-')[1]+' · '+(paidSeats.has(code)?'Booked':tempSeats.has(code)?'Held':'Unavailable');
  b.style.color=paidSeats.has(code)?'#ff7792':tempSeats.has(code)?'#ffbb62':'';
  b.setAttribute('aria-pressed',cart.includes(code));
 }
 for(const [i,tag] of seatTags.entries()){
  const code=seatKey(tier,sector,Math.floor(i/12),i%12);
  tag.textContent=code.split('-')[1]+'\n₹'+cost(code);
 }
 const total=cart.reduce((sum,k)=>sum+cost(k),0)+fee(),people=+$('friends').value;
 if(cart.length)$('basket').textContent=cart.join(', ')+' · ₹'+total.toLocaleString('en-IN');
 $('shares').textContent=cart.length?Array.from({length:people},(_,i)=>'₹'+(Math.floor(total/people)+(i<total%people?1:0))).join(' + '):'';
}
function suggest(){
 const count=+$('party').value,budget=+$('budget').value||Infinity;
 let best=null;
 for(let t=0;t<3;t++)for(let i=0;i<16;i++)for(let j=0;j<8;j++){
  if($('access').checked&&!stepFree(t,j))continue;
  for(let k=0;k<=12-count;k++){
   const keys=Array.from({length:count},(_,x)=>seatKey(t,i,j,k+x));
   const total=fee()+keys.reduce((a,b)=>a+cost(b),0);
   if(total>budget||keys.some((a,x)=>held.has(a)||restricted(t,j,k+x,i)))continue;
   const score=seat(i,j,k+(count-1)/2,t).length()+Math.abs(k+(count-1)/2-5.5)*.4+Math.abs(j-3)*.55;
   if(!best||score<best.score)best={score,keys,total,t,i,j,k};
  }
 }
 if(!best&&count>12){
   const width=Math.ceil(count/2);
   for(let t=0;t<3;t++)for(let i=0;i<16;i++)for(let j=0;j<7;j++)for(let k=0;k<=12-width;k++){
     if($('access').checked&&(!stepFree(t,j)||!stepFree(t,j+1)))continue;
     const keys=Array.from({length:count},(_,x)=>seatKey(t,i,j+Math.floor(x/width),k+x%width));
     if(keys.some((a,x)=>held.has(a)||restricted(t,j+Math.floor(x/width),k+x%width,i)))continue;
     const total=fee()+keys.reduce((v,id)=>v+cost(id),0);
     const score=seat(i,j,k+(width-1)/2,t).length();
     if(total<=budget&&(!best||score<best.score))best={keys,total,score,t,i,j,k};
   }
 }
 const out=$('match');
 if(!best){out.textContent=count>12?'Choose seats across multiple rows for groups over 12.':'No adjacent group in budget.';return}
 out.textContent=best.keys.join(', ')+' · ₹'+best.total;
 const apply=document.createElement('button'); apply.textContent='Use these seats instead';
 apply.onclick=()=>{
  if(best.keys.some(x=>held.has(x))||best.total>(+$('budget').value||Infinity)||best.total!==fee()+best.keys.reduce((a,x)=>a+cost(x),0))return suggest();
  ({t:tier,i:sector,j:r,k:n,keys:cart}=best);
  closeView=true;pov=false;zoom=1;update();out.textContent='';
 };
 out.append(apply);
}
function capture(a){
 if(flat)return;
 const camera=new T.PerspectiveCamera(68,ren.domElement.width/ren.domElement.height,.1,800);
 camera.position.copy(seat(sector,r,n,tier)).add(v(0,1.05,0));camera.lookAt(0,0,0);
 ren.render(s,camera);
 const tile=document.createElement('button'),img=new Image();
 img.src=ren.domElement.toDataURL('image/jpeg',.85);img.alt=seatKey();
 tile.append(img,seatKey()+' · ₹'+cost(seatKey())+' · '+seat(sector,r,n,tier).length().toFixed(1)+' m');
 tile.onclick=()=>{[tier,sector,r,n]=a;pov=true;zoom=.5;update()};
 const gallery=$('compare');gallery.prepend(tile);
 if(gallery.children.length>2)gallery.lastChild.remove();
}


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




let sportTools;

setup();

resize();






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


$('photo7').onclick=async()=>{(await import('./photo.js')).photo(fixture.venue,seatKey(),fixture.city)};
window.onresize = () => {
  resize();
  camera();
};
sync();



/* =====================================
   LOAD CUSTOM STADIUM GLB
===================================== */

async function loadVenue(destination) {

    try {

        if (

            !/^\/static\/[\w/-]+\.glb$/i.test(
                venue.glb
            )

        ) {

            throw Error(
                "Use a local GLB model"
            );
        }


        const {GLTFLoader} = await import(

            "./loaders/GLTFLoader.js"
        );


        const loader = new GLTFLoader();


        const model = (

            await loader.loadAsync(
                venue.glb
            )

        ).scene;


        if (destination !== s) return;


        model.scale.setScalar(

            venue.scale || 1
        );


        model.position.fromArray(

            venue.offset || [0, 0, 0]
        );


        model.rotation.y =

            venue.rotation || 0;


        destination.add(model);

        tick();

    } catch (error) {

        console.warn(error);

        $("guide").textContent +=

            " · Using demo geometry";
    }
}


/* =====================================
   CONVERT SEAT ID INTO POSITION
===================================== */

function decode(id) {

    const section = parseInt(id);

    const code = id.split("-")[1];


    return [

        Math.floor(section / 100) - 1,

        section % 100 - 1,

        code.charCodeAt(0) - 65,

        Number(code.slice(1)) - 1
    ];
}


/* =====================================
   STADIUM VIEWER
===================================== */

if (!ren.fallback) {

    sportTools = viewer({

        host,

        cam,

        canvas: ren.domElement,


        active: () => !flat && !tour,


        id: () => show,


        current: () => seatKey(),


        stop: () => {

            clearTimeout(fieldTimer);
        },


        draw() {

            zoom = cam.zoom;

            tick();
        },


        reset() {

            zoom = 1;

            view("stadium");
        },


        label: id =>

            id +

            " · ₹" +

            cost(id) +

            (
                held.has(id)
                    ? " · Taken"
                    : ""
            ),


        /* =============================
           BEST SPORTS SEAT
        ============================= */

        best() {

            for (const t of [0, 1, 2]) {

                for (

                    const j of [
                        4, 3, 5, 2,
                        6, 1, 7, 0
                    ]

                ) {

                    for (

                        const i of [

                            4, 12, 3, 5,

                            11, 13, 0, 8,

                            1, 2, 6, 7,

                            9, 10, 14, 15
                        ]

                    ) {

                        for (

                            const k of [

                                5, 6, 4, 7,

                                3, 8, 2, 9,

                                1, 10, 0, 11
                            ]

                        ) {

                            const key = seatKey(

                                t,

                                i,

                                j,

                                k
                            );


                            if (

                                !held.has(key) &&

                                !restricted(
                                    t,
                                    j,
                                    k,
                                    i
                                )

                            ) {

                                return key;
                            }
                        }
                    }
                }
            }
        },


        /* =============================
           SEAT PREVIEW
        ============================= */

        preview(id) {

            if (held.has(id)) {

                $("status").textContent =
                    "Seat taken";

                return;
            }


            [
                tier,
                sector,
                r,
                n
            ] = decode(id);


            pov = true;

            zoom = 0.5;

            update();
        },


        /* =============================
           DIRECT SEAT SELECTION
        ============================= */

        select(id) {

            chooseSeat(
                ...decode(id)
            );
        },


        /* =============================
           THREE.JS RAYCASTING
        ============================= */

        hit(x, y) {

            if (pov || !chairMesh) return;


            ray.setFromCamera(

                {x, y},

                cam
            );


            const index = ray

                .intersectObjects(

                    [chairMesh, chairBack]

                )[0]?.instanceId;


            if (index != null) {

                return seatKey(

                    Math.floor(index / 1536),

                    Math.floor(index / 96) % 16,

                    Math.floor(index / 12) % 8,

                    index % 12
                );
            }
        },


        /* =============================
           STADIUM DRAG AND ROTATION
        ============================= */

        pan(x, y) {

            if (pov) {

                az += x * 0.008;


                tilt = T.MathUtils.clamp(

                    tilt + y * 0.005,

                    -1,

                    1
                );


                camera();

                return;
            }


            const distance =

                goal.distanceTo(aim) /

                host.clientHeight /

                cam.zoom;


            const delta = v(

                -x * distance,

                y * distance,

                0

            ).applyQuaternion(cam.quaternion);


            delta.y = 0;


            const next = aim

                .clone()

                .add(delta)

                .clamp(

                    v(-rx - 26, 0, -rz - 26),

                    v(rx + 26, 25, rz + 26)
                );


            goal.add(

                next.clone().sub(aim)
            );


            aim = next;

            tick();
        }
    });


    sportTools.refresh();


    new ResizeObserver(() => {

        if (!flat) {

            resize();

            camera();
        }

    }).observe(host);
}

