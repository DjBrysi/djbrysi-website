/* Admin-only, locally analysed waveform. The recording never leaves the existing website/browser. */
(()=>{
'use strict';
const cache=new Map(),pending=new Map();
function dbOpen(){return new Promise((resolve,reject)=>{const req=indexedDB.open('brysi-audio-analysis',1);req.onupgradeneeded=()=>req.result.createObjectStore('waveforms');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function cached(id){if(cache.has(id))return cache.get(id);try{const db=await dbOpen();return await new Promise((resolve,reject)=>{const tx=db.transaction('waveforms','readonly'),r=tx.objectStore('waveforms').get(id);r.onsuccess=()=>{if(r.result)cache.set(id,r.result);resolve(r.result||null);};r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();});}catch{return null;}}
async function persist(id,value){cache.set(id,value);try{const db=await dbOpen();const tx=db.transaction('waveforms','readwrite');tx.objectStore('waveforms').put(value,id);tx.oncomplete=tx.onerror=()=>db.close();}catch{}}
function analyse(id,input,notify){
 if(pending.has(id)){const p=pending.get(id);p.listeners.add(notify);return p.promise;}
 const listeners=new Set([notify]),worker=new Worker('/brysi-waveform-worker.js?v=1');let entry;
 const promise=new Promise((resolve,reject)=>{
  worker.onmessage=e=>{const data=e.data;if(data.type==='progress'){listeners.forEach(fn=>fn(data));return;}worker.terminate();pending.delete(id);if(data.type==='done'){persist(id,data);resolve(data);}else reject(Error(data.message||'Audio analysis failed.'));};
  worker.onerror=e=>{worker.terminate();pending.delete(id);reject(Error(e.message||'Waveform worker failed.'));};
  worker.postMessage(input);
 });
 entry={promise,listeners};pending.set(id,entry);return promise;
}
const element=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
const format=t=>{t=Math.max(0,Math.floor(t||0));const h=Math.floor(t/3600),m=Math.floor(t/60)%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(t%60).padStart(2,'0');};
window.createBrysiWaveform=function(preview,row){
 const box=element('div'),zoomed=element('canvas'),overview=element('canvas'),tools=element('div'),status=element('p','Analyse this mix to see its waveform and suggested transitions.'),start=element('button','Analyse waveform'),next=element('button','Next suggestion'),previous=element('button','Previous suggestion'),zoom=element('select'),position=element('span'),more=element('details'),summary=element('summary','Suggested mix points'),suggestions=element('div');
 box.className='bp-wave-box';tools.className='bp-wave-tools';status.className='bp-wave-status';status.setAttribute('role','status');zoomed.className='bp-deck-wave';overview.className='bp-overview-wave';zoomed.setAttribute('aria-label','Scrolling zoomed waveform; tap to seek');overview.setAttribute('aria-label','Whole recording waveform; tap to seek');zoomed.setAttribute('role','img');overview.setAttribute('role','img');
 for(const button of [start,next,previous])button.type='button';next.disabled=previous.disabled=true;zoom.setAttribute('aria-label','Waveform zoom level');for(const v of [8,16,32,64])zoom.add(new Option(v+' sec',v));zoom.value='32';
 more.className='bp-wave-suggestions';more.append(summary,suggestions);more.hidden=true;tools.append(start,previous,next,zoom,position);box.append(zoomed,overview,tools,status,more);
 let data=null,disposed=false,working=false,frame=0,localFile=null,lastPaint=0;
 function duration(){return Number.isFinite(preview.duration)&&preview.duration>0?preview.duration:data?.duration||0;}
 function scale(){return data&&duration()?data.duration/duration():1;}
 function candidates(){return (data?.candidates||[]).map(t=>t/scale());}
 function seek(t){if(!duration())return;try{preview.currentTime=Math.max(0,Math.min(duration(),t));}catch{}paint();}
 function dims(canvas){const w=Math.max(1,Math.round(canvas.clientWidth* Math.min(devicePixelRatio||1,2))),h=Math.max(1,Math.round(canvas.clientHeight*Math.min(devicePixelRatio||1,2)));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}return [w,h];}
 function waveform(canvas,from,to,whole){
  const [w,h]=dims(canvas),ctx=canvas.getContext('2d');if(!ctx)return;ctx.clearRect(0,0,w,h);ctx.fillStyle='#0d0716';ctx.fillRect(0,0,w,h);const span=to-from||1;
  const xAt=t=>(t-from)/span*w,mid=whole?h/2:h*.43,axis=whole?h:h*.86;
  if(data){
   const widths=whole?1:Math.max(1.5,w*data.bin/span/scale());const step=whole?1:Math.max(2,Math.floor(widths));
   for(let x=0;x<w;x+=step){const t=from+x/w*span,i=Math.max(0,Math.floor(t*scale()/data.bin)),end=Math.min(data.peaks.length,Math.max(i+1,Math.ceil((from+(x+step)/w*span)*scale()/data.bin)));let peak=0,low=0,high=0;if(t<0||t>duration())continue;
    for(let j=i;j<end;j++){peak=Math.max(peak,data.peaks[j]);low=Math.max(low,data.low[j]);high=Math.max(high,data.high[j]);}
    const amp=peak/255*axis*.49;ctx.fillStyle=low>high*1.15?'#ff963f':high>low*1.15?'#c85bff':'#d987ef';ctx.fillRect(x,mid-amp,Math.max(1,step-0.4),Math.max(1,amp*2));
   }
   ctx.strokeStyle='#ffcd71';ctx.lineWidth=1;for(const t of candidates()){if(t<from||t>to)continue;const x=xAt(t);ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,axis);ctx.stroke();ctx.setLineDash([]);}
  }else{ctx.fillStyle='#a995b6';ctx.font='12px system-ui';ctx.textAlign='center';ctx.fillText(whole?'Whole mix overview':'Waveform will appear after analysis',w/2,h/2+4);}
  if(!whole){const tick=span<=8?1:span<=16?2:span<=32?4:8;ctx.fillStyle='#dfcbe8';ctx.font=Math.max(10,Math.round(h*.12))+'px system-ui';ctx.textAlign='center';for(let t=Math.ceil(Math.max(0,from)/tick)*tick;t<=Math.min(duration(),to);t+=tick){const x=xAt(t);ctx.fillRect(x,axis,1,3);ctx.fillText(format(t),x,h-2);}}
  const play=whole?xAt(preview.currentTime||0):w/2;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(play,0);ctx.lineTo(play,axis);ctx.stroke();
  if(whole&&data){const z=Number(zoom.value),left=xAt((preview.currentTime||0)-z/2),right=xAt((preview.currentTime||0)+z/2);ctx.strokeStyle='#fff9';ctx.lineWidth=1;ctx.strokeRect(Math.max(0,left),1,Math.max(0,Math.min(w,right)-Math.max(0,left)),h-2);}
 }
 function paint(){if(disposed||!box.isConnected||!box.clientWidth)return;const z=Number(zoom.value),t=preview.currentTime||0;waveform(zoomed,t-z/2,t+z/2,false);waveform(overview,0,duration()||1,true);position.textContent=format(t)+' / '+format(duration());let c=candidates();previous.disabled=!c.some(x=>x<t-1);next.disabled=!c.some(x=>x>t+1);}
 function animate(now=0){frame=0;if(now-lastPaint>=80){lastPaint=now;paint();}if(!disposed&&!preview.paused&&!preview.ended)frame=requestAnimationFrame(animate);}
 function stop(){cancelAnimationFrame(frame);frame=0;paint();}
 preview.addEventListener('play',()=>{if(!frame)animate();});for(const ev of ['pause','ended'])preview.addEventListener(ev,stop);for(const ev of ['seeking','seeked','loadedmetadata','durationchange','timeupdate'])preview.addEventListener(ev,paint);
 const observer=new ResizeObserver(paint);observer.observe(box);zoom.onchange=paint;
 zoomed.onclick=e=>{const r=zoomed.getBoundingClientRect();if(data&&r.width)seek((preview.currentTime||0)+(e.clientX-r.left-r.width/2)/r.width*Number(zoom.value));};
 overview.onclick=e=>{const r=overview.getBoundingClientRect();if(data&&r.width)seek((e.clientX-r.left)/r.width*duration());};
 next.onclick=()=>{const x=candidates().find(t=>t>(preview.currentTime||0)+1);if(x!==undefined)seek(x);};previous.onclick=()=>{const x=candidates().filter(t=>t<(preview.currentTime||0)-1).pop();if(x!==undefined)seek(x);};
 function show(result){if(disposed)return;data=result;start.textContent='Re-analyse';more.hidden=false;summary.textContent='Suggested mix points ('+data.candidates.length+')';suggestions.replaceChildren();for(const t of data.candidates){const b=element('button',format(t/scale()));b.type='button';b.onclick=()=>{seek(t/scale());};suggestions.append(b);}if(!data.candidates.length)suggestions.append(element('p','No strong changes found. Use the waveform to locate transitions manually.'));status.textContent='Waveform ready. Orange dashed markers are possible mix points — listen and verify before marking.';paint();}
 async function begin(file){if(disposed||working)return;working=true;start.disabled=true;status.textContent='Analysing MP3 on this device…';try{const result=await analyse(row.id,{file:file||localFile,url:'/api/mix-admin/brysi-player?id='+encodeURIComponent(row.id),bytes:row.bytes},p=>{if(!disposed)status.textContent='Analysing audio · '+p.progress+'% · '+format(p.seconds);});show(result);}catch(e){if(!disposed)status.textContent=e.message+' You can still use the player and mark times manually.';}finally{working=false;start.disabled=false;localFile=null;}}
 start.onclick=()=>begin();
 cached(row.id).then(result=>{if(!disposed&&!working&&result)show(result);});
 requestAnimationFrame(paint);
 return {box,begin(file){localFile=file;return begin(file);},dispose(){disposed=true;observer.disconnect();cancelAnimationFrame(frame);}};
};
})();
