import * as T from './three.module.min.js';
import {GLTFLoader} from './loaders/GLTFLoader.js';
let reset=()=>{},projection=()=>{};
export function film(screen,mirror,texture,event,light,draw){
  const clip=teaserIndex(event.title);
  const control=document.querySelector('#project');
  control.parentElement.hidden=clip<0;control.checked=false;
  if(clip<0)return;
  const still=screen.material.map,video=document.createElement('video');
  video.playsInline=true;video.loop=true;video.muted=true;video.preload='none';
  video.src='/static/art/teaser'+clip+'.mp4';
  const moving=new T.VideoTexture(video);moving.colorSpace=T.SRGBColorSpace;
  const ctx=mirror.getContext('2d'),original=ctx.getImageData(0,0,512,192);
  let timer;
  function stop(){
    clearInterval(timer);video.pause();screen.material.map=still;
    ctx.putImageData(original,0,0);texture.needsUpdate=true;light.color.set(0xbabaff);control.checked=false;
  }
  control.onchange=async()=>{
    if(!control.checked){stop();draw();return}
    try{await video.play()}catch{stop();return}
    if(!control.checked||video.paused)return;
    screen.material.map=moving;
    timer=setInterval(()=>{
      if(!document.body.classList.contains('viewing')){stop();return}
      ctx.save();ctx.globalCompositeOperation='source-atop';ctx.translate(0,192);ctx.scale(1,-1);ctx.filter='blur(12px)';ctx.drawImage(video,0,0,512,192);ctx.restore();
      texture.needsUpdate=true;
      const [r,g,b]=ctx.getImageData(230,65,1,1).data;
      light.color.setRGB(.36+r/380,.36+g/380,.38+b/380);
      draw();
    },66);
  };
  projection=()=>{stop();moving.dispose();video.removeAttribute('src');video.load()};
}
export function clearLounge(){reset();projection();projection=()=>{};reset=()=>{}}
export function lounge(scene,points,draw){
  let active=true;
  const audience=document.querySelector('#crowd'),ambience=document.querySelector('#ambience');
  audience.checked=ambience.checked=false;
  const people=new T.Group();scene.add(people);people.visible=false;
  const places=points.filter((_,i)=>i%7===2||i%11===4);
  function instances(parent,geometry,material,coords){
    const mesh=new T.InstancedMesh(geometry,material,coords.length);
    coords.forEach((p,i)=>mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(p.x,p.y,p.z)));
    parent.add(mesh);
    if(parent===people)mesh.onBeforeRender=(_,__,camera)=>{
      coords.forEach((point,i)=>{
        const close=Math.hypot(camera.position.x-point.x,camera.position.z-point.z)<.72;
        mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(point.x,close?-30:point.y,point.z));
      });mesh.instanceMatrix.needsUpdate=true;
    };
  }
  for(const [x,y,z,h] of [[.109,.135,.115,1.18],[.254,.30,.16,.82]]){
    const geo=new T.SphereGeometry(1,12,8);geo.scale(x,y,z);geo.translate(0,h,-.075);
    instances(people,geo,new T.MeshStandardMaterial({color:0x16121d}),places);
  }
  audience.onchange=()=>{people.visible=audience.checked;draw()};
  const grain=document.createElement('canvas');grain.width=grain.height=128;
  const ctx=grain.getContext('2d');
  for(let i=0;i<16384;i++){const l=Math.random()*70+90;ctx.fillStyle='rgb('+l+','+l+','+l+')';ctx.fillRect(i%128,i>>7,1,1)}
  const tex=new T.CanvasTexture(grain);
  new GLTFLoader().load(window.v5Asset('/static/models/lounge.glb'),g=>{
    if(!active)return;
    g.scene.traverse(o=>{
      if(!o.isMesh)return;
      if(o.material.name.includes('Oxblood')){o.material.bumpMap=tex;o.material.bumpScale=.002}
      instances(scene,o.geometry,o.material,points);
    });draw();
  },undefined,()=>console.warn('Using standard recliners'));
  let audio;
  function silence(){audio?.close();audio=null;ambience.checked=false}
  ambience.onchange=()=>{
    if(!ambience.checked)return silence();
    audio=new AudioContext();
    for(const side of [-1,1]){
      const buffer=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate),data=buffer.getChannelData(0);
      let a=0;for(let i=0;i<data.length;i++)data[i]=a=.97*a+.003*(Math.random()-.5);
      const src=audio.createBufferSource(),pan=audio.createStereoPanner();
      src.buffer=buffer;src.loop=true;pan.pan=side*.78;src.connect(pan).connect(audio.destination);src.start();
    }
  };
  const watcher=new MutationObserver(()=>{if(!document.body.classList.contains('viewing'))silence()});
  watcher.observe(document.body,{attributes:true,attributeFilter:['class']});
  reset=()=>{active=false;watcher.disconnect();silence();tex.dispose()};
}
