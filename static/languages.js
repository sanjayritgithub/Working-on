(()=>{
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
Object.assign(words,{
'Discover':['ಅನ್ವೇಷಿಸಿ','खोजें'],'Movie teasers':['ಸಿನಿಮಾ ಟೀಸರ್‌ಗಳು','फ़िल्म टीज़र'],'Match day':['ಪಂದ್ಯದ ದಿನ','मैच का दिन'],'Movies for you':['ನಿಮಗಾಗಿ ಸಿನಿಮಾ','आपके लिए फ़िल्में'],'For you':['ನಿಮಗಾಗಿ','आपके लिए'],'Recently viewed':['ಇತ್ತೀಚೆಗೆ ನೋಡಿದವು','हाल में देखा'],'Now showing':['ಈಗ ಪ್ರದರ್ಶನದಲ್ಲಿ','अभी चल रही हैं'],'View all':['ಎಲ್ಲವನ್ನೂ ನೋಡಿ','सभी देखें'],'Show less':['ಕಡಿಮೆ ತೋರಿಸಿ','कम दिखाएँ'],'Clear search':['ಹುಡುಕಾಟ ಅಳಿಸಿ','खोज हटाएँ'],'Preview in 3D':['3D ವೀಕ್ಷಣೆ','3D में देखें'],'Available':['ಲಭ್ಯ','उपलब्ध'],'Selected':['ಆಯ್ಕೆ ಮಾಡಿದ','चयनित'],'Booked':['ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ','बुक हो गईं'],'Held':['ತಾತ್ಕಾಲಿಕ ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ','रोकी गईं'],'Find together':['ಒಟ್ಟಿಗೆ ಹುಡುಕಿ','साथ में खोजें'],'Suggest best seats':['ಉತ್ತಮ ಆಸನಗಳು','बेहतरीन सीटें सुझाएँ'],'↑ Back to 3D view':['↑ 3D ನೋಟಕ್ಕೆ ಮರಳಿ','↑ 3D में वापस'],'Get directions':['ಮಾರ್ಗ ನೋಡಿ','रास्ता देखें'],'Juice':['ಹಣ್ಣಿನ ರಸ','जूस'],'Snack box · ₹220':['ತಿಂಡಿ · ₹220','नाश्ता · ₹220'],'Parking · ₹150':['ಪಾರ್ಕಿಂಗ್ · ₹150','पार्किंग · ₹150'],
'01 Review':['01 ಪರಿಶೀಲನೆ','01 समीक्षा'],'02 Payment':['02 ಪಾವತಿ','02 भुगतान'],'03 Ticket':['03 ಟಿಕೆಟ್','03 टिकट'],'Continue to payment':['ಪಾವತಿಗೆ ಮುಂದುವರಿಯಿರಿ','भुगतान करें'],'Release seats':['ಆಸನಗಳನ್ನು ಬಿಡಿ','सीटें छोड़ें'],'Back':['ಹಿಂದೆ','पीछे'],'Ticket PDF':['ಟಿಕೆಟ್ PDF','टिकट PDF'],'Share PDF':['PDF ಹಂಚಿ','PDF साझा करें'],'Return to events':['ಕಾರ್ಯಕ್ರಮಗಳಿಗೆ ಹಿಂತಿರುಗಿ','कार्यक्रमों पर लौटें'],'✓ Booking confirmed':['✓ ಬುಕಿಂಗ್ ದೃಢಪಟ್ಟಿದೆ','✓ बुकिंग पक्की हुई'],'Booking total':['ಒಟ್ಟು','कुल राशि'],'PAID':['ಪಾವತಿಸಲಾಗಿದೆ','भुगतान हुआ'],'HELD':['ಕಾಯ್ದಿರಿಸಲಾಗಿದೆ','रोकी गईं']
});
const lng=Number(localStorage.svLanguage)||0;
if(document.querySelector('#locale'))document.querySelector('#locale').value=lng;
document.documentElement.lang=['en','kn','hi'][lng];
if(lng===1||lng===2){
 const search=document.querySelector('#search');
 if(search)search.placeholder=lng===1?'ಸಿನಿಮಾ, ಕಾರ್ಯಕ್ರಮ ಅಥವಾ ಸ್ಥಳ ಹುಡುಕಿ':'फ़िल्म, कार्यक्रम या जगह खोजें';
 function translateNode(node){
  if(node.nodeType===3){
   const text=node.data.trim().replace(/[\s↗]+$/,'');
   const key=text.replace(/\s+/g,' ');
   if(Object.hasOwn(words,key))node.data=node.data.replace(text,words[key][lng-1]);
   else if(text.startsWith('Booking total '))node.data=text.replace('Booking total',words['Booking total'][lng-1]);
  }else if(!['SCRIPT','STYLE'].includes(node.nodeName))node.childNodes.forEach(translateNode);
 }
 translateNode(document.body);
 new MutationObserver(changes=>changes.forEach(m=>m.addedNodes.forEach(translateNode))).observe(document.body,{childList:true,subtree:true});
}
})();
