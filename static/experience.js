const experience=(()=>{
  const cache=new Map();
  function info(x){
    if(!cache.has(x.title))cache.set(x.title,fetch('/discover/movie/'+x.id).then(r=>r.ok?r.json():{}).catch(()=>({})));
    return cache.get(x.title);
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
  function poster(node,x){
    info(x).then(data=>{
      if(!data.poster||!node.isConnected)return;
      const img=new Image();
      img.alt='';img.className='coverPhoto';
      img.onload=()=>{node.querySelectorAll('img,.tileArt,.typeArt').forEach(n=>n.remove());node.prepend(img)};
      img.src=data.poster;
    });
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
    info(x).then(data=>{
      if(!section.isConnected||!data.source)return;
      const line=text=>{const p=document.createElement('p');p.textContent=text;section.append(p)};
      if(data.poster){const img=new Image();img.src=data.poster;img.alt=x.title;section.append(img)}
      if(data.rating)line('★ '+data.rating.toFixed(1)+' / 10 · TMDB');
      if(data.cast.length)line(data.cast.join(' · '));
      if(data.overview)line(data.overview);
      if(data.trailer){
        document.querySelector('#content .banner a[href*="youtube.com/results"]')?.remove();
        section.append(link('▶ Official trailer ↗',data.trailer));
      }
      for(const review of data.reviews){
        const d=document.createElement('details'),s=document.createElement('summary');
        s.textContent='Review · '+review.author;d.append(s,review.text);section.append(d);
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
        const img=new Image();img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=item.poster;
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
