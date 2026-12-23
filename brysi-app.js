// Installable DJ Brysi app: offline page plus the "Get the app" card. The card stays hidden inside the installed app.
(()=>{'use strict';
if('serviceWorker'in navigator)window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js').catch(()=>{});});
const card=document.getElementById('get-the-app'),steps=document.getElementById('app-steps'),button=document.getElementById('app-install'),top=document.getElementById('app-top');if(!card||!steps||!button)return;
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)return;
const ua=navigator.userAgent,ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
const guide=/FBAN|FBAV|FB_IAB|Instagram/.test(ua)?'You are inside another app’s browser. Open www.djbrysi.co.uk in '+(ios?'Safari':'Chrome or Samsung Internet')+' first, then come back to this card.'
 :ios?'On iPhone or iPad: tap Share, choose Add to Home Screen, then tap Add.'
 :/SamsungBrowser/.test(ua)?'In Samsung Internet: open the menu, choose Add to (or Add page to), then Home screen.'
 :/Android/.test(ua)?'Open your browser menu, then choose Install app or Add to Home screen.'
 :'On a computer, use Chrome or Edge and look for the install icon in the address bar. On a phone, open www.djbrysi.co.uk and come back to this card.';
let offer=null;
function show(message){steps.textContent=message;button.hidden=!offer;}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();offer=event;show('One tap and it is on your home screen.');});
window.addEventListener('appinstalled',()=>{offer=null;if(top)top.hidden=true;show('Installed. Look for DJ Brysi with your other apps.');});
async function install(){const current=offer;if(!current)return;offer=null;button.disabled=true;try{await current.prompt();const {outcome}=await current.userChoice;show(outcome==='accepted'?'Installing. Look for DJ Brysi with your other apps.':guide);}catch{show(guide);}finally{button.disabled=false;}}
button.onclick=install;
// The header button installs straight away when the browser allows it; otherwise its link leads to the steps below.
if(top)top.addEventListener('click',event=>{if(!offer)return;event.preventDefault();install();});
show(guide);for(const e of document.querySelectorAll('[data-get-app]'))e.hidden=false;
})();
