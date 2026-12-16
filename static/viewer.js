
import * as T from "./three.module.min.js";
export function glow(scene,points,render){
 if(!points.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const group=new T.Group(),geometry=new T.RingGeometry(.41,.51,32);
 const mat=new T.MeshBasicMaterial({color:0x89ffce,transparent:true,depthTest:false,side:T.DoubleSide});
 for(const point of points){
  const ring=new T.Mesh(geometry,mat);
  ring.position.copy(point);ring.rotation.x=-Math.PI/2;ring.renderOrder=99;
  group.add(ring);
 }
 scene.add(group);
 const start=performance.now();
 function pulse(){
  const t=Math.min(1,(performance.now()-start)/900);
  mat.opacity=1-t;group.children.forEach(x=>x.scale.setScalar(.7+t));
  if(t<1)requestAnimationFrame(pulse);
  else{scene.remove(group);geometry.dispose();mat.dispose()}
  render();
 }
 pulse();
}
export function viewer(o){
 const {host,cam,canvas}=o;
 const ui=document.createElement('div');
 ui.className='svTools';
 ui.innerHTML=`<button>⛶</button><button>Reset</button><button>Best view</button>
 <button>☆ Save</button><button>Recall</button><button>Speakers</button>
 <span></span><div class="svTip" hidden></div>`;
 host.append(ui);
 document.head.insertAdjacentHTML('beforeend',`<style>
 #scene .svTools{position:absolute;top:8px;left:8px;z-index:7;display:flex;
 flex-wrap:wrap;gap:4px;max-width:calc(100% - 174px);pointer-events:none}
 #scene .svTools button,#scene .svTools span,#scene .svTools .svTip{
 position:static;transform:none;pointer-events:auto;width:auto;height:auto;
 font:600 12px system-ui;border-radius:14px;color:white;
 background:#10172ceb;padding:7px 10px;border:1px solid #ffffff30}
 #scene .svTools span:empty{display:none}
 #scene .svTools .svTip{position:fixed;z-index:12;pointer-events:none;color:#afffe1}
 #scene:fullscreen,#scene.expanded{position:fixed!important;inset:0!important;
 height:100dvh!important;width:100vw!important;z-index:999;background:#090b14}
 #scene canvas{touch-action:pan-y!important}
 #hero:is(:fullscreen,.immersive) #scene canvas{touch-action:none!important}
 .svGlow{animation:svPulse .65s ease-out}
 @keyframes svPulse{40%{filter:brightness(1.4);box-shadow:inset 0 0 30px #80ffcc}}
 @media(max-width:640px){#scene .svTools{max-width:56%}
 #scene .svTools button,#scene .svTools span{font-size:10px;padding:5px}}
 </style>`);
 const [full,reset,best,save,recall,sound]=ui.querySelectorAll('button');
 const note=ui.querySelector('span'),tip=ui.querySelector('.svTip');
 const more=document.querySelector('#viewTools > div');
 if(more){
   full.remove();
   more.append(reset,save,recall,sound);
   if(document.getElementById('bestAngle')){
     best.className='blockBest';
     best.textContent='Best block';
   }
 }
 full.title='Fullscreen';
 sound.hidden=!o.sound;
 const key=()=>'sv-favourite-'+o.id();
 full.onclick=async()=>{
  if(document.fullscreenElement)return document.exitFullscreen();
  if(host.classList.contains('expanded'))return host.classList.remove('expanded');
  try{await host.requestFullscreen()}catch{host.classList.add('expanded')}
 };
 document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape')host.classList.remove('expanded');
 });
 reset.onclick=o.reset;
 best.onclick=()=>{const id=o.best();if(id)o.preview(id);else note.textContent='No available position'};
 save.onclick=()=>{
  const id=o.current();
  if(id)localStorage.setItem(key(),JSON.stringify(id));
  note.textContent=id?'★ Saved':'Preview a seat first';
 };
 recall.onclick=()=>{
  const id=JSON.parse(localStorage.getItem(key())||'null');
  if(id)o.preview(id);else note.textContent='No saved view';
 };
 sound.onclick=()=>{if(o.sound)note.textContent=o.sound()};
 let points=new Map(),moved=false,pending,last,stamp=0;
 function zoom(scale){
  o.stop();
  cam.zoom=T.MathUtils.clamp(cam.zoom*scale,.4,3);
  cam.updateProjectionMatrix();o.draw();
  note.textContent=cam.zoom.toFixed(2)+'×';
 }
 host.addEventListener('wheel',ev=>{
  if(!o.active()||ui.contains(ev.target))return;
  if(!ev.ctrlKey && !host.closest(":fullscreen,.immersive"))return;
  ev.preventDefault();zoom(Math.exp(-ev.deltaY*.0015));
 },{passive:false});
 const gap=()=>{const [a,b]=[...points.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
 function hit(ev){
  const rect=canvas.getBoundingClientRect();
  return o.hit(2*(ev.clientX-rect.left)/rect.width-1,1-2*(ev.clientY-rect.top)/rect.height);
 }
 host.addEventListener('pointerdown',ev=>{
  if(!o.active()||ui.contains(ev.target)||ev.target.closest('button,.povCompass'))return;
  if(!points.size)moved=false;
  points.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
  host.setPointerCapture(ev.pointerId);
  if(points.size>1){moved=true;clearTimeout(pending);pending=null}
 },true);
 host.addEventListener('pointermove',ev=>{
  if(!o.active()||ui.contains(ev.target)||ev.target.closest('.povCompass')){tip.hidden=true;return}
  const prev=points.get(ev.pointerId);
  if(!prev){
   if(ev.pointerType!=='mouse'||ev.target.closest('button'))return;
   const id=hit(ev);tip.hidden=!id;
   if(id){
    tip.textContent=o.label(id);
    tip.style.left=Math.min(innerWidth-165,ev.clientX+12)+'px';
    tip.style.top=Math.max(0,ev.clientY-45)+'px';
   }
   return;
  }
  tip.hidden=true;
  const dx=ev.clientX-prev.x,dy=ev.clientY-prev.y;
  if(points.size===2){
   const old=gap();points.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
   if(old>3)zoom(gap()/old);
  }else if(moved||Math.hypot(dx,dy)>5){
   moved=true;clearTimeout(pending);pending=null;
   points.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
   o.stop();o.pan(dx,dy);
  }
 });
 host.addEventListener('pointerleave',()=>tip.hidden=true);
 host.addEventListener('pointercancel',ev=>{points.delete(ev.pointerId);moved=true});
 host.addEventListener('pointerup',ev=>{
  if(!points.delete(ev.pointerId)||moved||!o.active())return;
  const id=ev.target.dataset.key||hit(ev);
  if(!id)return;
  tip.hidden=true;o.stop();
  if(o.immediate){o.select(id);return}
  const time=performance.now();
  if(time-stamp<320 && id===last){
   clearTimeout(pending);pending=null;stamp=0;o.preview(id);return;
  }
  if(pending){clearTimeout(pending);if(o.active()&&last!==id)o.select(last)}
  last=id;stamp=time;
  const show=o.id();
  pending=setTimeout(()=>{
   if(o.active()&&o.id()===show)o.select(id);
   pending=null;
  },320);
 });
 host.addEventListener('click',ev=>{
  if(o.active()&&(ev.target===canvas||ev.target.classList.contains('seatNumber'))){
   ev.stopImmediatePropagation();ev.preventDefault();
  }
 },true);
 canvas.onpointerdown=canvas.onpointermove=null;
 return {ui,note,sound,refresh:()=>{
  ui.hidden=!o.active();
  ui.style.display=ui.hidden?'none':'flex';
 }};
}
