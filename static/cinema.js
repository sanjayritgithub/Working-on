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
      !e.seats[id].access&&e.seats[id].price<=budget)
      .map(id=>({id,...world.sightline(id)})).sort((a,b)=>b.score-a.score||a.angle-b.angle);
    if(!options.length)return notify('No clear-view seats in this budget.');
    inspectSeat(options[0].id);
    hero.scrollIntoView({block:'center'});
  };
  let lastEvent;
  function line(label,price){
    const row=document.createElement('div'),cost=document.createElement('b');
    cost.textContent=money(price); row.append(label,cost);
    return row;
  }
  window.updateCinema=()=>{
    if(!e)return;
    const seated=[1,2].includes(e.model);
    hero.classList.toggle('numbered',seated);
    if(!viewing) tools(false);
    if(lastEvent!==e){
      lastEvent=e;
      el('bill').open=false;
      const tiers=new Map();
      if(seated)for(const seat of Object.values(e.seats))tiers.set(seat.tier,seat.price);
      el('priceKey').replaceChildren(...Array.from(tiers,([tier,price])=>{
        const tag=document.createElement('span');
        tag.dataset.tier=tier;tag.textContent=tier+' '+money(price);return tag;
      }));
    }
    const rows=[],limits=[];
    if(seated)for(const id of picks){
      const seat=e.seats[id];if(!seat)continue;
      if(seat.limited)limits.push(id);
      rows.push(line(id+' · '+seat.tier,seat.price));
    }
    if(e.model===0&&zone&&e.seats[zone])rows.push(line(zone+' × '+qty,e.seats[zone].price*qty));
    if(el('parking').checked)rows.push(line('Parking',150));
    if(el('snack').checked)rows.push(line('Snack box',220));
    el('billItems').replaceChildren(...(rows.length?rows:['Your selection will appear here.']));
    el('viewWarning').hidden=!limits.length;
    el('viewWarning').textContent=limits.length?'Limited view · '+limits.join(', '):'';
  };
})();
