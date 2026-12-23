import * as T from './three.module.min.js';
export async function photo(venue,seat,city){
 const settings=await (await fetch('/static/venues.json')).json();
 const record=settings[city+'|'+venue]?.seatViews?.[seat];
 if(record?.cleared===true&&/^\/static\/photos\/[\w-]+\.(jpg|jpeg|webp)$/i.test(record.file)&&record.credit){
  const d=document.createElement('dialog'),pic=new Image(),close=document.createElement('button'),label=document.createElement('p');
  d.style.cssText='width:min(94vw,980px);background:#15171f;color:white;border:none;border-radius:16px;padding:14px';
  pic.style.cssText='width:100%;max-height:65vh;object-fit:contain';
  label.textContent=[venue,seat,record.date,record.credit].join(' · ');
  close.textContent='Close ×';close.onclick=()=>d.close();d.onclose=()=>d.remove();
  pic.alt='View from '+seat+' at '+venue;
  pic.onerror=()=>{label.textContent='Photo unavailable. Continue using the seat map.'};
  pic.src=record.file;d.append(close,label,pic);document.body.append(d);d.showModal();return;
 }
 const path=(settings[city+'|'+venue]||settings[venue])?.photos?.[seat];
 if(!path||!/^\/static\/[\w/-]+\.(jpg|jpeg|webp)$/i.test(path)){
  alert('No venue photograph for this position. Use the simulated 3D preview.');return;
 }
 const d=document.createElement('dialog');
 d.style.cssText='width:92vw;max-width:1100px;background:#111;color:white;padding:12px';
 d.innerHTML='<button>Close ×</button> Drag to look around · Scroll to zoom';
 document.body.append(d);d.showModal();d.querySelector('button').onclick=()=>d.close();
 const render=new T.WebGLRenderer(),canvas=render.domElement,cam=new T.PerspectiveCamera(75,1,.1,100);
 canvas.style.cssText='width:100%;height:65vh;display:block;touch-action:none';
 d.append(canvas);
 const scene=new T.Scene(),geo=new T.SphereGeometry(20,64,40),mat=new T.MeshBasicMaterial({side:T.BackSide});
 geo.scale(-1,1,1);scene.add(new T.Mesh(geo,mat));
 let x=0,y=0;
 function draw(){
  if(!d.open)return;
  cam.aspect=canvas.clientWidth/canvas.clientHeight;cam.updateProjectionMatrix();
  cam.rotation.set(y,x,0,'YXZ');render.render(scene,cam);
 }
 const ro=new ResizeObserver(()=>{render.setSize(canvas.clientWidth,canvas.clientHeight,false);draw()});
 ro.observe(canvas);
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){x+=e.movementX*.006;y=T.MathUtils.clamp(y+e.movementY*.006,-1.53,1.53);draw()}};
 canvas.onwheel=e=>{e.preventDefault();cam.fov=T.MathUtils.clamp(cam.fov+e.deltaY*.04,35,105);draw()};
 d.onclose=()=>{ro.disconnect();geo.dispose();mat.map?.dispose();mat.dispose();render.dispose();d.remove()};
 try{
  const map=await new T.TextureLoader().loadAsync(path);
  if(!d.open)return map.dispose();
  map.colorSpace=T.SRGBColorSpace;mat.map=map;mat.needsUpdate=true;draw();
 }catch{d.close();alert('Unable to open venue photo')}
}
