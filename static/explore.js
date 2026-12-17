const showcase=(()=>{
 // A named hero is always a dedicated wide image. No poster is stretched into a banner.
 const covers=new Map([['Beyond Mars','mars'],['Jasmine Sandlas','live'],['Falcons v Royals','cricket']]);
 const photos=new Map();
 function series(file,titles){
   titles.forEach((title,i)=>photos.set(title,{file,i}));
 }
 series('films',['Devi Mahathme','Pyaade','Dhurandhar The Revenge','Bell Button','Guruthwakarshane','Curtain Call']);
 series('shows',['Fred again..','The Weeknd','Sanjith Hegde','Shreya Ghoshal','Diljit Dosanjh','AR Rahman']);
 series('comedy',['Anubhav Singh Bassi','Zakir Khan','Kenny Sebastian','Aakash Gupta','Abhishek Upmanyu','Off Script']);
 series('sports',['Football','Basketball','Cricket','Kabaddi','Badminton','Tennis']);
 series('premieres',['Midnight Metro','One More Station','White Summit','Redline 66','The Thirteenth Room','Rhythm of Fire']);
 series('field',['Volleyball','Hockey','Rugby','Swimming','Golf','Boxing']);
 series('arena',['Wrestling','Esports','Table Tennis','Athletics','Baseball']);
 const tones=['#553990','#ae3c4c','#195a71','#35634c','#734b2f','#7f3568'];
 let index=0,features=[],all=!new URLSearchParams(location.search).has('cat'),trends={};
 const read=()=>{try{return JSON.parse(localStorage.svRecent||'[]').filter(id=>showsById.has(id))}catch{return []}};
 function remember(id){
   const previous=read().filter(n=>showsById.get(n).title!==showsById.get(id).title);
   localStorage.svRecent=JSON.stringify([id,...previous].slice(0,20));
 }
 function paint(node,x,wide=false){
   if(!wide&&x.kind==="Movie")experience.poster(node,x);
   const file=covers.get(x.title);
   const tile=photos.get(x.title)||photos.get(x.kind);
   const seed=[...x.title].reduce((n,c)=>n+c.codePointAt(0),0);
   node.style.setProperty('--tone',tones[seed%tones.length]);
   if(file){
     const img=new Image();
     img.alt='';
     img.decoding='async';
     img.fetchPriority=wide?'high':'auto';
     if(!wide)img.loading='lazy';
     img.className='coverPhoto '+file;
     img.src=window.v5Asset('/static/art/'+file+'.webp');
     node.prepend(img);
   }else if(tile){
     const picture=document.createElement('div');
     picture.className='tileArt';
     picture.style.backgroundImage='url(/static/art/'+tile.file+'.webp)';
     picture.style.backgroundPosition=(tile.i%3)*50+'% '+Math.floor(tile.i/3)*100+'%';
     node.prepend(picture);
     if(wide)node.classList.add('insetPoster');
   }else{
     const mark=document.createElement('strong');
     mark.className='typeArt';
     mark.textContent=x.kind;
     node.prepend(mark);
     node.classList.add('graphic');
   }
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
   box.innerHTML='<div class="wideArt"></div><div class="featureText"><small></small><h1></h1><p></p><div><button class="mainAction">Book tickets ↗</button><button class="tryView">Preview in 3D</button></div></div><div class="slider"><button aria-label="Previous feature">‹</button><span></span><button aria-label="Next feature">›</button></div>';
   paint(box.querySelector('.wideArt'),x,true);
   if(x.title==='Beyond Mars'&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&!navigator.connection?.saveData){
     const video=document.createElement('video');
     video.src=window.v5Asset('/static/art/teaser6.mp4');video.playsInline=true;video.autoplay=true;video.muted=true;
     video.className='coverPhoto heroClip';video.onended=()=>video.remove();video.onerror=()=>video.remove();
     box.querySelector('.wideArt').append(video);
     const pause=document.createElement('button');pause.textContent='Ⅱ';pause.setAttribute('aria-label','Pause or play teaser');
     pause.onclick=()=>video.paused?video.play():video.pause();
     video.onplay=()=>pause.textContent='Ⅱ';video.onpause=()=>pause.textContent='▶';
     video.onended=()=>{video.remove();pause.remove()};
     box.querySelector('.slider').prepend(pause);
     pause.className='clipPause';
   }
   box.querySelector('small').textContent=x.kind+'   /   '+x.city;
   box.querySelector('h1').textContent=x.title;
   box.querySelector('p').textContent=x.date+'   ·   '+x.venue+'   ·   From '+money(x.base);
   box.querySelector('.mainAction').onclick=()=>open(x.id);
   box.querySelector('.tryView').onclick=()=>{remember(x.id);filter=kinds.indexOf(x.kind);modal("<p>Opening the venue…</p>");enter(x.id)};
   box.querySelector('.tryView').hidden=x.model>=3;
   box.querySelector('.slider').hidden=features.length<2;
   box.querySelector('.slider span').textContent=String(index+1).padStart(2,'0')+' / '+String(features.length).padStart(2,'0');
   box.querySelectorAll('.slider button:not(.clipPause)').forEach((b,i)=>b.onclick=()=>{slide(i?1:-1);box.querySelectorAll(".slider button:not(.clipPause)")[i].focus({preventScroll:true})});
 }
 function shelf(name,items,tag,expanded=false){
   if(!items.length)return;
   const section=document.createElement('section');
   section.className='shelf';
   section.innerHTML='<div class="shelfHead"><h2></h2><button aria-label="Scroll left">‹</button><button aria-label="Scroll right">›</button></div><div class="rail"></div>';
   section.querySelector('h2').textContent=name;
   const row=section.querySelector('.rail');
   section.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>row.scrollBy({left:(i?1:-1)*row.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
   const head=section.querySelector('.shelfHead');
   const toggle=document.createElement('button');
   const sort=document.createElement('select');
   toggle.className='expandShelf';
   sort.setAttribute('aria-label','Sort '+name);
   sort.innerHTML='<option>Default order</option><option>Price: low first</option><option>Title: A–Z</option>';
   const order=()=>{
     const list=items.slice();
     if(sort.selectedIndex===1)list.sort((a,b)=>a.base-b.base);
     if(sort.selectedIndex===2)list.sort((a,b)=>a.title.localeCompare(b.title));
     for(const x of list)row.append(nodes.get(x));
   };
   const nodes=new Map();
   sort.onchange=order;
   const update=()=>{
     section.classList.toggle('expanded',expanded);
     toggle.textContent=expanded?'Show less':'View all';
     toggle.setAttribute('aria-expanded',String(expanded));
     sort.hidden=!expanded||items.length<2;
   };
   toggle.onclick=()=>{expanded=!expanded;update();row.scrollLeft=0};
   toggle.hidden=items.length<3||expanded;
   head.append(toggle);
   head.after(sort);
   update();
   for(const x of items){
     const b=document.createElement('button');
     b.className='posterCard';
     b.innerHTML='<div class="poster"><span></span></div><b></b><small></small>';
     paint(b.querySelector('.poster'),x);
     b.querySelector('span').textContent=tag?x.kind:money(x.base)+'+';
     b.querySelector('b').textContent=x.title;
     b.querySelector('small').textContent=x.date.split(' 20')[0]+' · '+(tag?'From '+money(x.base):x.venue.split(' · ')[0]);
     if(name==='Movie teasers')b.querySelector('span').textContent='▶  9 sec';
     b.onclick=()=>{
       open(x.id);
       if(name==='Movie teasers')el('content').querySelector('.filmClip')?.click();
     };nodes.set(x,b);row.append(b);
   }
   el('shelves').append(section);
 }
 function render(reset=false){
   if(!events)return;
   experience.listings();window.refreshLocal?.();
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
   const featured=[...covers.keys()].map(byTitle).filter(Boolean);
   features=all&&featured.length?featured:items.slice(0,6);
   if(reset)index=0;
   el('spotlight').hidden=true;
   el('shelves').replaceChildren();
   el('browse').classList.toggle('searching',!!term);
   if(term){
     shelf(items.length+' results in '+city,items,true,true);
     if(!items.length)el('shelves').textContent='No matches in '+city+'. Try another title or venue.';
     const clear=document.createElement('button');
     clear.className='clearResults';
     clear.textContent='Clear search';
     clear.onclick=()=>{el('search').value='';render(true);el('search').focus()};
     el('shelves').prepend(clear);
     return;
   }
   slide();
   if(all){
     const picks=ranked.filter(x=>trending(x)>0);
     shelf(picks.length?'Trending in '+city:'Featured in '+city,picks.length?picks:[...new Set(['Devi Mahathme','Fred again..','Falcons v Royals','Pyaade','Anubhav Singh Bassi','Sanjith Hegde','Bell Button','The Weeknd','United v City','Shreya Ghoshal'].map(byTitle).filter(Boolean).concat(pool))].slice(0,10),true);
     if(picks.length)shelf('Featured events',features.filter(x=>!picks.includes(x)),true);
     if(weights.size)shelf('For you',ranked.filter(x=>weights.has(x.kind)&&!history.some(h=>h.title===x.title)).sort((a,b)=>weights.get(b.kind)-weights.get(a.kind)).slice(0,10),true);
     const genres=['Drama','Thriller','Action','Comedy','Drama','Sci-fi','Thriller','Drama','Adventure','Action','Horror','Drama'];
     const genre=x=>genres[['Devi Mahathme','Pyaade','Dhurandhar The Revenge','Bell Button','Guruthwakarshane','Beyond Mars','Midnight Metro','One More Station','White Summit','Redline 66','The Thirteenth Room','Rhythm of Fire'].indexOf(x.title)];
     const liked=pool.filter(x=>experience.reviewFor(x.title).rating>=4);
     const tastes=[...liked,...liked,...liked,...fav,...fav,...history].filter(x=>x.kind==='Movie'&&genre(x)&&![1,2].includes(experience.reviewFor(x.title).rating));
     const score=x=>tastes.filter(t=>genre(t)===genre(x)).length;
     if(tastes.length)shelf('Movies for you',ranked.filter(x=>x.kind==='Movie'&&!experience.reviewFor(x.title).rating&&score(x)&&!tastes.some(t=>t.title===x.title)).sort((a,b)=>score(b)-score(a)),false);
     shelf('Movie teasers',pool.filter(x=>x.kind==='Movie'&&teaserIndex(x.title)>=0),true);
     shelf('Match day',pool.filter(x=>x.model>=3&&x.date.startsWith('27 ')),false);
     shelf('Recently viewed',recent,true);
     for(const [name,type] of [['Now showing','Movie'],['Live concerts','Concert'],['Stand-up comedy','Stand-up'],['Sporting events','sports']])shelf(name,type==='sports'?Array.from(new Map(pool.filter(x=>x.model>=3).reverse().map(x=>[x.kind,x])).values()).reverse():pool.filter(x=>x.kind===type),false);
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
