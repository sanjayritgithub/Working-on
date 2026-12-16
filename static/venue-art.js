import * as T from './three.module.min.js';
let grassCanvas;
const V=(...p)=>new T.Vector3(...p);
export function cushion(w,h,d,r=.065,segments=5){
 const geo=new T.BoxGeometry(w,h,d,segments,segments,segments);
 const p=geo.attributes.position,n=geo.attributes.normal;
 const hi=V(w/2-r,h/2-r,d/2-r),lo=hi.clone().negate();
 for(let i=0;i<p.count;i++){
  const point=V().fromBufferAttribute(p,i),base=point.clone().clamp(lo,hi);
  const dir=point.sub(base).normalize();
  n.setXYZ(i,dir.x,dir.y,dir.z);base.addScaledVector(dir,r);
  p.setXYZ(i,base.x,base.y,base.z);
 }
 return geo;
}
function mesh(scene,g,m,x,y,z){
 const obj=new T.Mesh(g,m);obj.position.set(x,y,z);scene.add(obj);return obj;
}
function batch(scene,g,m,items){
 const obj=new T.InstancedMesh(g,m,items.length),helper=new T.Object3D();
 items.forEach(([x,y,z,w,h,d,rot=0,color=0xffffff,tilt=0],i)=>{
  helper.position.set(x,y,z);helper.rotation.set(tilt,rot,0,'YXZ');
  helper.scale.set(w,h,d);helper.updateMatrix();
  obj.setMatrixAt(i,helper.matrix);obj.setColorAt(i,new T.Color(color));
 });scene.add(obj);return obj;
}
function board(scene,x,y,z,w,h,heading,sub,rot=0){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=384;
 const c=canvas.getContext('2d'),g=c.createLinearGradient(0,0,1024,400);
 g.addColorStop(0,'#100d30');g.addColorStop(.5,'#4d174b');g.addColorStop(1,'#111234');
 c.fillStyle=g;c.fillRect(0,0,1024,384);
 c.textAlign='center';c.fillStyle='#ffbb87';c.font='bold 34px sans-serif';
 c.fillText(sub.toUpperCase(),512,108,882);
 c.fillStyle='#fff4ef';c.shadowColor='#ff368b';c.shadowBlur=25;
 c.font='900 110px sans-serif';c.fillText(heading,512,246,910);
 c.shadowBlur=0;c.fillStyle='#ff704e';c.fillRect(412,308,200,5);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 const sign=mesh(scene,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),x,y,z);
 sign.rotation.y=rot;return sign;
}
function pool(scene,x,y,z,w,d,col,alpha=.7){
 const cv=document.createElement('canvas');cv.width=cv.height=128;
 const ctx=cv.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
 grad.addColorStop(0,col);grad.addColorStop(1,col+'00');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
 const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
 const a=mesh(scene,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map,transparent:true,opacity:alpha,depthWrite:false}),x,y,z);
 a.rotation.x=-Math.PI/2;
}
export function hall(scene,e,box){
 const movie=e.model===1;
 scene.background=new T.Color(0x090813);
 scene.fog=new T.FogExp2(0x100d21,.008);
 const panel=[],lit=[];
 for(const side of [-1,1]){
  box(13.1*side,5,7,.4,14,34,0x100f1c);
  for(let j=0;j<12;j++){
   const z=j*2.5-6;
   panel.push([side*12.75,5,z,.28,10,2.36,0,j%2?0x301c32:0x261a2b]);
   lit.push([side*12.57,4.7,z-1.21,.07,5.7,.055,0,0xffad71]);
  }
  for(let j=0;j<22;j++){
   const x=side*((movie?9.15:4.65)+j*.18);
   panel.push([x,5.2,-6.25+Math.sin(j*2.15)*.13,.245,10.4,.36,0,j%2?0x68142b:0x380d23]);
  }
  for(let j=0;j<e.rows;j++){
   if(movie){
    const start=e.blocks[0],walk=((e.cols-1)/2-start+1.12)*.85;
    for(let q=0;q<2;q++)lit.push([side*walk,j*.29+.018,5.48+j*1.15+q*.54,.76,.018,.044,0,0xffac54]);
   }
  }
 }
 box(0,5,-7.6,27,13,.4,0x100e17);
 box(0,5,21.8,27,13,.45,0x181622);
 for(let j=0;j<14;j++){
  panel.push([0,11,-6+j*2,26,.18,1.96,0,0x13111c]);
  for(const x of [-10,-6,6,10])lit.push([x,10.88,-6+j*2,.16,.04,.16,0,0xffce95]);
 }
 const ceiling=batch(scene,new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.91}),panel);
 ceiling.userData.interior=true;
 const lights=batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial(),lit);
 lights.userData.interior=true;
 if(!movie){
  board(scene,0,3.55,-6.68,8.92,4.08,e.title,e.kind+'  /  '+e.city);
  pool(scene,0,1.012,-4.4,5,2.65,'#ffcf97');
  box(1.75,1.55,-4.2,.06,1.2,.06,0xc9b79e);
  mesh(scene,new T.CylinderGeometry(.36,.32,.11,20),new T.MeshStandardMaterial({color:0x992714}),1.75,2.14,-4.2);
  for(const z of [-.23,.23])for(const x of [-.23,.23])box(1.75+x,1.55,-4.2+z,.045,1.15,.045,0xc3975e);
 }else{
  const edge=box(0,5.15,-7.31,18.6,8.82,.1,0x13121a);
  for(const x of [-10,10])board(scene,x,1.45,-5.93,1.25,.5,'EXIT','');
 }
 const reflected=new T.PointLight(movie?0xffb69d:0xffbe79,95,23);
 reflected.position.set(0,5,-4);scene.add(reflected);
}
export function furniture(scene,points){
 const trim=[],cups=[],feet=[],pads=[];
 for(const p of points){
  const {x,y,z}=p;
  for(const side of [-1,1]){
   trim.push([x+.344*side,y+.535,z,.104,.32,.67,0,0x291b2e]);
   cups.push([x+.344*side,y+.704,z-.2,.058,.018,.058,0,0x988785]);
  }
  feet.push([x,y+.19,z,.58,.37,.59,0,0x15121b]);
  pads.push([x,y+1.048,z+.31,.55,.215,.18,0,0x652839,-.09]);
  pads.push([x,y+.29,z-.32,.61,.28,.15,0,0x512337,-.22]);
 }
 batch(scene,cushion(1,1,1,.18,3),new T.MeshStandardMaterial(),trim);
 batch(scene,cushion(1,1,1,.23,5),new T.MeshStandardMaterial(),pads);
 batch(scene,new T.BoxGeometry(),new T.MeshStandardMaterial(),feet);
 const rings=batch(scene,new T.TorusGeometry(.78,.19,5,12),new T.MeshStandardMaterial({metalness:.35}),cups.map(c=>[...c,Math.PI/2]));
}
export function liveStage(scene,e){
 const heads=[],bodies=[],lamps=[],truss=[];
 for(let x=-19;x<=19;x+=2){
  truss.push([x,11,-5.9,.13,5,.15,0,0x45475a]);
  for(let y of [9,13])lamps.push([x,y,-5.65,.64,.28,.33,0,y===9?0xff9d5e:0xffe4ac]);
 }
 for(const y of [8.7,13.4])truss.push([0,y,-5.9,39,.18,.15,0,0x838597]);
 for(const side of [-1,1]){
  for(let j=0;j<7;j++)truss.push([side*17,9-j*.82,-3.5,1.45,.76,1,0,0x13131c]);
  for(let j=0;j<4;j++)truss.push([side*(3+j*4),1.36,-3,1.6,.76,.85,0,0x1e1c26]);
 }
 for(let i=0;i<90;i++)lamps.push([i*.43-19,1.18,-2.9,.24,.12,.12,0,0xffcb92]);
 board(scene,0,6,-6.32,22,7.9,e.title,'ON TOUR    /    '+e.city);
 for(const z of Object.values(e.seats)){
  for(let i=0;i<z.w*z.d*.92;i++){
   const x=z.x+((i*.754877666)%1-.5)*z.w,a=z.z+((i*.56984029)%1-.5)*z.d;
   if(Math.hypot(x-z.x,a-z.z)<1.05)continue;
   const h=1.28+(i%7)*.041;
   heads.push([x,h+.16,a,.14,.18,.14,0,[0x462434,0x25152d,0x9d6158,0x372043][i%4]]);
   bodies.push([x,h-.35,a,.28,.53,.18,0,[0x372540,0x54466b,0x6c3252,0x161932,0x3d4865][i%5]]);
   if(i%11===0)lamps.push([x+.23,h+.51,a,.085,.145,.03,0,0xffeade]);
  }
 }
 for(const items of [heads,bodies]){
  const obj=batch(scene,new T.SphereGeometry(1,7,5),new T.MeshStandardMaterial({roughness:.9}),items);
  obj.userData.audience=true;
 }
 batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial(),lamps);
 batch(scene,new T.BoxGeometry(),new T.MeshStandardMaterial(),truss);
 pool(scene,0,1.01,-4.2,16,4,'#ce426a');
}
export function arena(scene,rx,rz,day,sport,fixture,seat,box){
 const posts=[],led=[],shadows=[],people=[],lights=[];
 const sky=new T.Mesh(new T.SphereGeometry(345,50,30),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{zenith:{value:new T.Color(day?0x357ac5:0x040824)},horizon:{value:new T.Color(day?0xebf3ff:0x504565)}},
  vertexShader:'varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 pos;uniform vec3 zenith,horizon;
  void main(){float a=smoothstep(0.,.61,normalize(pos).y);gl_FragColor=vec4(mix(horizon,zenith,a),1.);
  #include <colorspace_fragment>
  }`
 }));scene.add(sky);
 for(let i=0;i<96;i++){
  const a=i*Math.PI/48,co=Math.cos(a),si=Math.sin(a),rot=Math.PI/2-a;
  const w=Math.hypot((rx+23)*si,(rz+23)*co)*.066;
  for(let t=0;t<3;t++){
   const h=6*t+.83,R=10*t-1;
   posts.push([(rx+R)*co,h-.64,(rz+R)*si,w,.94,.53,rot,0x35435b]);
   led.push([(rx+R-.38)*co,h-.22,(rz+R-.38)*si,w*.97,.32,.09,rot,(i%6<3)?0x416af4:0x8adad0]);
  }
  posts.push([(rx+26)*co,19,(rz+26)*si,w,.4,7,rot,0x374055]);
  posts.push([(rx+25)*co,18.5,(rz+25)*si,.16,1,9,rot,0x788296]);
  if(i%3===0){
   for(let j=0;j<6;j++)for(let k=0;k<2;k++){
    const off=(j-2.5)*.58;
    lights.push([(rx+21)*co-off*si,18.5+k*.5,(rz+21)*si+off*co,.48,.38,.25,rot,day?0xbcc9d6:0xf4fbff]);
   }
  }
 }
 for(const z of [-1,1]){
  board(scene,0,13.9,z*(rz+16),16,5.9,fixture.title,'HOME   0     •     0   AWAY',z>0?Math.PI:0);
 }
 if(sport===2){
  const cv=grassCanvas || document.createElement('canvas');
  if(!grassCanvas){
  cv.width=1536;cv.height=1024;
  const c=cv.getContext('2d'),data=c.createImageData(cv.width,cv.height);
  let seed=23871;
  for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++){
   const i=(y*cv.width+x)*4;
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const f=(seed/4294967296-.5)*35+Math.floor(x*18/cv.width)%2*16+Math.sin(y/30)*2;
   data.data.set([40+f*.7,112+f,63+f*.75,255],i);
  }
  c.putImageData(data,0,0);
  grassCanvas=cv;
  }
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  mesh(scene,new T.PlaneGeometry(105,68),new T.MeshStandardMaterial({map:tex,roughness:1}),0,.004,0).rotation.x=-Math.PI/2;
  for(const z of [-1,1]){
   for(let j=-4;j<=4;j++)board(scene,12*j, .64,z*36.5,11.92,1.15,j%2?'SEATVERSE':'MATCH NIGHT','',z>0?Math.PI:0);
   for(let j=0;j<11;j++){
    const px=z*[49,35,33,33,35,20,18,20,8,4,8][j],pz=[0,-23,-8,8,23,-18,0,18,-24,0,24][j];
    const kit=j?(z===1?0xce152f:0x2c61ef):0xffba13;
    people.push([px,1.1,pz,.25,.43,.32,0,kit],[px,1.65,pz,.15,.185,.158,0,0xb87952]);
    for(const side of [-1,1]){
     people.push([px,.78,pz+side*.13,.17,.23,.14,0,0x141932],[px,.37,pz+side*.13,.096,.37,.10,0,0xeeeade],[px-.04*z,.095,pz+side*.13,.17,.09,.10,0,0x181e29],[px,1.13,pz+side*.3,.095,.334,.1,0,kit,side*.26]);
    }
    shadows.push([px+.2,.031,pz+.14,.76,.01,.32,.41,0x172617]);
   }
  }
  batch(scene,new T.SphereGeometry(1,10,8),new T.MeshStandardMaterial(),people);
  batch(scene,new T.SphereGeometry(1,10,5),new T.MeshBasicMaterial({transparent:true,opacity:.38}),shadows);
  mesh(scene,new T.SphereGeometry(.12,12,8),new T.MeshStandardMaterial({color:0xffffff}),.24,.14,0);
 }
 batch(scene,new T.BoxGeometry(),new T.MeshStandardMaterial(),posts);
 batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial(),led);
 batch(scene,new T.BoxGeometry(),new T.MeshBasicMaterial(),lights);
 const supporters=[],faces=[];
 for(let i=0;i<4608;i++){
  if(i%5===1)continue;
  const t=Math.floor(i/1536),block=Math.floor(i/96)%16;
  const p=seat(block,Math.floor(i/12)%8,i%12,t);
  faces.push([p.x,p.y+.836,p.z,.137,.166,.14,0,[0xa76642,0x623e34,0xca8663][i%3]]);
  supporters.push([p.x,p.y+.41,p.z,.244,.325,.174,0,[0x363451,0xc74644,0x9797a2,0x173676,0x292538,0x95887e,0x3264aa][(i*19+block)%7]]);
 }
 const fans=batch(scene,new T.SphereGeometry(1,6,4),new T.MeshStandardMaterial(),supporters);
 const heads=batch(scene,new T.SphereGeometry(1,7,5),new T.MeshStandardMaterial(),faces);
 heads.userData.fans=true;heads.visible=false;
 for(const x of [-1,1])for(const z of [-1,1]){
  if(day)continue;
  const lamp=new T.SpotLight(0xe5f4ff,1800,165,1.05,.75);
  lamp.position.set(x*.69*rx,25,z*.69*rz);scene.add(lamp,lamp.target);
 }
 fans.userData.fans=true;fans.visible=false;
}
