const $=id=>document.getElementById(id),show=Number(new URLSearchParams(location.search).get('id'));
const money=n=>'₹'+n.toLocaleString('en-IN');
async function api(action,params={}){
 const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({show,...params})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'Check availability and try again.');
 return data;
}
let data,engine,section,row=4,seat=6,zone='',qty=1,cart=[],used=new Set(),state,standing,until=0,note='',saving=false,queue=Promise.resolve(),revision=0,latest=0;
const zones=()=>Object.keys(data.floor);
const keys=()=>zone?zones():data.sections.map(s=>String(s.number));
const id=(i=seat)=>section.number+' · '+String.fromCharCode(65+row)+(i+1);
const cost=price=>{
 const p=state.pricing;
 const offer=p.code&&$('promo').value.trim().toUpperCase()===p.code?p.percent:0;
 return Math.floor(price*(100-Math.max(offer,state.automatic||0))/100)+p.fee+p.tax;
};
const quote=()=>zone?cost(data.floor[zone].price)*qty:cart.reduce((n,k)=>n+cost(data.sections.find(s=>s.number===parseInt(k)).price),0);
function payload(){return zone?{zone,quantity:qty}:{reserved:true,seats:[...cart]}}
function fly(mode){
 if(!engine)return;
 if(zone&&mode==='section')mode='view';
 const item=zone?engine?.floor(zone):engine?.chair(section,row,seat);
 engine?.fly(mode,item);
 $('mode').textContent=mode==='overview'?'Arena overview':mode==='section'?'Section '+section.number:zone||'Seat '+id();
 $('guide').textContent=mode==='overview'?'Drag to rotate · Select a lit section':mode==='section'?'Tap a seat to see the stage':'Drag for 360° · Pinch or scroll to zoom';
 for(const k of ['overview','section','view'])$(k).classList.toggle('active',k===mode);
 $('tooltip').hidden=true;
}
function clock(){
 const left=Math.ceil((until-Date.now())/1000);
 $('message').textContent=note||(left>0?'Protected · '+left+'s':zone||cart.length?'Hold to recheck availability':'Select seats or a floor area');
}
function draw(){
 const key=zone||id();
 $('photo10').hidden=data.photos?.[key]?.cleared!==true;
 $('photo10').onclick=async()=>{(await import('./photo.js')).photo(data.venue,key,data.city)};
 $('floor').classList.toggle('active',!!zone);$('chairs').classList.toggle('active',!zone);
 $('rows').hidden=!!zone;$('quantity').hidden=!zone;$('section').hidden=!!zone;
 $('block').replaceChildren(...keys().map(k=>new Option(zone?k:'Section '+k,k)));
 $('block').value=zone||String(section.number);
 $('row').value=row;
 const free=zone?standing.remaining[zone]:section.rows*section.cols-[...used].filter(k=>k.startsWith(section.number+' ·')).length;
 $('meta').textContent=money(cost(zone?data.floor[zone].price:section.price))+' each · '+free+' available';
 $('count').textContent=qty+(qty===1?' pass':' passes');
 $('less').disabled=qty<=1;$('more').disabled=qty>=Math.min(20,free);
 $('seats').replaceChildren(...Array.from({length:section.cols},(_,i)=>{
  const b=document.createElement('button'),key=id(i);
  b.textContent=key.split(' · ')[1];b.disabled=used.has(key);b.title=key+' · '+money(cost(section.price));
  b.classList.toggle('active',cart.includes(key));b.setAttribute('aria-pressed',String(cart.includes(key)));
  b.onclick=()=>toggle(i);return b
 }));
 $('selection').replaceChildren(...cart.map(key=>{
  const b=document.createElement('button');b.textContent=key+' ×';
  b.onclick=()=>{cart=cart.filter(x=>x!==key);protect()};return b
 }));
 $('total').textContent=money(quote()+150*$('parking').checked+220*$('snack').checked+80*Number($('juice').value));
 $('hold').disabled=saving||(zone?qty>free:!cart.length)||!$('juice').checkValidity();
 engine?.update(used,cart,cost);clock();
}
function protect(){
 const rev=++revision,body=payload();until=0;note='Checking availability…';draw();
 queue=queue.then(async()=>{
  if(rev!==revision||saving)return;
  const start=Date.now();
  try{
   const r=await api('preview',body);
   if(rev===revision){until=start+r.seconds*1000;note='';clock()}
  }catch(err){if(rev===revision){note=err.message;clock();await sync()}}
 });
}
function toggle(i){
 const key=id(i);if(used.has(key)||saving)return;
 seat=i;
 if(cart.includes(key))cart=cart.filter(x=>x!==key);
 else if(cart.length<20)cart.push(key);else{note='Up to 20 tickets per show';clock();return}
 fly('view');protect();
}
function choose(key){
 if(saving)return;
 const wasFloor=!!zone,toFloor=zones().includes(key);
 if(toFloor&&!wasFloor&&cart.length&&!confirm('Replace your seats with standing passes?')){draw();return}
 if(toFloor){zone=key;qty=1;cart=[];protect();fly('view')}
 else{
  zone='';section=data.sections.find(s=>s.number===Number(key));
  if(wasFloor)protect();else draw();
  fly('section')
 }
}
function tap(item){
 if(item.name)return choose(item.name);
 if(item.id){if(zone||used.has(item.id))return;section=item.s;row=item.j;toggle(item.k)}
 else choose(String(item.s.number))
}
async function sync(){
 if(saving)return;
 const seq=++latest;
 try{
  const [a,b]=await Promise.all([api('state',{reserved:true}),api('state')]);
  if(seq!==latest||saving)return;
  const diff=!state||JSON.stringify([a.busy,a.automatic,a.pricing,b.remaining])!==JSON.stringify([state.busy,state.automatic,state.pricing,standing.remaining]);
  if(note.startsWith('Connection interrupted'))note='';
  state=a;standing=b;used=new Set(a.busy);
  const lost=cart.filter(x=>used.has(x));
  if(lost.length){cart=cart.filter(x=>!used.has(x));until=0;note='Unavailable · '+lost.join(', ')}
  if(diff)draw()
 }catch{note='Connection interrupted. Rechecking…';clock()}
}
async function start(){
 const res=await fetch('/arena/'+show);if(!res.ok)throw Error('Choose a concert from the home page.');
 data=await res.json();section=data.sections[8];
 fetch('/static/venues.json').then(r=>r.json()).then(v=>{data.photos=v[data.city+'|'+data.venue]?.seatViews;if(state)draw()}).catch(()=>{});
 $('title').textContent=data.title;$('venue').textContent=data.venue+' · '+data.when;
 for(let i=0;i<section.rows;i++)$('row').add(new Option('Row '+String.fromCharCode(65+i),i));
 await sync();if(!state)throw Error('Unable to load inventory. Reload to retry.');
 for(const k of ['overview','section','view'])$(k).onclick=()=>fly(k);
 function expand(on){
  $('viewer').classList.toggle('expanded',on);
  $('expand').textContent=on?'×':'⛶';
  $('expand').setAttribute('aria-label',on?'Exit full screen':'Full screen');
  $('expand').title=$('expand').getAttribute('aria-label');
  document.querySelector('aside').inert=on;
 }
 $('expand').onclick=()=>expand(!$('viewer').classList.contains('expanded'));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false)});
 function fallback(){
  expand(false);engine=null;
  $('viewer').classList.add('flat');
  document.querySelector('main').classList.add('flat');
  $('mode').textContent='3D unavailable · Choose seats below';
  for(const k of ['tools','guide','expand','scene','tooltip'])$(k).hidden=true;
 }
 window.addEventListener('pageshow',e=>{if(e.persisted){saving=false;$('hold').textContent='Hold & review →';draw();sync()}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){clock();sync()}});
 $('minus').onclick=()=>engine?.zoom(9);$('plus').onclick=()=>engine?.zoom(-9);
 $('block').onchange=e=>choose(e.target.value);
 $('row').onchange=e=>{row=+e.target.value;draw();fly('section')};
 $('prev').onclick=()=>choose(keys().at($('block').selectedIndex-1));
 $('next').onclick=()=>choose(keys()[($('block').selectedIndex+1)%keys().length]);
 $('chairs').onclick=()=>choose(String(section.number));$('floor').onclick=()=>choose(zone||zones()[0]);
 $('less').onclick=()=>{qty--;protect()};$('more').onclick=()=>{qty++;protect()};
 $('pair').onclick=()=>{
  if(cart.length>18){note='Remove seats before adding a pair';clock();return}
  for(const i of [6,5,7,4,8,3,9,2,10,1,11,0,12]){
   const pair=[id(i),id(i+1)];
   if(pair.some(k=>used.has(k)||cart.includes(k)))continue;
   cart.push(...pair);seat=i;protect();fly('view');return
  }
  note='Try another row for adjacent seats';clock()
 };
 for(const k of ['promo','juice','snack','parking'])$(k).oninput=draw;
 $('hold').onclick=async()=>{
  if(saving)return;
  saving=true;draw();$('hold').textContent='Reserving…';
  const request={...payload(),quote:quote(),snack:$('snack').checked,parking:$('parking').checked,drinks:+$('juice').value,promo:$('promo').value};
  try{
   await queue;
   const r=await api('hold',request);
   try{localStorage.svResume=JSON.stringify({show,batch:r.batch})}catch{}
   location.assign('/static/checkout.html?show='+show+'&batch='+r.batch);
  }catch(err){note=err.message;saving=false;$('hold').textContent='Hold & review →';await sync();draw()}
 };
 window.seatFeed=()=>show;window.seatRefresh=sync;import('./feed.js');
 setInterval(clock,500);setInterval(()=>{if(!document.hidden)sync()},7000);
 try{
  const lib=await import('./arena3d.js');engine=lib.arena($('scene'),data,tap);$('scene').querySelector('canvas').addEventListener('webglcontextlost',fallback);draw();fly('overview')
 }catch(err){console.warn(err);fallback()}
}
start().catch(err=>{$('mode').textContent=err.message;$('message').textContent=err.message});
