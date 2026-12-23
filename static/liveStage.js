import * as T from './three.module.min.js';

export function performers(scene){
 const players=[];
 for(const x of [-7,0,7]){
  const root=new T.Group(),spine=new T.Group();
  root.position.set(x,x?2:1.5,x?-25:-15);
  root.rotation.y=-x*.035;
  scene.add(root);root.add(spine);spine.position.y=.89;
  function joint(parent,x,y,z){
   const pivot=new T.Group();parent.add(pivot);pivot.position.set(x,y,z);return pivot
  }
  const dark=0x1b172a,skin=0xad6b51,jacket=x?0x3d315a:0xeddbff;
  function shape(parent,geo,color,x,y,z){
   const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.65}));
   parent.add(m);m.position.set(x,y,z);return m
  }
  const limb=(p,r,l,color)=>shape(p,new T.CylinderGeometry(r,r*.84,l,9),color,0,-l/2,0);
  shape(spine,new T.CylinderGeometry(.22,.155,.57,10),jacket,0,.275,0).scale.z=.67;
  const neck=joint(spine,0,.58,0);
  shape(neck,new T.SphereGeometry(.145,12,10),skin,0,.135,0).scale.y=1.22;
  shape(neck,new T.SphereGeometry(.155,12,9),dark,0,.21,-.03);
  const arms=[];
  for(const s of [-1,1]){
   const leg=joint(root,s*.095,.89,0);leg.rotation.z=s*.125;
   limb(leg,.103,.84,dark);
   shape(leg,new T.BoxGeometry(.14,.085,.24),dark,0,-.84,.045);
   const upper=joint(spine,s*.218,.48,0),lower=joint(upper,0,-.3,0);
   limb(upper,.077,.3,jacket);limb(lower,.056,.285,skin);
   shape(lower,new T.SphereGeometry(.065,9,7),skin,0,-.3,0);
   if(s===1&&!x)shape(lower,new T.CylinderGeometry(.038,.027,.25,8),dark,-.04,-.32,0).rotation.z=1.4;
   arms.push([upper,lower]);
  }
  players.push(t=>{
   const beat=t*6.28*1.7+x;
   spine.position.y=.875+.022*Math.sin(beat);
   spine.rotation.z=.085*Math.sin(beat*.5);neck.rotation.y=.33*Math.sin(beat*.26);
   arms[0][0].rotation.z=-.95-.84*Math.sin(beat*.25);
   arms[0][1].rotation.x=-1.05-.45*Math.sin(beat*.5);
   arms[1][0].rotation.x=x?-.55:-1.14;
   arms[1][1].rotation.x=x?-1.1+.45*Math.sin(beat):-1.98;
   arms[1][1].rotation.z=-.5;
  });
 }
 return time=>players.forEach(move=>move(time));
}

export function sound(camera,stage){
 const button=document.getElementById('audio10'),Audio=window.AudioContext||window.webkitAudioContext;
 let ctx,pan;
 const off=()=>{ctx?.close().catch(()=>{});ctx=pan=null;button.textContent='Sound off';button.setAttribute('aria-pressed','false')};
 button.hidden=!Audio;
 button.onclick=async()=>{
  if(ctx)return off();
  try{
   const c=ctx=new Audio();
   await c.resume();if(c!==ctx)return;
   pan=c.createPanner();pan.panningModel='HRTF';pan.refDistance=15;pan.rolloffFactor=.65;pan.connect(c.destination);
   const b=c.createBuffer(1,c.sampleRate*8,c.sampleRate),samples=b.getChannelData(0);
   let noise=0;
   for(let i=0;i<samples.length;i++){
    const t=i/c.sampleRate,p=t%.5,f=[110,165,220,196,146.83,110,130.81,165][Math.floor(t)];
    noise=.94*noise+.06*(Math.random()-.5);
    samples[i]=(.18*Math.sin(2*Math.PI*58*p)*Math.exp(-18*p)+.09*Math.sin(2*Math.PI*f*p)*Math.exp(-5*p)+noise*.32)*Math.min(1,p*120,(.5-p)*70);
   }
   const source=c.createBufferSource();source.buffer=b;source.loop=true;source.connect(pan);source.start();
   button.textContent='Sound on';button.setAttribute('aria-pressed','true');update();
  }catch{off();button.textContent='Audio unavailable'}
 };
 function update(){
  if(!pan)return;
  const v=camera.worldToLocal(stage.clone());
  pan.setPosition(v.x,v.y,v.z);
 }
 window.addEventListener('pagehide',off);
 document.getElementById('scene').addEventListener('webglcontextlost',()=>{off();button.hidden=true;document.getElementById('ar10').hidden=true},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)off()});
 return update;
}

export async function miniature(renderer,scene){
 const button=document.getElementById('ar10');
 if(!navigator.xr||!await navigator.xr.isSessionSupported('immersive-ar').catch(()=>false))return;
 button.hidden=false;
 button.onclick=async()=>{
  let session;
  try{
   session=await navigator.xr.requestSession('immersive-ar');
   const camera=new T.PerspectiveCamera(),model=new T.Group(),xrScene=new T.Scene();
   xrScene.add(model);model.scale.setScalar(.005);model.position.set(0,-.32,-.85);
   // Share geometry. Exclude the distant city and light beams.
   for(const obj of scene.children){
    if(obj.isInstancedMesh&&[800,32000].includes(obj.instanceMatrix.count))continue;
    if(obj.material?.blending===T.AdditiveBlending)continue;
    model.add(obj.clone());
   }
   session.addEventListener('end',()=>{renderer.setAnimationLoop(null);renderer.xr.enabled=false;window.dispatchEvent(new Event('resize'))},{once:true});
   renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
   await renderer.xr.setSession(session);
   renderer.setAnimationLoop(()=>renderer.render(xrScene,camera));
  }catch{await session?.end().catch(()=>{});button.textContent='AR unavailable'}
 };
}
