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
const words={
 'Sign in':['ಲಾಗಿನ್','लॉग इन'],'Saved':['ಉಳಿಸಿದವು','सहेजे गए'],'My tickets':['ನನ್ನ ಟಿಕೆಟ್‌ಗಳು','मेरे टिकट'],
 'Book tickets':['ಟಿಕೆಟ್ ಕಾಯ್ದಿರಿಸಿ','टिकट बुक करें'],'Movies':['ಸಿನಿಮಾ','फ़िल्में'],'Concerts':['ಸಂಗೀತ','संगीत'],
 'Stand-up':['ಹಾಸ್ಯ','कॉमेडी'],'Sports':['ಕ್ರೀಡೆ','खेल'],'Theatre':['ನಾಟಕ','नाटक'],
 '2D map':['2D ನಕ್ಷೆ','2D नक्शा'],'3D view':['3D ನೋಟ','3D दृश्य'],'Exit booking':['ಹಿಂತಿರುಗಿ','वापस'],
 'Front view':['ಮುಂಭಾಗ','सामने'],'Full map':['ಪೂರ್ಣ ನಕ್ಷೆ','पूरा नक्शा'],'Find adjacent seats':['ಪಕ್ಕದ ಆಸನಗಳು','साथ की सीटें'],
 'Recommend':['ಶಿಫಾರಸು','सुझाव'],'Like view':['ಇಷ್ಟ','पसंद'],'Overview':['ಒಟ್ಟುನೋಟ','अवलोकन'],
 'Transfer':['ವರ್ಗಾಯಿಸಿ','ट्रांसफ़र'],'Cancel ticket':['ರದ್ದುಮಾಡಿ','रद्द करें'],'Release':['ಬಿಡುಗಡೆ','छोड़ें'],
 'Simulate payment':['ಮಾದರಿ ಪಾವತಿ','नमूना भुगतान'],'Hold & review':['ಕಾಯ್ದಿರಿಸಿ','सीट रोकें'],
 'Choose show':['ಪ್ರದರ್ಶನ ಆಯ್ಕೆ','शो चुनें'],'Next seat':['ಮುಂದಿನ ಆಸನ','अगली सीट'],'Change city':['ನಗರ ಬದಲಿಸಿ','शहर बदलें']
};
Object.assign(words,{
 "Sign in / Sign up":["ಲಾಗಿನ್ / ನೋಂದಣಿ","लॉग इन / पंजीकरण"],"Sign in or sign up":["ಲಾಗಿನ್ ಅಥವಾ ನೋಂದಣಿ","लॉग इन या पंजीकरण"],"Password sign in":["ಪಾಸ್‌ವರ್ಡ್ ಲಾಗಿನ್","पासवर्ड से लॉग इन"],"Mobile OTP":["ಮೊಬೈಲ್ ಒಟಿಪಿ","मोबाइल ओटीपी"],"Email OTP":["ಇಮೇಲ್ ಒಟಿಪಿ","ईमेल ओटीपी"],"Send OTP":["ಒಟಿಪಿ ಕಳುಹಿಸಿ","ओटीपी भेजें"],"Use password":["ಪಾಸ್‌ವರ್ಡ್ ಬಳಸಿ","पासवर्ड का उपयोग करें"],"Forgot password?":["ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?","पासवर्ड भूल गए?"],"Sign out":["ಲಾಗ್ ಔಟ್","लॉग आउट"],"My account":["ನನ್ನ ಖಾತೆ","मेरा खाता"],"Account":["ಖಾತೆ","खाता"],"Resend code":["ಮತ್ತೆ ಕಳುಹಿಸಿ","फिर से भेजें"],"Close":["ಮುಚ್ಚಿ","बंद करें"],"Booking help":["ಬುಕಿಂಗ್ ಸಹಾಯ","बुकिंग सहायता"],"Payments":["ಪಾವತಿಗಳು","भुगतान"],"Seat holds":["ತಾತ್ಕಾಲಿಕ ಕಾಯ್ದಿರಿಸುವಿಕೆ","सीट होल्ड"],"Explore":["ಅನ್ವೇಷಿಸಿ","खोजें"],"Saved events":["ಉಳಿಸಿದ ಕಾರ್ಯಕ್ರಮಗಳು","सहेजे गए इवेंट"],"Back to top ↑":["ಮೇಲಕ್ಕೆ ↑","ऊपर जाएँ ↑"],"View from seat":["ಆಸನದ ನೋಟ","सीट से दृश्य"],"Row":["ಸಾಲು","पंक्ति"],"Party":["ಜನರು","लोग"],"Change venue / time":["ಸ್ಥಳ ಅಥವಾ ಸಮಯ ಬದಲಿಸಿ","स्थान या समय बदलें"],"360° photo":["360° ಚಿತ್ರ","360° फ़ोटो"],"Verify":["ಪರಿಶೀಲಿಸಿ","सत्यापित करें"],"No bookings yet.":["ಇನ್ನೂ ಬುಕಿಂಗ್ ಇಲ್ಲ.","अभी कोई बुकिंग नहीं।"]
});
const lng=Number(localStorage.svLanguage)||0;
document.querySelector('#locale').value=lng;
document.documentElement.lang=['en','kn','hi'][lng];
if(lng){
 function translateNode(node){
  if(node.nodeType===3){
   const text=node.data.trim().replace(/[\s↗]+$/,'');
   if(Object.hasOwn(words,text))node.data=node.data.replace(text,words[text][lng-1]);
  }else if(!['SCRIPT','STYLE'].includes(node.nodeName))node.childNodes.forEach(translateNode);
 }
 translateNode(document.body);
 new MutationObserver(changes=>changes.forEach(m=>m.addedNodes.forEach(translateNode))).observe(document.body,{childList:true,subtree:true});
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(console.warn);
async function openPhoto(){
 const id=e.model?focusId:zone;
 if(!id)return notify('Preview a position first');
 (await import('./photo.js')).photo(e.venue,id);
}
