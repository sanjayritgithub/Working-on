const studio = (() => {
  const mini = document.getElementById("mini");

  let show, previous, last;
  function update() {
    updatePeek();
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
    mini.hidden = true;
    el("backSeat").disabled = !previous || busy.has(previous);
    el("pair").disabled = picks.length < 2;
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
      card.append(img, "View score " + world.sightline(id).score + "/100 · " + id+" · "+money(s.price)+" · "+s.tier+" · ~"+distance+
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
  const pref=document.getElementById('preference')?.value||'view';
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
      if (group.some((s,j)=>taken.has(s.id)||(pref!=='accessible'&&(s.access||s.limited))||
        s.block!==a.block||s.c!==a.c+j)) continue;
      const cost=group.reduce((sum,s)=>sum+s.price,0);
      if (cost>cap) continue;
      if(pref==='accessible'&&!group.some(s=>s.access))continue;
      if(pref==='aisle'&&seats[i-1]?.block===a.block&&seats[i+n]?.block===a.block)continue;
      const center=Math.abs(a.c+n/2-event.cols/2);
      const fallback=center+Math.abs(a.r-(event.rows-1)*.6);
      const scores=group.map(s=>world?.sightline?.(s.id)?.score??(100-fallback));
      const quality=scores.reduce((v,x)=>v+x,0)/n;
      const score=pref==='value'?-quality/Math.max(1,cost):pref==='centre'?center*100-quality:pref==='clear'?-Math.min(...scores):-quality;
      if (score<bestScore) {
        bestScore=score;
        result=group.map(s=>s.id);
      }
    }
  }
  return result;
}

// The full seating plan stays below the camera. Preview buttons never change the cart.
function updateSeatRail() {
  const rail = el("seatRail");
  rail.hidden = !viewing || ![1,2].includes(e?.model);
  if (rail.hidden) return;
  const seat = e.seats[focusId];
  const metrics = seat && world?.sightline?.(focusId);
  el("sightline").textContent = metrics ? "View score · "+metrics.score+"/100 · "+metrics.distance+" m · "+metrics.angle+"° off centre" : "";
  el("returnSeat").disabled = !picks.length;
  const title = seat ? "Seat " + focusId + " · " + money(seat.price) : "3D preview";
  const context = seat ? [
    busy.has(focusId) ? "Unavailable" : picks.includes(focusId) ? "Selected" : "Available",
    seat.access && "Accessible", seat.limited && "Limited view"
  ].filter(Boolean).join(" · ") : picks.length ? "Choose a selected seat to preview" : "Choose a seat on the map";
  if (el("seatTitle").textContent !== title) el("seatTitle").textContent = title;
  if (el("seatContext").textContent !== context) el("seatContext").textContent = context;
  rail.classList.toggle("limited", Boolean(seat?.limited));
  const list = el("seatShortcuts");
  const key = JSON.stringify([e.id,...picks]);
  if (list.dataset.key !== key) {
    list.dataset.key = key;
    list.replaceChildren(...picks.map(id => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = id;
      b.setAttribute("aria-label","Preview seat " + id);
      b.onclick = () => inspectSeat(id);
      return b;
    }));
  }
  for (const b of list.children) {
    b.setAttribute("aria-pressed",String(b.textContent === focusId));
    b.disabled = busy.has(b.textContent);
  }
}
document.getElementById("editSeats").onclick = async () => {
  if(document.fullscreenElement===el("hero"))await document.exitFullscreen();
  el("hero").classList.remove("immersive");
  const plan = el("plan");
  plan.tabIndex = -1;
  plan.focus({preventScroll:true});
  if (focusId) positionSeatMap(focusId);
  plan.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
};
document.getElementById('backPreview').onclick=()=>{
  const hero=el('hero');
  hero.tabIndex=-1;
  hero.focus({preventScroll:true});
  hero.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
};

let previewKey='',previewFrame=0;
function updatePeek(){
  const box=el('peek'),id=picks.at(-1);
  if(!viewing||!world||!e?.model||!id||!e.seats[id]||busy.has(id)){
    box.hidden=true;previewKey='';cancelAnimationFrame(previewFrame);return;
  }
  const key=e.id+'/'+id;
  if(previewKey===key)return;
  previewKey=key;
  cancelAnimationFrame(previewFrame);
  previewFrame=requestAnimationFrame(()=>{
    try{
      const image=box.querySelector('img');
      image.src=world.snapshot(id).src;
      image.alt='3D preview '+id;
      box.querySelector('strong').textContent=id+' · '+money(e.seats[id].price)+(e.seats[id].limited?' · Limited view':'');
      box.hidden=false;
      el('peekClose').onclick=()=>{box.hidden=true};
      el('peekJump').onclick=()=>{inspectSeat(id);el('backPreview').click()};
    }catch{box.hidden=true}
  });
}
