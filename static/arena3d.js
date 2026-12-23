import {performers,sound,miniature} from './liveStage.js';
import * as T from './three.module.min.js';
const V=(...p)=>new T.Vector3(...p),PI=Math.PI;
export function arena(host,data,select){
 const renderer=new T.WebGLRenderer({antialias:Math.min(innerWidth,innerHeight)>=800,powerPreference:'high-performance'});
 const canvas=renderer.domElement;
 host.append(canvas);
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(53,1,.04,540);
 cam.rotation.order='YXZ';
 scene.background=new T.Color(0x09081a);scene.fog=new T.FogExp2(0x21132f,.0038);
 const low=Math.min(innerWidth,innerHeight)<800||localStorage.svLite7==='1';
 renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:1.5));
 const resize=()=>{cam.aspect=host.clientWidth/Math.max(host.clientHeight,1);cam.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight,false);dirty=true};
 let dirty=true;
 new ResizeObserver(resize).observe(host);resize();
 const mat=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide});
 function mesh(g,m,p){const o=new T.Mesh(g,m);o.position.copy(p);scene.add(o);return o}
 function box(x,y,z,w,h,d,color){
  return mesh(new T.BoxGeometry(w,h,d),mat(color),V(x,y,z))
 }
 const unit=new T.BoxGeometry(),matrix=new T.Matrix4(),rot=new T.Quaternion(),axis=V(0,1,0);
 function batch(n,geometry=unit,lit=false){
  const o=new T.InstancedMesh(geometry,lit?new T.MeshLambertMaterial():new T.MeshBasicMaterial(),n);
  o.count=0;scene.add(o);
  return (p,w,h,d,color,a=0)=>{
    const i=o.count++;matrix.compose(p,rot.setFromAxisAngle(axis,a),V(w,h,d));
    o.setMatrixAt(i,matrix);o.setColorAt(i,new T.Color(color));return o
  };
 }
 scene.add(new T.HemisphereLight(0xffdcff,0x66507c,1.65));
 const sun=new T.DirectionalLight(0xff7cab,2);sun.position.set(-12,18,-30);scene.add(sun);
 let seed=176;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const horizon=batch(800),windows=batch(32000),floorLights=batch(12000);
 for(let i=0;i<(low?180:680);i++){
  const a=rand()*PI*2,r=83+rand()*120,x=Math.sin(a)*r,z=Math.cos(a)*r,h=rand()**3*28+2;
  horizon(V(x,h/2-8,z),5,h,5,0x151326,a);
  for(let j=0;j<h*1.3;j++){
   const u=rand()*4-2;
   windows(V(x-2.55*Math.sin(a)+u*Math.cos(a),rand()*h-8,z-2.55*Math.cos(a)-u*Math.sin(a)),.5,.25,.1,rand()>.5?0xffbb78:0xf0cbb5,a)
  }
 }
 box(0,-.4,0,86,.75,88,0x181424);
 const stage=V(0,6,-30);
 box(0,1,-30,32,2,12,0x21192d);box(0,.75,-19,5,1.5,12,0x312339);
 const rail=batch(2400);
 for(const sign of [-1,1]){
  rail(V(sign*2.5,1.55,-19),.12,.12,12,0xff629e);
  for(let i=0;i<5;i++)box(sign*(16+i),7,-32, .24,14,.24,0x72265e);
  for(let i=0;i<9;i++)box(sign*12,14-i*.66,-26,1.2,.55,.85,0x090914);
 }
 // Physical stage rig, catwalk light strips and backlit musicians.
 const rig=batch(1400,unit,true),bulbs=batch(900);
 for(const sign of [-1,1]){
  for(const x of [14,23]){
   for(const dx of [-.28,.28])rig(V(sign*x+dx,9,-29.8),.14,18,.15,0x57546a);
   for(let y=1;y<18;y++)rig(V(sign*x,y,-29.8),.7,.08,.18,0x9993a6);
  }
  for(let j=0;j<36;j++){
   const x=sign*(j+.5)*.64;
   rig(V(x,17.8,-30),.66,.82,2,0x322d46);
   bulbs(V(x,17.45,-28.9),.36,.13,.12,j%3?0x65dfff:0xffb6d5);
   if(j<25)bulbs(V(x,1.88,-23.93),.53,.14,.1,0xff6bb4);
  }
  for(let j=0;j<11;j++)bulbs(V(sign*2.43,1.35,-13.5-j),.12,.12,.84,0x74eaff);
  for(let j=0;j<8;j++){
   const x=sign*(4.2+j*1.5);
   rig(V(x,2.25,-24.65),1,.55,.75,0x141223);
  }
 }
 const perform=performers(scene),listen=sound(cam,stage);
 const glow=document.createElement('canvas');glow.width=glow.height=128;
 const gc=glow.getContext('2d'),halo=gc.createRadialGradient(64,64,0,64,64,64);
 halo.addColorStop(0,'#fff');halo.addColorStop(.24,'#fff6');halo.addColorStop(1,'#fff0');
 gc.fillStyle=halo;gc.fillRect(0,0,128,128);
 const spriteMap=new T.CanvasTexture(glow);
 for(let i=-4;i<=4;i++){
  const light=new T.Sprite(new T.SpriteMaterial({map:spriteMap,color:i%2?0xff3399:0x4dc9ff,opacity:.65,depthWrite:false,blending:T.AdditiveBlending}));
  light.position.set(i*5.4,17.3,-28.55);light.scale.set(8,8,1);scene.add(light);
 }
 const led=document.createElement('canvas');led.width=1024;led.height=512;
 const ctx=led.getContext('2d'),tex=new T.CanvasTexture(led);tex.colorSpace=T.SRGBColorSpace;
 function screen(t){
  const g=ctx.createRadialGradient(512,260,15,512,260,560);
  ['#fff6c3','#ff9350','#fa2276','#740981','#160929'].forEach((c,i)=>g.addColorStop(i/4,c));
  ctx.fillStyle=g;ctx.fillRect(0,0,1024,512);
  for(let i=0;i<45;i++){
   ctx.beginPath();ctx.strokeStyle=i%3?'#ffe4b488':'#ff85c8';ctx.lineWidth=i%5+1;
   for(let j=0;j<=180;j++){
    const a=j*PI/90,r=115+i*6+Math.sin(a*8+t+i*.09)*34+Math.sin(a*3-t)*16;
    ctx.lineTo(512+Math.cos(a)*r*1.42,256+Math.sin(a)*r);
   }ctx.stroke()
  }
  ctx.fillStyle='#1c0a28';ctx.font='900 58px system-ui';ctx.textAlign='center';ctx.fillText(data.title.toUpperCase(),512,278,740);
  tex.needsUpdate=true
 }
 screen(0);
 for(const i of [-1,0,1]){
  const panel=mesh(new T.PlaneGeometry(i?9:23,i?8:13),new T.MeshBasicMaterial({map:tex}),V(i*18,10,-32+Math.abs(i)*3));
  panel.rotation.y=-i*.29;
 }
 const beams=[];
 for(let i=-7;i<=7;i++){
  const source=V(i*1.75,3,-28);
  const color=[0xff238c,0x506aff,0x38dcff,0xdd56ff][(i+8)%4];
  const m=new T.MeshBasicMaterial({color,transparent:true,opacity:.145,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
  const beam=mesh(new T.CylinderGeometry(2.2,.09,56,16,1,true).translate(0,28,0),m,source);
  beams.push(beam);box(source.x,3,-28,.36,.36,.36,0xffffff)
 }
 const seats=batch(4000,unit,true),backs=batch(4000,unit,true),steps=batch(4300),targets=[],areas=[],chairs=[],seatIds=[];
 let seatObject,backObject;
 function point(s,j,k){
  const angle=(s.index-5.5+(k-6.5)/15)*.366;
  const r=38+s.tier*12+j*1.03;
  return V(r*Math.sin(angle),1.6+s.tier*8+j*.53,r*Math.cos(angle));
 }
 function patch(corners,color,opacity){
  const g=new T.BufferGeometry().setFromPoints(corners);g.setIndex([0,1,2,2,1,3]);
  const m=mat(color);m.transparent=true;m.opacity=opacity;m.depthWrite=false;
  const obj=mesh(g,m,V());targets.push(obj);return obj;
 }
 for(const s of data.sections){
  const p=(j,k)=>point(s,j,k).add(V(0,.88,0));
  const a=patch([p(-.5,-.4),p(-.5,13.4),p(9.6,-.4),p(9.6,13.4)],s.tier?0x7665ff:0xe664b4,.24);
  a.userData={s};areas.push(a);
  for(let j=0;j<s.rows;j++)for(let k=0;k<s.cols;k++){
   const pos=point(s,j,k),ang=Math.atan2(pos.x,pos.z),w=Math.hypot(pos.x,pos.z)*.0246;
   const id=s.number+' · '+String.fromCharCode(65+j)+(k+1);
   steps(pos.clone().add(V(0,-.34,0)),w,.65,1.1,0x373348,ang);
   seatObject=seats(pos.clone().add(V(0,.36,0)),.64,.22,.58,0x7f63b8,ang);
   backObject=backs(pos.clone().add(V(.27*Math.sin(ang),.66,.27*Math.cos(ang))),.66,.64,.14,0x7f63b8,ang);
   chairs.push({s,j,k,id,pos});seatIds.push(id);
   if(!k)rail(pos.clone().add(V(-.48*Math.cos(ang),.02,.48*Math.sin(ang))),.16,.05,.95,0xffb379,ang);
   if(rand()<.28)floorLights(pos.clone().add(V(0,1,0)),.11,.11,.11,rand()<.5?0xffb8ed:0xf2e9ff)
  }
 }
 const arms=batch(2800,unit,true);
 const crowd=batch(5600,new T.CylinderGeometry(.19,.26,1,6),true),heads=batch(5600,new T.IcosahedronGeometry(.15,0),true);
 for(const [name,z] of Object.entries(data.floor)){
  const x=z.x,depth=z.z*.84-20,w=z.w*.86,d=z.d*.79;
  const area=patch([V(x-w/2,1.9,depth-d/2),V(x+w/2,1.9,depth-d/2),V(x-w/2,1.9,depth+d/2),V(x+w/2,1.9,depth+d/2)],z.color,.4);
  area.userData={name,pos:V(x,1.85,depth)};areas.push(area);
  for(let j=0;j<z.capacity;j++){
   if(low&&rand()<.38)continue;
   const across=Math.ceil(Math.sqrt(z.capacity*w/d)),lines=Math.ceil(z.capacity/across);
   const X=x+((j%across+.35+rand()*.3)/across-.5)*w;
   const Z=depth+((Math.floor(j/across)+.35+rand()*.3)/lines-.5)*d,h=1.25+rand()*.34;
   if(Math.abs(X)<2.8&&Z<-12)continue;
   if(Math.hypot(X-(depth<-12?4:x),Z-depth)<.7)continue;
   crowd(V(X,h/2,Z),1,h,1,[0x20152b,0x43204d,0x161329,0x603958][j%4]);
   heads(V(X,h+.06,Z),1,1,1,0x392537);
   if(rand()<.23){
    arms(V(X+.21,h+.03,Z),.085,.47,.1,0x684052);
    floorLights(V(X+.21,h+.28,Z),.1,.16,.055,rand()<.5?0xffcbdb:0xa2dcff)
   }
  }
 }
 for(const h of [8,16.3,17]){
  const ring=mesh(new T.TorusGeometry(h<9?48.2:60.4,h===17?.19:.1,6,160,4.56),mat(h<9?0xff5895:0xbda6ff),V(0,h,0));
  ring.rotation.x=PI/2;ring.rotation.z=PI/2-2.28;
 }
 const ray=new T.Raycaster(),mouse=new T.Vector2();
 let mode='overview',focus=null,hover=null,yaw=0,pitch=0,baseFov=54,targetFov=54;
 const dest=V(),aim=V(),look=V(),offset=V();
 function fly(kind,item){
  mode=kind;focus=item;yaw=pitch=0;dirty=true;
  if(kind==='overview'){dest.set(42,86,87);aim.set(0,1,0);baseFov=cam.aspect<1.4?66:56}
  else if(kind==='section'&&item.s){
   const center=point(item.s,4.5,6.5);
   aim.copy(center);dest.copy(center).multiplyScalar(.57);dest.y=center.y+10;baseFov=54;
  }else{
   dest.copy(item.pos);if(item.s)dest.y+=1.26;
   if(item.name&&dest.z<-12)dest.x=4;
   aim.copy(stage);baseFov=70
  }
  targetFov=baseFov;areas.forEach(o=>o.visible=kind==='overview');
 }
 fly('overview');cam.position.copy(dest);look.copy(aim);
 function hit(e){
  const b=canvas.getBoundingClientRect();mouse.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);
  ray.setFromCamera(mouse,cam);
  if(mode==='overview')return ray.intersectObjects(targets,false)[0]?.object.userData;
  if(mode==='section'){
   const i=ray.intersectObjects([seatObject,backObject],false)[0]?.instanceId;
   return chairs[i];
  }
 }
 const tip=document.getElementById('tooltip');
 let start,drag=false;
 const zoom=d=>{targetFov=T.MathUtils.clamp(targetFov+d,26,102);dirty=true};
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.sign(e.deltaY)*5)};
 const pointers=new Map();let pinch=0;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);start=e;drag=false;tip.hidden=true};
 canvas.onpointermove=e=>{
  if(pointers.has(e.pointerId)){
   pointers.set(e.pointerId,e);
   if(pointers.size===2){const [a,b]=pointers.values(),d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);if(pinch)zoom((pinch-d)*.2);pinch=d;drag=true;return}
   if(!start)return;
   const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY;
   if(Math.hypot(dx,dy)>4||drag){
    drag=true;start=e;dirty=true;
    if(mode==='view'){yaw-=dx*.006;pitch=T.MathUtils.clamp(pitch-dy*.005,-1.15,1.15)}
    else{
     offset.copy(dest).sub(aim).applyAxisAngle(axis,-dx*.005);
     offset.y=T.MathUtils.clamp(offset.y+dy*.09,5,115);dest.copy(aim).add(offset)
    }
   }return
  }
  const item=hit(e);hover=item;tip.hidden=!item;canvas.style.cursor=item?'pointer':'grab';
  if(item){
   tip.textContent=(item.id||item.name||'Section '+item.s.number)+' · ₹'+price(item);
   tip.style.left=Math.max(0,Math.min(host.clientWidth-185,e.offsetX+12))+'px';tip.style.top=Math.max(0,e.offsetY-46)+'px'
  }
  dirty=true
 };
 canvas.onpointerleave=()=>{tip.hidden=true;hover=null;dirty=true};
 canvas.onpointercancel=()=>{pointers.clear();start=null;pinch=0};
 canvas.onpointerup=e=>{
  pointers.delete(e.pointerId);pinch=0;
  if(!drag&&start){const item=hit(e);if(item)select(item)}
  start=null
 };
 let price=x=>x.s?.price||data.floor[x.name].price;
 function update(used,chosen,cost){
  price=item=>cost(item.s?.price||data.floor[item.name].price);
  seatIds.forEach((id,i)=>{
   const col=new T.Color(chosen.includes(id)?0xff347e:used.has(id)?0x393849:i<1680?0xb862a4:0x8e82da);
   seatObject.setColorAt(i,col);backObject.setColorAt(i,col)
  });
  seatObject.instanceColor.needsUpdate=backObject.instanceColor.needsUpdate=true;dirty=true
 }
 miniature(renderer,scene).catch(()=>{});
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let last=0,paint=0,slow=0;
 function draw(now){
  if(host.hidden)return;
  requestAnimationFrame(draw);
  if(renderer.xr.isPresenting||document.hidden||now-last<(low?40:24))return;
  if(!dirty&&reduce)return;
  if(!reduce&&low&&last&&now-last>84&&++slow===9){renderer.setPixelRatio(.75);resize()}
  if(reduce)now=0;
  const ease=reduce?1:1-Math.exp(-Math.min(70,now-last)/240);last=now;
  cam.position.lerp(dest,ease);look.lerp(aim,ease);cam.lookAt(look);
  cam.rotation.y+=yaw;cam.rotation.x+=pitch;
  cam.fov+=(targetFov-cam.fov)*ease;cam.updateProjectionMatrix();
  if(!reduce&&now-paint>(low?500:160)){screen(now*.001);paint=now}
  beams.forEach((o,i)=>{o.rotation.z=(i-7)*.105+Math.sin(now*.00065+i*.4)*.17;o.rotation.x=.4+.22*Math.sin(i*2+now*.0004)});
  for(const a of areas)a.material.opacity=(hover===a.userData||(focus?.s&&focus.s===a.userData.s)) ? .68 : .28;
  perform(now/1000);listen();renderer.render(scene,cam);window.svFrame?.();dirty=false
 }
 requestAnimationFrame(draw);
 return {fly,zoom,update,chair:(s,j,k)=>chairs[(s.tier*12+s.index)*140+j*14+k],floor:name=>areas.find(o=>o.userData.name===name).userData};
}
