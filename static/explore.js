const showcase=(()=>{
 const artwork=['Beyond Mars','Devi Mahathme','Pyaade','Dhurandhar The Revenge','Bell Button','Guruthwakarshane','Jasmine Sandlas','Fred again..','The Weeknd','Sanjith Hegde','Shreya Ghoshal','Diljit Dosanjh'];
 let index=0,features=[],all=!new URLSearchParams(location.search).has('cat'),trends={};
 const read=()=>{try{return JSON.parse(localStorage.svRecent||'[]').filter(id=>showsById.has(id))}catch{return []}};
 function remember(id){
   const previous=read().filter(n=>showsById.get(n).title!==showsById.get(id).title);
   localStorage.svRecent=JSON.stringify([id,...previous].slice(0,20));
 }
 function art(x){
   let n=artwork.indexOf(x.title);
   if(n<0)n=({'Stand-up':12,Theatre:15,Cricket:13,Movie:2,Concert:7})[x.kind]??14;
   return '--x:'+n%4*100/3+'%;--y:'+Math.floor(n/4)*100/3+'%';
 }
 function open(id){
   const item=showsById.get(id);
   if(!item)return;
   remember(id);
   filter=kinds.indexOf(item.kind);
   choose(id);venues();
   cards();
 }
 function slide(step=0){
   if(!features.length)return;
   index=(index+step+features.length)%features.length;
   const x=features[index], box=el('spotlight');
   box.hidden=false;
   box.innerHTML='<div class="wideArt" style="'+art(x)+'"></div><div class="featureText"><small></small><h1></h1><p></p><div><button class="mainAction">Book tickets ↗</button><button class="tryView">Preview in 3D</button></div></div><div class="slider"><button aria-label="Previous feature">‹</button><span></span><button aria-label="Next feature">›</button></div>';
   box.querySelector('small').textContent=x.kind+'   /   '+x.city;
   box.querySelector('h1').textContent=x.title;
   box.querySelector('p').textContent=x.date+'   ·   '+x.venue+'   ·   From '+money(x.base);
   box.querySelector('.mainAction').onclick=()=>open(x.id);
   box.querySelector('.tryView').onclick=()=>{remember(x.id);filter=kinds.indexOf(x.kind);modal("<p>Opening the venue…</p>");enter(x.id)};
   box.querySelector('.tryView').hidden=x.model>=3;
   box.querySelector('.slider').hidden=features.length<2;
   box.querySelector('.slider span').textContent=String(index+1).padStart(2,'0')+' / '+String(features.length).padStart(2,'0');
   box.querySelectorAll('.slider button').forEach((b,i)=>b.onclick=()=>slide(i?1:-1));
 }
 function shelf(name,items,tag){
   if(!items.length)return;
   const section=document.createElement('section');
   section.className='shelf';
   section.innerHTML='<div class="shelfHead"><h2></h2><button aria-label="Scroll left">‹</button><button aria-label="Scroll right">›</button></div><div class="rail"></div>';
   section.querySelector('h2').textContent=name;
   const row=section.querySelector('.rail');
   section.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>row.scrollBy({left:(i?1:-1)*row.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
   for(const x of items){
     const b=document.createElement('button');
     b.className='posterCard';
     b.innerHTML='<div class="poster" style="'+art(x)+'"><span></span></div><b></b><small></small>';
     b.querySelector('span').textContent=tag?x.kind:money(x.base)+'+';
     b.querySelector('b').textContent=x.title;
     b.querySelector('small').textContent=x.date.split(' 20')[0]+' · '+(tag?'From '+money(x.base):x.venue.split(' · ')[0]);
     b.onclick=()=>open(x.id);row.append(b);
   }
   el('shelves').append(section);
 }
 function render(reset=false){
   if(!events)return;
   const term=el('search').value.toLowerCase().trim();
   const unique=new Map(),pop=new Map();
   for(const x of events){
     if(x.city!==city)continue;
     const key=x.kind+'|'+x.title;
     pop.set(key,(pop.get(key)||0)+(trends[x.id]||0));
     if(term&&!(x.title+' '+x.venue+' '+x.kind).toLowerCase().includes(term))continue;
     if(!unique.has(key)||unique.get(key).base>x.base)unique.set(key,x);
   }
   const pool=[...unique.values()];
   const items=all||term?pool:pool.filter(x=>x.kind===kinds[filter]);
   const fav=favourites().map(i=>showsById.get(i));
   const history=read().map(i=>showsById.get(i));
   const recent=history.filter(x=>x.city===city);
   const weights=new Map();
   [...fav,...fav,...history].forEach(x=>weights.set(x.kind,(weights.get(x.kind)||0)+1));
   const trending=x=>pop.get(x.kind+'|'+x.title);
   const ranked=pool.slice().sort((a,b)=>trending(b)-trending(a));
   const byTitle=t=>items.find(x=>x.title===t);
   features=[...new Set(['Beyond Mars','Jasmine Sandlas','Devi Mahathme','Fred again..','Falcons v Royals',...items.map(x=>x.title)].map(byTitle).filter(Boolean))].slice(0,5);
   if(reset)index=0;
   el('spotlight').hidden=true;
   el('shelves').replaceChildren();
   el('browse').classList.toggle('searching',!!term);
   if(term){
     shelf('Results in '+city,items,true);
     if(!items.length)el('shelves').textContent='No matches in '+city+'. Try another title or venue.';
     return;
   }
   slide();
   if(all){
     const picks=ranked.filter(x=>trending(x)>0);
     shelf(picks.length?'Trending in '+city:'Featured in '+city,picks.length?picks:[...new Set([...features,...pool])].slice(0,10),true);
     if(picks.length)shelf('Featured events',features.filter(x=>!picks.includes(x)),true);
     if(weights.size)shelf('For you',ranked.filter(x=>weights.has(x.kind)&&!history.some(h=>h.title===x.title)).sort((a,b)=>weights.get(b.kind)-weights.get(a.kind)).slice(0,10),true);
     shelf('Recently viewed',recent,true);
     for(const [name,type] of [['Now showing','Movie'],['Live concerts','Concert'],['Stand-up comedy','Stand-up'],['Sporting events','sports']])shelf(name,pool.filter(x=>type==='sports'?x.model>=3:x.kind===type),false);
   }else{
     shelf(categories[filter]+' in '+city,items,false);
     shelf('Recently viewed',recent,true);
   }
 }
 function select(mixed){
   all=mixed;
   el('tabs').querySelectorAll('button').forEach(b=>{if(mixed)b.classList.remove('active')});
   const home=document.createElement('button');home.textContent='Discover';home.className=all?'active':'';
   home.onclick=()=>{all=true;category(filter,true)};
   el('tabs').prepend(home);
   if(all)el('sportsMenu').hidden=true;
   render(true);
 }
 function fetchRanks(){
   fetch('/api/trending').then(r=>r.json()).then(data=>{trends=data;if(!document.body.classList.contains('book'))render()}).catch(()=>{});
 }
 return {render,select,remember,fetchRanks,all:()=>all};
})();
