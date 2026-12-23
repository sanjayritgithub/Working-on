async function sendJSON(path,data){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(result.error||'Check your login, booking status or show and try again.');
 return result;
}
async function payTest(batch){
 const order=await sendJSON('/checkout',{batch});
 if(!window.Razorpay)await new Promise((ok,no)=>{
   const tag=document.createElement('script');
   tag.src='https://checkout.razorpay.com/v1/checkout.js';
   tag.onload=ok;tag.onerror=()=>no(Error('Unable to load Razorpay'));document.head.append(tag);
 });
 dlg.close();
 const checkout=new Razorpay({...order,handler:async()=>{
   for(let n=0;n<8;n++){
     await new Promise(r=>setTimeout(r,2500));
     await refresh();
     if(state.mine.some(t=>t.batch===batch&&t.state==='paid'))return wallet();
   }
   notify('Awaiting capture. Check My tickets before retrying.');
 },modal:{ondismiss:()=>wallet()}});
 checkout.on('payment.failed',()=>notify('Retry within the remaining hold time.'));
 checkout.open();
}
async function gift(token){
 const contact=prompt('Registered email or mobile with +91');
 if(!contact||!confirm('Transfer permanently to '+contact+'? Your QR will stop working. Transferred tickets are final.'))return;
 await sendJSON('/ticket/transfer',{token,contact});await wallet();
}
function features(id){
 const s=e.seats[id];
 return [s.r/Math.max(1,e.rows-1),Math.abs((s.c+.5)/e.cols-.5)*2,s.price/Math.max(1,e.base*4)];
}
function learn(){
 if(!focusId||!e.model)return notify('Preview a numbered seat first.');
 const key='svPreferences'+e.model;
 const history=JSON.parse(localStorage.getItem(key)||'[]');
 localStorage.setItem(key,JSON.stringify([...history,features(focusId)].slice(-30)));
 notify('Preference saved on this device');
}
function recommend(){
 if(!e.model)return notify('Use Best view for concert blocks');
 const history=JSON.parse(localStorage.getItem('svPreferences'+e.model)||'[]');
 const samples=history.length?history:[[.58,0,.5]];
 const budget=Number(document.querySelector('#maxCost').value)||Infinity;
 const ranked=Object.keys(e.seats).filter(id=>!busy.has(id)&&!e.seats[id].limited&&e.seats[id].price<=budget)
 .map(id=>{const f=features(id);return [Math.min(...samples.map(s=>s.reduce((sum,v,i)=>sum+(v-f[i])**2,0))),id]}).sort((a,b)=>a[0]-b[0]);
 if(!ranked.length)return notify('No match within budget');
 inspectSeat(ranked[0][1]);
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(console.warn);
async function openPhoto(){
 const id=e.model?focusId:zone;
 if(!id)return notify('Preview a position first');
 (await import('./photo.js')).photo(e.venue,id,e.city);
}
