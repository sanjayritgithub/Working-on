(() => {
  const hero=el('hero'), expand=el('expandScene'), sheet=el('cameraBar');
  const phone=matchMedia('(max-width: 760px)');
  function syncScreen(){
    const on=document.fullscreenElement===hero || hero.classList.contains('immersive');
    expand.title=on?'Exit full screen':'Full screen';
    expand.setAttribute('aria-label',expand.title);
    expand.setAttribute('aria-pressed',String(on));
    expand.querySelector('path').setAttribute('d',on?'M9 3v6H3m12-6v6h6m-6 12v-6h6M9 21v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6');
  }
  expand.onclick=async()=>{
    if(document.fullscreenElement===hero) await document.exitFullscreen();
    else if(hero.classList.contains('immersive'))hero.classList.remove('immersive');
    else try{await hero.requestFullscreen()}catch{hero.classList.add('immersive')}
    syncScreen();
  };
  document.addEventListener('fullscreenchange',syncScreen);
  function tools(open){
    sheet.classList.toggle('shown',open);
    el('mobileTools').setAttribute('aria-expanded',String(open));
    if(open)el('closeTools').focus({preventScroll:true});
  }
  el('mobileTools').onclick=()=>tools(!sheet.classList.contains('shown'));
  el('closeTools').onclick=()=>{tools(false);el('mobileTools').focus({preventScroll:true})};
  phone.addEventListener('change',()=>tools(false));
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'){tools(false);hero.classList.remove('immersive');syncScreen()}
  });
  document.addEventListener('pointerdown',event=>{
    if(!sheet.contains(event.target)&&event.target!==el('mobileTools'))tools(false);
  });
  el('bestAngle').onclick=()=>{
    const budget=el('maxCost').valueAsNumber||Infinity;
    const options=Object.keys(e.seats).filter(id=>!busy.has(id)&&!e.seats[id].limited&&
      !world.sightline(id).blocked&&!e.seats[id].access&&window.v5Price(e.seats[id].price)<=budget)
      .map(id=>({id,...world.sightline(id)})).sort((a,b)=>b.score-a.score||a.angle-b.angle);
    if(!options.length)return notify('No clear-view seats in this budget.');
    inspectSeat(options[0].id);
    hero.scrollIntoView({block:'center'});
  };
  let lastEvent,lastRate;
  function line(label,price){
    const row=document.createElement('div'),cost=document.createElement('b');
    cost.textContent=money(price); row.append(label,cost);
    return row;
  }
  function suggest(){
    if(!e||![1,2].includes(e.model))return;
    const button=el('automaticGroup');
    const candidate=adjacent(e,busy,Number(el('party').value),el('groupBudget').valueAsNumber||Infinity);
    button.disabled=!candidate;
    button.textContent=candidate?'Select recommended · '+candidate.join(', ')+' · '+
      money(candidate.reduce((sum,id)=>sum+window.v5Price(e.seats[id].price),0)):'No matching group';
  }
  el('preference').onchange=()=>{
    const count={couple:2,family:4,accessible:1}[el('preference').value];
    if(count)el('party').value=count;
    suggest();
  };
  el('party').addEventListener('change',()=>{if(['couple','family'].includes(el('preference').value))el('preference').value='view';suggest()});
  el('groupBudget').addEventListener('input',suggest);
  window.updateCinema=()=>{
    if(document.body.classList.contains('book'))suggest();
    if(!e)return;
    el('loungeTools').hidden=!viewing||e.model!==1;
    const seated=[1,2].includes(e.model);
    hero.classList.toggle('numbered',seated);
    if(!viewing) tools(false);
    const rate=[window.v5Price(0),window.v5Price(100)].join('/');
    if(lastEvent!==e||lastRate!==rate){
      if(lastEvent!==e)el('bill').open=false;
      lastEvent=e;lastRate=rate;
      const tiers=new Map();
      if(seated)for(const seat of Object.values(e.seats))tiers.set(seat.tier,window.v5Price(seat.price));
      el('priceKey').replaceChildren(...Array.from(tiers,([tier,price])=>{
        const tag=document.createElement('span');
        tag.dataset.tier=tier;tag.textContent=tier+' '+money(price);return tag;
      }));
    }
    const rows=[],limits=[];
    if(seated)for(const id of picks){
      const seat=e.seats[id];if(!seat)continue;
      if(seat.limited||world?.sightline(id)?.blocked)limits.push(id);
      rows.push(line(id+' · '+seat.tier,window.v5Price(seat.price)));
    }
    if(e.model===0&&zone&&e.seats[zone])rows.push(line(zone+' × '+qty,window.v5Price(e.seats[zone].price)*qty));
    if(el('parking').checked)rows.push(line('Parking',150));
    if(+el('drinks').value)rows.push(line('Juice × '+el('drinks').value,80*el('drinks').value));
    if(el('snack').checked)rows.push(line('Snack box',220));
    el('billItems').replaceChildren(...(rows.length?rows:['Your selection will appear here.']));
    el('viewWarning').hidden=!limits.length;
    el('viewWarning').textContent=limits.length?'Limited view · '+limits.join(', '):'';
  };
})();

// Fade controls only in a stationary, immersive preview.
(() => {
  const stage=el('hero');
  let timeout;
  function wake(){
    stage.classList.remove('idle');
    clearTimeout(timeout);
    if(!viewing||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    timeout=setTimeout(()=>{
      if(viewing&&focusId&&!stage.matches(':focus-within')&&!stage.querySelector('button:hover,input:hover'))stage.classList.add('idle');
    },3600);
  }
  for(const name of ['pointermove','pointerdown','touchstart','focusin','focusout'])stage.addEventListener(name,wake,{passive:true});
  document.addEventListener('keydown',wake);
  document.addEventListener('fullscreenchange',wake);
  new MutationObserver(wake).observe(el('seatTitle'),{childList:true});
})();
