const ui=id=>document.getElementById(id), params=new URLSearchParams(location.search);
const show=Number(params.get('show')),batch=params.get('batch'),money=n=>'₹'+n.toLocaleString('en-IN');
let locked=false,gateway=false,deadline=0,waiting=false,pending;
async function post(path){
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({show,batch})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error||'Booking unavailable. Check My tickets.');
 return result;
}
function clock(){
 const left=Math.max(0,Math.ceil((deadline-performance.now())/1000));
 ui('timer').textContent=deadline?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'';
 ui('pay').disabled=ui('release').disabled=locked||waiting||!left;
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
 ui('pay').hidden=ui('release').hidden=!active;
 document.body.dataset.result=rows.some(t=>t.state==='paid')?'paid':active?'active':'ended';
 ui('status').textContent=rows.length?[...new Set(rows.map(t=>t.state.toUpperCase()))].join(' / '):'Hold expired or released';
 ui('lines').replaceChildren();
 for(const t of rows){
  const line=document.createElement('p'),amount=document.createElement('b');
  amount.textContent=money(t.price);line.append(t.seat,amount);
  if(t.state==='paid'){
   const a=document.createElement('a');a.href='/receipt/'+encodeURIComponent(t.token);a.textContent='Ticket PDF';line.append(a);
   const share=document.createElement('button');share.textContent='Share PDF';
   share.onclick=()=>{if(confirm('Anyone with this QR may use it. Share only with the intended guest?'))shareTicket(a.href)};
   line.append(share);
  }
  ui('lines').append(line);
 }
 ui('total').textContent=rows.length?'Booking total '+money(rows.reduce((n,t)=>n+t.price,0)):'';
 if(!active){waiting=false;ui('note').textContent=rows.some(t=>t.state==='paid')?'Payment confirmed. Open My tickets for QR entry.':'Check My tickets for details.'}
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
ui('pay').onclick=()=>act(false);
ui('release').onclick=()=>act(true);
fetch('/events').then(r=>r.json()).then(({events})=>{
 const x=events.find(t=>t.id===show);if(x){ui('title').textContent=x.title;ui('venue').textContent=x.venue+' · '+x.when}
}).catch(error);
refresh().catch(error);
setInterval(clock,500);
setInterval(()=>{if(!locked&&!document.hidden&&(deadline||waiting))refresh().catch(error)},3500);
async function shareTicket(url){
 try{
  const r=await fetch(url);
  if(!r.ok)throw Error('This ticket is no longer available.');
  const files=[new File([await r.blob()],'SeatVerse.pdf',{type:'application/pdf'})];
  if(navigator.canShare?.({files}))await navigator.share({files,title:'SeatVerse ticket'});
  else ui('note').textContent='Download Ticket PDF and attach it in WhatsApp or email. The QR grants entry. Share only with the intended guest.';
 }catch(err){if(err.name!=='AbortError')error(err)}
}
