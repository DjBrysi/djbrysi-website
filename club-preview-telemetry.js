(()=>{
'use strict';
for(const id of ['player','preview-audio']){
 const audio=document.getElementById(id);if(!audio)continue;
 let reported=false,last='';
 audio.addEventListener('loadstart',()=>{reported=false;last=''});
 audio.addEventListener('ended',()=>{reported=false});
 audio.addEventListener('playing',()=>{
  try{
   const u=new URL(audio.currentSrc||audio.src,location.href);
   const id=u.searchParams.get('id');
   if(u.origin!==location.origin||u.pathname!=='/api/members/audio'||!id||!/^\d{1,20}$/.test(id))return;
   if(reported&&last===id)return;
   reported=true;last=id;
   fetch('/api/members/preview-activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,event:crypto.randomUUID()}),keepalive:true}).catch(()=>{});
  }catch{/* Telemetry must never interrupt playback. */}
 });
}
})();