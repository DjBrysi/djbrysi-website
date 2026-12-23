/* Keep deep links aligned while asynchronous sections above them change height. */
(()=>{
 'use strict';
 const main=document.querySelector('main'), header=document.getElementById('b3bar');
 if(!main)return;
 let watcher,frame=0,timer=0,requested='';
 function stop(){
   watcher?.disconnect();watcher=undefined;
   if(frame)cancelAnimationFrame(frame);frame=0;
   clearTimeout(timer);timer=0;requested='';
 }
 function align(){
   frame=0;
   if(!requested||location.hash!==requested){stop();return;}
   let target;
   try{target=document.getElementById(decodeURIComponent(requested.slice(1)));}catch{return;}
   if(target&&main.contains(target)&&target.getClientRects().length)
      target.scrollIntoView({block:'start',behavior:'instant'});
 }
 function schedule(){if(requested&&!frame)frame=requestAnimationFrame(align);}
 function begin(){
   stop();
   if(!location.hash)return;
   let target;
   try{target=document.getElementById(decodeURIComponent(location.hash.slice(1)));}catch{return;}
   // Do not interfere with dialogs, arbitrary hashes or the audio player's own seeking.
   if(!target||!main.contains(target))return;
   requested=location.hash;
   if('ResizeObserver' in window){
     watcher=new ResizeObserver(schedule);
     watcher.observe(main);
     if(header)watcher.observe(header);
     for(const section of main.children)watcher.observe(section);
   }
   schedule();
   timer=setTimeout(stop,12000);
 }
 // Any intentional user interaction takes precedence over automatic alignment.
 for(const type of ['wheel','touchstart','pointerdown']) window.addEventListener(type,stop,{passive:true,capture:true});
 window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' ','Escape','Tab'].includes(e.key))stop();},true);
 window.addEventListener('hashchange',begin);
 window.addEventListener('load',schedule,{once:true});
 document.addEventListener('click',e=>{
   const a=e.target.closest('a[href^="#"]');
   if(a&&!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&a.hash===location.hash)begin();
 });
 begin();
})();
