const experience=(()=>{
  const cache=new Map();
  function info(x){
    const key=JSON.stringify([x.title,x.year,x.language]);
    if(!cache.has(key))cache.set(key,fetch('/discover/movie/'+x.id).then(r=>r.ok?r.json():{}).catch(()=>({})));
    return cache.get(key);
  }
  function link(label,url){
    const a=document.createElement('a');
    a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    return a;
  }
  function directions(x){
    return link('Get directions ↗','https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(x.venue.split(' · ')[0]+', '+x.city+', India'));
  }
  function walletLinks(platforms,token){
    return platforms.map(p=>link(p==='apple'?'Apple Wallet':'Google Wallet','/pass/'+p+'/'+encodeURIComponent(token)));
  }
  const art=new Map([['Midnight Metro','midnight'],['One More Station','station'],['White Summit','summit']]);
  function hd(img,url){
    img.decoding='async';if(window.saveMedia){img.src=url.replace('/original/','/w780/');return}
    if(url.includes('image.tmdb.org/t/p/w500/')){
      img.srcset=url+' 500w, '+url.replace('/w500/','/w780/')+' 780w, '+url.replace('/w500/','/original/')+' 1500w';
      img.sizes='(max-width:640px) 47vw, 320px';
    }
    img.src=url;
  }
  function poster(node,x,wide){
    if(window.saveMedia)return;
    if(!wide&&'IntersectionObserver' in window){
      const observer=new IntersectionObserver(entries=>{
        if(entries.some(v=>v.isIntersecting)){observer.disconnect();loadPoster(node,x,wide)}
      },{rootMargin:'300px'});
      observer.observe(node);
    }else loadPoster(node,x,wide);
  }
  function loadPoster(node,x,wide){
    info(x).then(data=>{
      if(!node.isConnected)return;
      const local=art.get(x.title);
      const url=wide?data.backdrop:data.poster;
      if(!url&&!local)return;
      const img=new Image();img.alt='';img.className='coverPhoto';
      img.onload=async()=>{
        try{await img.decode()}catch{return}
        node.querySelectorAll('img,.tileArt,.typeArt').forEach(n=>n.remove());
        node.classList.remove('graphic');
        if(wide&&url)node.classList.remove('insetPoster');
        node.prepend(img);
      };
      hd(img,url||'/static/art/'+local+'.webp');
    });
  }
  function playReviews(section,x){
    const panel=document.createElement('details'),title=document.createElement('summary');
    title.textContent='Movie reviews on Google';panel.className='playPanel';
    const search=link('Search Google for reviews ↗','https://www.google.com/search?q='+encodeURIComponent(x.title+' movie reviews'));
    panel.append(title,search);section.after(panel);
    panel.ontoggle=async()=>{
      if(!panel.open||panel.dataset.started)return;
      panel.dataset.started='1';
      try{
        const data=await fetch('/discover/play/'+x.id).then(r=>r.json());
        if(!data.source)return;
        search.replaceWith(link('Open Google Play ↗',data.source));
        title.textContent='Google Play'+(data.rating?' · ★ '+data.rating+' / 5':'')+(data.count?' · '+data.count+' ratings':'');
        const entries=data.reviews||[];
        if(!entries.length)return;
        const sort=document.createElement('select'),more=document.createElement('button'),list=document.createElement('div');
        sort.setAttribute('aria-label','Review order');
        ['Provider order','Highest rating','Lowest rating'].forEach(label=>sort.add(new Option(label)));
        more.textContent='More reviews';panel.append(sort,list,more);
        let count=3;
        function display(){
          list.replaceChildren();more.hidden=count>=entries.length;
          const sorted=entries.slice();
          if(sort.selectedIndex)sorted.sort((a,b)=>(sort.selectedIndex===1?-1:1)*(Number(a.rating)-Number(b.rating)));
          for(const entry of sorted.slice(0,count)){
          const quote=document.createElement('blockquote'),by=document.createElement('b');
          by.textContent=[entry.author,entry.rating?entry.rating+'/5':'',entry.date].filter(Boolean).join(' · ');
          quote.append(by,document.createTextNode(entry.text));list.append(quote);
          }
        }
        more.onclick=()=>{count+=3;display()};sort.onchange=()=>{count=3;display()};display();
      }catch{delete panel.dataset.started}
    };
  }
  function reviewFor(title){
    try{return JSON.parse(localStorage.getItem('svReview:'+title))||{}}catch{return {}}
  }
  function notebook(x){
    const box=document.createElement('details');
    box.className='notebook';
    box.innerHTML='<summary>Your rating & review</summary><select aria-label="Your rating"><option value="">Rate this movie</option></select><textarea aria-label="Private review" maxlength="600" placeholder="Your notes"></textarea><button>Save on this device</button><button>Remove</button><small role="status"></small>';
    const select=box.querySelector('select'),note=box.querySelector('textarea'),status=box.querySelector('small');
    const review=reviewFor(x.title);
    for(let n=5;n>=1;n--)select.add(new Option('★ '+n+' / 5',n));
    select.value=review.rating||'';note.value=review.note||'';
    box.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
      try{
        const key='svReview:'+x.title;
        if(i){localStorage.removeItem(key);select.value=note.value=''}
        else localStorage.setItem(key,JSON.stringify({rating:+select.value,note:note.value.trim()}));
        status.textContent=i?'Removed':'Saved on this device';
        showcase.render();
      }catch{status.textContent='Storage unavailable'}
    });
    return box;
  }
  function details(x){
    const section=document.createElement('section');
    section.className='credits';
    const first=document.querySelector('#content .hall');
    if(!first)return;
    first.before(section);
    for(const hall of document.querySelectorAll('#content .hall')){
      hall.querySelector('b').after(' · ',directions({...x,venue:hall.querySelector('b').textContent}));
    }
    if(x.kind!=='Movie')return;
    section.after(notebook(x));
    playReviews(section,x);
    const local=art.get(x.title);
    if(local){const img=new Image();img.alt=x.title;img.src='/static/art/'+local+'.webp';section.append(img)}
    info(x).then(data=>{
      if(!section.isConnected||!data.source)return;
      const line=text=>{const p=document.createElement('p');p.textContent=text;section.append(p)};
      if(data.poster){const img=new Image();img.alt=x.title;img.onload=()=>{section.querySelector(':scope > img')?.remove();section.prepend(img)};hd(img,data.poster)}
      if(data.rating)line('★ '+data.rating.toFixed(1)+' / 10 · TMDB');
      if(data.cast.length)line(data.cast.join(' · '));
      if(!window.saveMedia&&data.portraits?.length){
        const strip=document.createElement('div');strip.className='castStrip';
        for(const person of data.portraits){
          const face=new Image();face.alt=face.title=person.name;face.loading='lazy';face.src=person.url;face.onerror=()=>face.remove();strip.append(face);
        }
        section.append(strip);
      }
      if(data.overview)line(data.overview);
      if(data.trailer){
        document.querySelector('#content .banner a[href*="youtube.com/results"]')?.remove();
        section.append(link('▶ Official trailer ↗',data.trailer));
      }
      for(const review of data.reviews){
        const d=document.createElement('details'),s=document.createElement('summary');
        s.textContent='TMDB review · '+review.author;d.append(s,review.text);section.append(d);
      }
      section.append(link('Movie details on TMDB ↗',data.source));
      line('This product uses the TMDB API but is not endorsed or certified by TMDB.');
    });
  }
  let feed=null;
  function listings(){
    const box=document.getElementById('partnerShows');
    if(!box||!feed?.configured||typeof city==='undefined')return;
    box.replaceChildren();
    if(feed.unavailable){box.textContent='Live listings temporarily unavailable.';return}
    const rows=feed.items.filter(x=>x.city===city||x.city==='*');
    if(!rows.length)return;
    const heading=document.createElement('h2'),rail=document.createElement('div');
    heading.textContent='More to explore · '+city;
    rail.className='rail';
    for(const item of rows){
      const card=document.createElement('article');
      if(item.poster){
        const img=new Image();img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';hd(img,item.poster);
        img.onerror=()=>img.remove();card.append(img);
      }
      const p=document.createElement('p');
      p.textContent=[item.kind,item.venue,item.when,item.status].join(' · ');
      card.append(link(item.title+' ↗',item.url),p);
      if(item.trailer)card.append(link('Watch trailer ↗',item.trailer));
      rail.append(card);
    }
    box.append(heading,rail);
    const sources=document.createElement('small');
    sources.textContent=[rows.some(x=>x.kind==='Football')?'Football data provided by football-data.org':'',rows.some(x=>x.venue==='India · TMDB')?'This product uses the TMDB API but is not endorsed or certified by TMDB.':'',feed.failed?.length?'Unavailable · '+feed.failed.join(', '):''].filter(Boolean).join(' · ');
    box.append(sources);
  }
  async function refresh(){
    if(document.hidden)return;
    try{feed=await fetch('/discover/listings',{cache:'no-store'}).then(r=>r.json())}
    catch{if(feed)feed={configured:true,unavailable:true}}
    listings();
  }
  if(document.getElementById('partnerShows')){
    refresh();setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
  }
  return {reviewFor,poster,details,listings,directions,walletLinks};
})();
