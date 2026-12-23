(()=>{
 const id=x=>document.getElementById(x);
 let options={venues:{},pricing:{}},lastCity;
 window.v5Asset=path=>options.media&&options.media.startsWith('https://')?options.media.replace(/\/$/,'')+path:path;
 window.v5Price=price=>{
   const p=state?.pricing||options.pricing;
   const discount=Math.max(state?.automatic||0,p.code&&id('offerCode').value.trim().toUpperCase()===p.code?p.percent:0);
   return Math.floor(price*(100-discount)/100)+(p.fee||0)+(p.tax||0);
 };
 id('offerCode').oninput=()=>draw();
 fetch('/discover/options').then(r=>r.json()).then(data=>{
   options=data;
   const p=data.pricing;
   id('promoWrap').hidden=!p.code;
   id('offers5').textContent=[p.code?p.code+' · '+p.percent+'% off tickets':'',p.fee?'Per seat · ₹'+p.fee+' fee + ₹'+p.tax+' tax':''].filter(Boolean).join(' · ');
   if(document.body.classList.contains('book'))draw();
 }).catch(()=>{});
 id('near5').onclick=()=>{
   const box=id('places5'),list=[...new Map(events.filter(x=>x.city===city&&x.kind==='Movie').map(x=>[x.venue.split(' · ')[0],x])).entries()];
   if(!list.length){box.textContent='No theatres listed here.';return}
   const show=loc=>{
     const entries=list.map(([name,x])=>{
       const point=options.venues[city+'|'+name];
       let km=Infinity;
       if(point&&loc){
         const rad=Math.PI/180,a=loc.latitude*rad,b=point[0]*rad;
         km=12742*Math.asin(Math.sqrt(Math.sin((a-b)/2)**2+Math.cos(a)*Math.cos(b)*Math.sin((point[1]-loc.longitude)*rad/2)**2));
       }
       const a=experience.directions(x);a.textContent=name+(Number.isFinite(km)?' · '+km.toFixed(1)+' km':'')+' ↗';
       return {a,km};
     }).sort((a,b)=>a.km-b.km);
     box.replaceChildren(...entries.map(x=>x.a));
   };
   show(null);
   if(list.some(([name])=>options.venues[city+'|'+name]))navigator.geolocation?.getCurrentPosition(p=>show(p.coords),()=>show(null),{timeout:6000});
 };
 let timer;
 window.refreshLocal=()=>{
   if(!events||lastCity===city)return;
   lastCity=city;clearInterval(timer);id('places5').replaceChildren();
   const seen=new Set();
   const upcoming=events.filter(x=>x.city===city&&x.kind==='Movie').map(x=>[x,x.start_ts?x.start_ts*1000:Date.parse(x.date+' '+x.slot+' GMT+0530')]).filter(([,t])=>t>Date.now()).sort((a,b)=>a[1]-b[1]).filter(([x])=>!seen.has(x.title)&&seen.add(x.title)).slice(0,4);
   const rail=id('soon5');rail.replaceChildren();
   if(!upcoming.length)return;
   const title=document.createElement('h2');title.textContent='Coming up';rail.append(title);
   const cards=upcoming.map(([x,t])=>{
     const b=document.createElement('button'),label=document.createElement('strong'),count=document.createElement('small');
     label.textContent=x.title;b.append(label,count);rail.append(b);
     b.onclick=()=>{id('search').value=x.title;cardsSearch();id('search').focus()};
     return ()=>{
       const m=Math.max(0,Math.ceil((t-Date.now())/60000));b.hidden=!m;
       count.textContent=Math.floor(m/1440)+'d '+Math.floor(m/60)%24+'h '+m%60+'m · '+x.slot;
     };
   });
   function cardsSearch(){showcase.render()}
   const update=()=>cards.forEach(f=>f());update();timer=setInterval(update,60000);
 };
 async function resume(){
   const hold=JSON.parse(localStorage.svResume||'null');
   if(!hold)return;
   const r=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({show:hold.show})});
   if(!r.ok)return;
   const data=await r.json(),row=data.mine.find(x=>x.batch===hold.batch&&x.show===hold.show&&x.state==='held');
   if(!row)return;
   const a=id('resume5');a.href='/static/checkout.html?'+new URLSearchParams(hold);a.hidden=false;
   setTimeout(()=>a.hidden=true,Math.max(0,row.until-data.now)*1000);
 }
 resume().catch(()=>{});
})();
fetch('/discover/upcoming').then(r=>r.json()).then(({items})=>{
 if(!items?.length)return;
 const list=document.createElement('section');list.id='future5';
 const h=document.createElement('h2');h.textContent='Coming soon · India';list.append(h);
 for(const film of items){
   const box=document.createElement('article'),link=document.createElement('a'),save=document.createElement('a');
   link.href='https://www.themoviedb.org/movie/'+film.id;link.textContent=film.title+' ↗';link.target='_blank';link.rel='noopener';
   save.href='https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:film.title+' · Release',dates:film.date.replaceAll('-','')+'/'+new Date(Date.parse(film.date)+86400000).toISOString().slice(0,10).replaceAll('-','')});
   save.target='_blank';save.rel='noopener';save.textContent='Add to calendar';
   box.append(link,document.createTextNode(film.days+' days · '+film.date),save);list.append(box);
 }
 document.getElementById('shelves').after(list);
}).catch(()=>{});
