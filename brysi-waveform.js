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
// Learn a bounded timing correction from confirmed timestamps, not from suggestions.
const lessonsKey='brysi-waveform-lessons-v1',syncedKey='brysi-public-waveform-v2:';
function lessons(){try{const data=JSON.parse(localStorage.getItem(lessonsKey)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{};}catch{return {};}}
function median(xs){if(!xs.length)return 0;const v=[...xs].sort((a,b)=>a-b),m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2;}
function learn(row,result,tracks,scale){
 const confirmed=tracks.filter(t=>Number.isFinite(t.start)&&t.start>0&&t.start*scale<result.duration).map(t=>t.start);
 const candidates=result.candidates.map(t=>t/scale),used=new Set(),offsets=[];
 for(const t of confirmed){let best=-1,dist=25;for(let i=0;i<candidates.length;i++){const d=Math.abs(t-candidates[i]);if(!used.has(i)&&d<=dist){best=i;dist=d;}}if(best>=0){used.add(best);offsets.push(t-candidates[best]);}}
 const data=lessons();data[row.id]={genre:row.genre,offsets,marks:confirmed.length,updated:Date.now()};
 const clean=Object.fromEntries(Object.entries(data).filter(([,v])=>v&&Array.isArray(v.offsets)).sort((a,b)=>b[1].updated-a[1].updated).slice(0,100));
 try{localStorage.setItem(lessonsKey,JSON.stringify(clean));}catch{}
}
function calibration(row){
 const all=Object.values(lessons()).filter(v=>v&&Array.isArray(v.offsets)),genre=all.filter(v=>v.genre===row.genre),pool=genre.flatMap(v=>v.offsets).filter(Number.isFinite),global=all.flatMap(v=>v.offsets).filter(Number.isFinite),xs=pool.length>=3?pool:global;
 if(xs.length<3)return {count:xs.length,offset:0,consistent:false};
 const m=median(xs),spread=median(xs.map(x=>Math.abs(x-m))),consistent=spread<=8;
 return {count:xs.length,offset:consistent?Math.max(-12,Math.min(12,Math.round(m))):0,consistent};
}
function publicWaveform(result){
 // 5 samples/second, capped to keep long recordings lightweight. Averaging preserves variation.
 const n=Math.max(1,Math.min(100000,Math.ceil(result.duration*5),result.peaks.length)),p=new Uint8Array(n),l=new Uint8Array(n),h=new Uint8Array(n);
 for(let i=0;i<n;i++){const from=Math.floor(i*result.peaks.length/n),to=Math.max(from+1,Math.floor((i+1)*result.peaks.length/n));let ps=0,ls=0,hs=0;for(let j=from;j<to;j++){ps+=result.peaks[j];ls+=result.low[j];hs+=result.high[j];}const count=to-from;p[i]=Math.round(ps/count);l[i]=Math.round(ls/count);h[i]=Math.round(hs/count);}
 const encode=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);};
 return {version:2,duration:result.duration,bins:n,peak:encode(p),low:encode(l),high:encode(h)};
}
async function syncPublic(row,result,force=false){
 if(!force){try{if(localStorage.getItem(syncedKey+row.id)==='yes')return;}catch{}}
 const r=await fetch('/api/mix-admin/brysi-player',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,action:'waveform',waveform:publicWaveform(result)})}),d=await r.json();
 if(!r.ok||!d.saved)throw Error(d.error||'Waveform could not be saved');
 try{localStorage.setItem(syncedKey+row.id,'yes');}catch{}
}
window.createBrysiWaveform=function(preview,row){
 const box=element('div'),zoomed=element('canvas'),overview=element('canvas'),tools=element('div'),status=element('p','Analyse this mix to see its waveform and suggested transitions.'),start=element('button','Analyse waveform'),next=element('button','Next suggestion'),previous=element('button','Previous suggestion'),zoom=element('select'),position=element('span'),more=element('details'),summary=element('summary','Suggested mix points'),suggestions=element('div');
 box.className='bp-wave-box';tools.className='bp-wave-tools';status.className='bp-wave-status';status.setAttribute('role','status');zoomed.className='bp-deck-wave';overview.className='bp-overview-wave';zoomed.setAttribute('aria-label','Scrolling zoomed waveform; tap to seek');overview.setAttribute('aria-label','Whole recording waveform; tap to seek');zoomed.setAttribute('role','img');overview.setAttribute('role','img');
 for(const button of [start,next,previous])button.type='button';next.disabled=previous.disabled=true;zoom.setAttribute('aria-label','Waveform zoom level');for(const v of [8,16,32,64])zoom.add(new Option(v+' sec',v));zoom.value='32';
 more.className='bp-wave-suggestions';more.append(summary,suggestions);more.hidden=true;tools.append(start,previous,next,zoom,position);box.append(zoomed,overview,tools,status,more);
 let data=null,disposed=false,working=false,frame=0,localFile=null,lastPaint=0,confirmedTracks=Array.isArray(row.tracks)?row.tracks:[],cal=calibration(row);
 function duration(){return Number.isFinite(preview.duration)&&preview.duration>0?preview.duration:data?.duration||0;}
 function scale(){return data&&duration()?data.duration/duration():1;}
 function candidates(){return (data?.candidates||[]).map(t=>Math.max(0,Math.min(duration(),t/scale()+cal.offset))).filter(t=>t>0&&t<duration());}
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
   ctx.strokeStyle='#8af4e8';ctx.lineWidth=1.5;for(const track of confirmedTracks){const t=track.start;if(!Number.isFinite(t)||t<from||t>to)continue;const x=xAt(t);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,axis);ctx.stroke();}ctx.strokeStyle='#ffcd71';ctx.lineWidth=1;for(const t of candidates()){if(t<from||t>to)continue;const x=xAt(t);ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,axis);ctx.stroke();ctx.setLineDash([]);}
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
 function renderSuggestions(){
  if(!data||disposed)return;cal=calibration(row);more.hidden=false;const points=candidates();summary.textContent='Suggested mix points ('+points.length+')';suggestions.replaceChildren();
  for(const t of points){const b=element('button',format(t));b.type='button';b.onclick=()=>seek(t);suggestions.append(b);}
  if(!points.length)suggestions.append(element('p','No strong changes found. Use the waveform manually.'));
  const learning=cal.count<3?'Learning from saved timestamps ('+cal.count+' matched so far).':cal.consistent?'Calibrated from '+cal.count+' saved transitions ('+(cal.offset>0?'+':'')+cal.offset+'s timing correction).':'Compared '+cal.count+' saved transitions; no reliable timing correction yet.';
  status.textContent='Orange = suggested · cyan = saved starts. '+learning;paint();
 }
 function show(result,force=false){if(disposed)return;data=result;start.textContent='Re-analyse';learn(row,result,confirmedTracks,scale());renderSuggestions();syncPublic(row,result,force).then(()=>{if(!disposed)status.textContent+=' Public waveform ready when published.';}).catch(()=>{if(!disposed)status.textContent+=' Public waveform sync failed; re-analyse to retry.';});}
 async function begin(file){if(disposed||working)return;working=true;start.disabled=true;status.textContent='Analysing MP3 on this device…';try{const result=await analyse(row.id,{file:file||localFile,url:'/api/mix-admin/brysi-player?id='+encodeURIComponent(row.id),bytes:row.bytes},p=>{if(!disposed)status.textContent='Analysing audio · '+p.progress+'% · '+format(p.seconds);});show(result,true);}catch(e){if(!disposed)status.textContent=e.message+' You can still use the player and mark times manually.';}finally{working=false;start.disabled=false;localFile=null;}}
 start.onclick=()=>begin();
 const cacheReady=cached(row.id).then(result=>{if(!disposed&&!working&&result)show(result);return result;});
 let ensured=false;
 requestAnimationFrame(paint);
 return {box,ensure(){if(ensured)return;ensured=true;cacheReady.then(result=>{if(disposed||working)return;if(result)show(result,true);else begin();});},begin(file){localFile=file;return begin(file);},train(tracks){confirmedTracks=tracks;if(data){learn(row,data,tracks,scale());renderSuggestions();}},dispose(){disposed=true;observer.disconnect();cancelAnimationFrame(frame);}};
};
})();
