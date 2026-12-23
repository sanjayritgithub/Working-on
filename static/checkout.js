const ui=id=>document.getElementById(id), params=new URLSearchParams(location.search);
const show=Number(params.get('show')),batch=params.get('batch'),money=n=>'₹'+n.toLocaleString('en-IN');
let stage=0, monitorUntil=Date.now()+180000;
let locked=false,gateway=false,deadline=0,waiting=false,pending;
async function post(path,extra={}){
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({show,batch,...extra})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error||'Booking unavailable. Check My tickets.');
 return result;
}
function clock(){
 const left=Math.max(0,Math.ceil((deadline-performance.now())/1000));
 ui('timer').textContent=deadline?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'';
 ui('proceed').disabled=ui('pay').disabled=ui('release').disabled=locked||waiting||!left;
}
function error(err){ui('note').textContent=err.message||'Check your connection.'}
async function sync(){
 const s=await post('/api/state');
 const rows=s.mine.filter(t=>t.batch===batch&&Number(t.show)===show);
 gateway=s.gateway;
 const active=rows.length&&rows.every(t=>t.state==='held');
 deadline=active?performance.now()+1000*(Math.min(...rows.map(t=>t.until))-s.now):0;
 ui('mode').textContent=s.live?'RAZORPAY · LIVE':gateway?'RAZORPAY TEST':'SIMULATION · NO REAL CHARGE';
 ui('pay').textContent=s.live?'Pay with Razorpay':gateway?'Pay with Razorpay · Test':'Simulate payment';

 document.body.dataset.result=rows.some(t=>t.state==='paid')?'paid':active?'active':'ended';
 if(document.body.dataset.result==='paid')stage=2;
 else if(stage===2)stage=0;
 ui('confirmed').hidden=stage!==2;
 ui('proceed').hidden=!active||stage!==0;
 ui('release').hidden=!active||stage!==0;
 ui('back').hidden=!active||stage!==1||waiting;
 ui('methods').hidden=ui('pay').hidden=!active||stage!==1;
 const parts=s.siblings||[];
 ui('split').hidden=gateway||!active||stage!==0||parts.length>0;
 ui('separate7').hidden=!active||stage!==0||rows.length<2||parts.length>0;
 const group=ui('parts7');
 group.hidden=!parts.length;
 if(parts.length){
   group.replaceChildren('Separate payments · select a ticket on this device');
   for(const item of s.mine.filter(t=>parts.includes(t.batch))){
     const link=document.createElement('a');
     link.href='/static/checkout.html?show='+show+'&batch='+encodeURIComponent(item.batch);
     link.textContent=item.seat+' · '+money(item.price)+' · '+item.state;
     link.style.cssText='display:block;padding:12px;margin:6px 0;border-radius:10px;background:#222532';
     if(item.batch===batch)link.setAttribute('aria-current','page');
     group.append(link);
   }
 }
 ui('methods').textContent=gateway?'Razorpay will show available methods, including eligible UPI, cards and net banking.':'Demo checkout. No funds will be transferred.';
 document.querySelectorAll('#flow span').forEach((node,i)=>{
   node.className=i<stage?'done':i===stage?'current':'';
   if(i===stage)node.setAttribute('aria-current','step');else node.removeAttribute('aria-current');
 });
 ui('status').textContent=rows.length?[...new Set(rows.map(t=>t.state.toUpperCase()))].join(' / '):'Hold expired or released';
 if(ui('lines').dataset.snapshot!==JSON.stringify(rows)){
 ui('lines').dataset.snapshot=JSON.stringify(rows);
 ui('lines').replaceChildren();
 for(const t of rows){
  const line=document.createElement('p'),amount=document.createElement('b');
  amount.textContent=money(t.price);line.append(t.seat,amount);
  if(t.state==='paid'){
   if(!gateway&&!t.service_fee&&!t.saved&&!t.seat.includes(' + ')){
     const upgrade=document.createElement('button');
     upgrade.textContent='Check demo upgrades';
     upgrade.onclick=async()=>{
       try{
         const {options}=await post('/api/upgrade',{token:t.token});
         if(!options.length){upgrade.textContent='No upgrades available';return}
         const select=document.createElement('select');
         select.setAttribute('aria-label','Upgrade seat');
         for(const [diff,id] of options)select.add(new Option(id+' · +'+money(diff),id));
         const apply=document.createElement('button');apply.textContent='Simulate upgrade';
         apply.onclick=async()=>{
           const [difference,seat]=options[select.selectedIndex];
           if(!confirm('Replace '+t.seat+' with '+seat+' for '+money(difference)+' extra in demo mode? Your current QR will expire.'))return;
           try{await post('/api/upgrade',{token:t.token,difference,seat});await refresh()}catch(err){error(err)}
         };
         upgrade.replaceWith(select,apply);
       }catch(err){error(err)}
     };
     line.append(upgrade);
   }
   const qr=document.createElement('img');
   qr.src='/qr/'+encodeURIComponent(t.token);qr.alt='Entry QR for '+t.seat;
   const notice=document.createElement('button');notice.textContent='Send confirmation & reminder';
   notice.onclick=async()=>{try{await post('/notices/'+t.token);notice.disabled=true;notice.textContent='Reminder scheduled'}catch{notice.textContent='Requires sign-in and delivery setup'}};
   if(s.notices)line.append(notice);
   const cal=document.createElement('a');cal.href='/calendar/'+encodeURIComponent(t.token);cal.textContent='Add to calendar';line.append(cal);
   line.append(qr,...experience.walletLinks(s.wallets||[],t.token));
   const a=document.createElement('a');a.href='/receipt/'+encodeURIComponent(t.token);a.textContent='Ticket PDF';line.append(a);
   const share=document.createElement('button');share.textContent='Share PDF';
   share.onclick=()=>{if(confirm('Anyone with this QR may use it. Share only with the intended guest?'))shareTicket(a.href)};
   line.append(share);
  }
  ui('lines').append(line);
 }
 }
 if(rows.length){
   const fees=rows.reduce((sum,r)=>sum+(r.service_fee||0),0),tax=rows.reduce((sum,r)=>sum+(r.tax||0),0);
   ui('fees5').textContent='Tickets & extras ₹'+(rows.reduce((sum,r)=>sum+r.price,0)-fees-tax)+' · Convenience ₹'+fees+' · Tax ₹'+tax+(rows.some(r=>r.saved)?' · Saved ₹'+rows.reduce((v,r)=>v+(r.saved||0),0):'');
 }
 ui('total').textContent=rows.length?'Booking total '+money(rows.reduce((n,t)=>n+t.price,0)):'';
 if(!active){waiting=false;ui('note').textContent=rows.some(t=>t.state==='paid')?'Keep your QR private. Present one code per guest at entry.':'Check My tickets for details.'}
 if(s.refunds?.length){
   ui('note').textContent=s.refunds.map(r=>(r.late?'Late payment refund ':'Refund ')+money(r.amount/100)+' · '+r.status).join(' / ');
 }else if(gateway&&!rows.length){
   ui('note').textContent='No active tickets. If charged, check payment status before trying again.';
 }
 clock();
}
function refresh(){return pending??=sync().finally(()=>pending=null)}
async function act(release){
 if(locked||waiting)return;
 locked=true;clock();
 try{
  await refresh();
  if(deadline<=performance.now())return;
  if(release||!gateway){await post(release?'/api/release':'/api/pay');return}
  if(!window.Razorpay)await new Promise((ok,no)=>{
   const tag=document.createElement('script');tag.src='https://checkout.razorpay.com/v1/checkout.js';
   tag.onload=ok;tag.onerror=()=>no(Error('Checkout failed to load.'));document.head.append(tag);
  });
  const order=await post('/checkout');
  await new Promise(resolve=>{
   const checkout=new Razorpay({...order,handler:()=>{waiting=true;ui('note').textContent='Waiting for server confirmation. Check My tickets before retrying.';resolve()},modal:{ondismiss:resolve}});
   checkout.on('payment.failed',()=>error(Error('Payment failed. Retry while the hold is active.')));
   checkout.open();
  });
 }catch(err){error(err)}finally{locked=false;await refresh().catch(error);clock()}
}
ui('separate7').onclick=async()=>{
 if(locked||waiting||!confirm('Separate this booking into individual payments on this device? Each seat confirms separately. Extras stay with the first ticket. Unpaid seats expire on the original timer. This cannot be undone.'))return;
 locked=true;clock();
 try{await post('/api/separate');await refresh()}catch(err){error(err)}finally{locked=false;clock()}
};
ui('proceed').onclick=()=>{if(!locked){stage=1;refresh().catch(error)}};
ui('back').onclick=()=>{if(!locked&&!waiting){stage=0;refresh().catch(error)}};
ui('pay').onclick=()=>{if(stage===1)act(false)};
ui('release').onclick=()=>act(true);
fetch('/events').then(r=>r.json()).then(({events})=>{
 const x=events.find(t=>t.id===show);if(x){ui('title').textContent=x.title;ui('venue').textContent=x.venue+' · '+x.when;ui('venue').append(' · ',experience.directions(x))}
}).catch(error);
window.addEventListener('online',()=>refresh().catch(error));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh().catch(error)});
refresh().catch(error);
setInterval(clock,500);
setInterval(()=>{if(!locked&&!document.hidden&&(deadline||waiting||(gateway&&Date.now()<monitorUntil)))refresh().catch(error)},3500);
async function shareTicket(url){
 try{
  const r=await fetch(url);
  if(!r.ok)throw Error('This ticket is no longer available.');
  const files=[new File([await r.blob()],'SeatVerse.pdf',{type:'application/pdf'})];
  if(navigator.canShare?.({files}))await navigator.share({files,title:'SeatVerse ticket'});
  else ui('note').textContent='Download Ticket PDF and attach it in WhatsApp or email. The QR grants entry. Share only with the intended guest.';
 }catch(err){if(err.name!=='AbortError')error(err)}
}
