import * as T from './three.module.min.js';
export function concertBand(scene){
 const skin=[0xb97a56,0x754532,0xce8863];
 for(let i=0;i<3;i++){
  const root=new T.Group();
  root.position.set((i-1)*4,1,-4.35);scene.add(root);
  root.userData.performer=i+1;
  function part(parent,w,h,d,x,y,z,col){
   const mesh=new T.Mesh(new T.SphereGeometry(1,12,9),new T.MeshStandardMaterial({color:col,roughness:.72}));
   mesh.scale.set(w,h,d);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  part(root,.256,.383,.16,0,1.09,0,[0x6059cc,0xe94676,0x349f99][i]);
  part(root,.135,.18,.14,0,1.57,0,skin[i]);
  part(root,.15,.104,.15,0,1.69,-.02,0x160e19);
  for(const sign of [-1,1]){
   part(root,.089,.46,.104,sign*.114,.47,0,0x1c192c).rotation.z=sign*.08;
   part(root,.107,.067,.172,sign*.155,.065,.04,0x11111a);
   const shoulder=new T.Group();shoulder.position.set(sign*.22,1.29,0);root.add(shoulder);
   shoulder.userData.arm=sign;
   part(shoulder,.071,.19,.079,0,-.152,0,skin[i]);
   part(shoulder,.06,.174,.064,0,-.405,.105,skin[i]).rotation.x=-.8;
   part(shoulder,.056,.072,.072,0,-.512,.208,skin[i]);
  }
  if(i===1){
   part(root,.018,.745,.018,0,.74,.36,0x777785);
   part(root,.06,.055,.151,0,1.5,.29,0x252032);
  }else{
   part(root,.306,.192,.085,-.1,.91,.211,0xa44b25);
   part(root,.55,.045,.041,.42,1.052,.214,0x472819).rotation.z=.32;
  }
 }
}
export function moveBand(scene,time){
 for(const obj of scene.children){
  if(obj.userData.audience)obj.position.y=.036*Math.sin(time*4);
  const i=obj.userData.performer;if(!i)continue;
  obj.rotation.y=.12*Math.sin(time*1.6+i);
  for(const arm of obj.children){
   const side=arm.userData.arm;if(!side)continue;
   arm.rotation.z=side*(i===2?.88+.64*Math.sin(time*2+side):.23);
   arm.rotation.x=-.32+.14*Math.sin(6*time+i);
  }
 }
}
