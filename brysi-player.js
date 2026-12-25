(()=>{'use strict';const $=id=>document.getElementById(id),shell=$('brysi-player-anchor'),panel=$('brysi-player'),audio=$('bp-audio');if(!shell||!panel||!audio)return;
const art={logo:'/brysi-logo.png','pier-1':'/brysi-pier-mixes-1-front.jpg',favourites:'/favourites.png'},api='/api/brysi-player';const customArt=(row,side,small)=>api+'?id='+encodeURIComponent(row.id)+'&artwork='+side+(small?'&size=small':'');const cover=(row,small)=>row.comingSoon?'/pier-mixes-2-front.webp':row.artwork==='custom'?customArt(row,'1',small):art[row.artwork]||art.logo;let pendingSeek=null,rows=[],index=-1,active=false,visible=true,frame;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
// A cover keeps being asked for until it arrives. A slow copy is never thrown away: a second copy is asked for
// alongside it and whichever arrives first is shown. A newer request for the same image wins.
const coverRequests=new WeakMap(),coverWaits=[6000,8000,10000,15000],coverPending=new Set();
function loadCover(img,src,{fallback,stall=true,done,shown}={}){
 const request={},current=()=>coverRequests.get(img)===request;let tries=0,errors=0,timer,finished=false;coverRequests.set(img,request);img.dataset.cover='loading';
 const release=()=>{const f=done;done=null;f?.();};
 const finish=()=>{finished=true;clearTimeout(timer);coverPending.delete(retryNow);release();};
 const show=()=>{if(finished)return;finish();if(!current())return;img.onload=img.onerror=null;delete img.dataset.cover;shown?.();};
 const watch=()=>{clearTimeout(timer);if(stall)timer=setTimeout(another,coverWaits[Math.min(tries,coverWaits.length-1)]);};
 const failed=()=>{if(finished)return;if(!current())return finish();errors++;
  if(errors===3&&fallback){img.onload=img.onerror=null;img.src=fallback;delete img.dataset.cover;}
  release();clearTimeout(timer);if(errors<6)timer=setTimeout(another,Math.min(30000,600*2**errors));};
 function another(){if(finished)return;if(!current()||stall&&img.isConnected===false)return finish();release();
  if(tries>=10)return;tries++;const copy=new Image();
  copy.onload=()=>{if(finished)return;if(!current())return finish();img.onload=img.onerror=null;img.src=copy.src;show();};copy.onerror=failed;
  copy.src=src+(src.includes('?')?'&':'?')+'retry='+tries;watch();}
 const retryNow=()=>{tries=Math.min(tries,7);errors=Math.min(errors,3);another();};
 if(stall)coverPending.add(retryNow);
 img.onload=show;img.onerror=failed;img.src=src;watch();
}
// Covers still missing are asked for again when the connection returns or the visitor comes back to the page.
const retryCovers=()=>{for(const retry of [...coverPending])retry();};
window.addEventListener('online',retryCovers);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')retryCovers();});
// Library covers start shortly before they scroll into view, a few at a time so each one finishes sooner.
const coverQueue=[];let coversLoading=0,coversSeen=false;
// The recording's length is fetched once the first covers are in, so audio does not compete with them.
function audioDetails(){const audio=$('bp-audio');if(audio&&audio.preload==='none')audio.preload='metadata';}
setTimeout(audioDetails,10000);
function nextCovers(){while(coversLoading<6&&coverQueue.length){const {img,src}=coverQueue.shift();if(img.isConnected===false)continue;coversLoading++;coversSeen=true;loadCover(img,src,{fallback:art.logo,done:()=>{coversLoading--;nextCovers();}});}if(!coversLoading&&coversSeen)audioDetails();}
const coverStarts=new WeakMap(),coverObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){coverObserver.unobserve(e.target);const src=coverStarts.get(e.target);coverStarts.delete(e.target);if(src)coverQueue.push({img:e.target,src});}nextCovers();},{rootMargin:'800px 0px'}):null;
function loadCoverWhenNear(img,src){img.dataset.cover='loading';if(!coverObserver)return loadCover(img,src,{fallback:art.logo});coverStarts.set(img,src);coverObserver.observe(img);}
// Shows the small copy straight away, then swaps in the full-size cover once it has arrived.
function loadLargeCover(img,small,full){
 loadCover(img,small);if(full===small)return;
 const request=coverRequests.get(img),loader=new Image();
 loadCover(loader,full,{stall:false,shown:()=>{if(coverRequests.get(img)!==request)return;coverRequests.set(img,{});img.onload=img.onerror=null;delete img.dataset.cover;img.src=loader.src;}});
}
let backShowing=false;const coverDialog=$('bp-cover-dialog'),coverImage=$('bp-art'),largeCover=$('bp-cover-large');
function displayCover(animate=false){
 const row=rows[index];if(!row)return;const hasBack=!!row.has_back||!!knownBack[row.id];if(!hasBack)backShowing=false;
 const src=small=>backShowing?(row.has_back?customArt(row,'back',small):knownBack[row.id]):cover(row,small),label=backShowing?'Back cover':'Front cover',flip=backShowing?'View front cover':'View back cover';
 for(const img of [coverImage,largeCover]){if(img===coverImage)loadCover(img,src(true),{fallback:art.logo});else if(coverDialog.open)loadLargeCover(img,src(true),src(false));img.alt=label+' — '+row.title;if(animate&&!reduced&&typeof img.animate==='function'&&(img===coverImage||coverDialog.open))img.animate([{transform:'rotateY(85deg)',opacity:.45},{transform:'rotateY(0)',opacity:1}],{duration:260,easing:'ease-out'});}
 for(const button of [$('bp-flip'),$('bp-cover-dialog-flip')]){button.hidden=!hasBack;button.textContent=flip;}
 $('bp-art-open').setAttribute('aria-label','Enlarge '+label.toLowerCase()+' for '+row.title);$('bp-cover-title').textContent=row.title+' — '+label;
}
function flipCover(){if(!rows[index]||!(rows[index].has_back||knownBack[rows[index].id]))return;backShowing=!backShowing;displayCover(true);}
$('bp-flip').onclick=flipCover;$('bp-cover-dialog-flip').onclick=flipCover;
$('bp-art-open').onclick=()=>{if(index<0)return;if(typeof coverDialog.showModal==='function'){if(!coverDialog.open)coverDialog.showModal();displayCover();}else window.open(coverImage.src.replace('&size=small',''),'_blank','noopener');};
$('bp-cover-close').onclick=()=>coverDialog.close();coverDialog.addEventListener('click',e=>{if(e.target===coverDialog){const b=coverDialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)coverDialog.close();}});
function mini(){const open=active&&!visible;if(open&&!panel.classList.contains('bp-mini'))shell.style.minHeight=panel.offsetHeight+'px';panel.classList.toggle('bp-mini',open);document.body.classList.toggle('bp-mini-active',open);$('bp-close').hidden=!open;if(!open)shell.style.minHeight='';}
if('IntersectionObserver'in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;mini()},{rootMargin:'-100px 0px 0px 0px',threshold:0}).observe(shell);
function select(i,playNow=false,start=0){if(i<0||i>=rows.length)return;pendingSeek=null;index=i;const row=rows[i];$('bp-current-title').textContent=row.title;backShowing=false;displayCover();$('bp-prev').disabled=i===0;$('bp-next').disabled=i===rows.length-1;audio.src=api+'?id='+encodeURIComponent(row.id);renderTracks(row.tracks);loadOverview(row);if(start>0)seekTo(start);$('bp-status').textContent=row.title+' · '+row.genre;syncLibraryPlaying();if(playNow)audio.play().catch(()=>{$('bp-status').textContent='Press play to listen.';});}
function seekTo(start){
 if(!Number.isFinite(start)||start<0)return false;
 if(audio.readyState>=1&&Number.isFinite(audio.duration)){pendingSeek=null;if(start>=audio.duration){$('bp-status').textContent='Track timestamp is outside this recording.';return false;}audio.currentTime=start;return true;}
 pendingSeek={id:rows[index]?.id,start};try{audio.currentTime=start;}catch{}return true;
}
audio.addEventListener('loadedmetadata',()=>{if(!pendingSeek)return;const target=pendingSeek;pendingSeek=null;if(rows[index]?.id!==target.id)return;if(target.start<audio.duration){audio.currentTime=target.start;sync();}else{audio.pause();$('bp-status').textContent='Track timestamp is outside this recording.';}});
const seek=$('bp-seek'),playButton=$('bp-play'),volume=$('bp-volume');
const time=t=>{if(!Number.isFinite(t)||t<0)return '0:00';const s=Math.floor(t),h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+':'+String(m).padStart(2,'0'):Math.floor(s/60))+':'+String(s%60).padStart(2,'0');};
let trackRows=[],trackButtons=[],trackIndex=-2;
const completeTimes=tracks=>tracks.length>0&&tracks.every((t,i)=>Number.isFinite(t.start)&&t.start>=0&&(i===0||t.start>tracks[i-1].start));
function renderTracks(tracks){
 trackRows=Array.isArray(tracks)?tracks:[];trackIndex=-2;trackButtons=[];const timed=completeTimes(trackRows);
 $('bp-tracklist').hidden=!trackRows.length;$('bp-track-count').textContent=trackRows.length+' tracks';
 $('bp-track-note').textContent=timed?'Select any track to jump to its start.':'Track names from the sleeve. Start times have not been confirmed yet.';
 $('bp-track-rows').replaceChildren();$('bp-now').hidden=true;$('bp-prev-track').hidden=$('bp-next-track').hidden=!timed;
 trackRows.forEach((t,i)=>{const li=document.createElement('li'),button=document.createElement('button'),num=document.createElement('span'),name=document.createElement('span'),artist=document.createElement('small'),stamp=document.createElement('span');num.className='bp-track-num';num.textContent=String(i+1).padStart(2,'0');name.className='bp-track-title';name.textContent=t.title;artist.textContent=t.artist;name.append(artist);stamp.className='bp-track-time';stamp.textContent=Number.isFinite(t.start)?time(t.start):'—';button.type='button';button.disabled=!timed;button.append(num,name,stamp);button.onclick=()=>goTrack(i);li.append(button);$('bp-track-rows').append(li);trackButtons.push(button);});syncTrack();
}
function goTrack(i){if(!completeTimes(trackRows)||!Number.isFinite(audio.duration)||!trackRows[i]||trackRows[i].start>=audio.duration)return;audio.currentTime=trackRows[i].start;syncTrack();}
function syncTrack(){
 const timed=completeTimes(trackRows)&&Number.isFinite(audio.duration)&&trackRows.every(t=>t.start<audio.duration);
 const i=timed?trackRows.findLastIndex(t=>t.start<=audio.currentTime):-1;
 $('bp-prev-track').disabled=!timed||i<=0;$('bp-next-track').disabled=!timed||i>=trackRows.length-1;
 trackButtons.forEach((b,n)=>{b.disabled=!timed;if(n===i)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');});
 if(i===trackIndex)return;trackIndex=i;$('bp-now').hidden=i<0;
 if(i>=0){$('bp-now-title').textContent=trackRows[i].title;$('bp-now-artist').textContent=trackRows[i].artist;}
 describeMedia();
}
$('bp-prev-track').onclick=()=>goTrack(trackIndex-1);$('bp-next-track').onclick=()=>goTrack(trackIndex+1);
function sync(){syncTrack();paintOverview();const valid=Number.isFinite(audio.duration)&&audio.duration>0;seek.disabled=!valid;seek.max=valid?audio.duration:100;seek.value=valid?audio.currentTime:0;$('bp-elapsed').textContent=time(audio.currentTime);$('bp-duration').textContent=time(audio.duration);playButton.textContent=audio.paused?'▶ PLAY':'Ⅱ PAUSE';playButton.setAttribute('aria-label',audio.paused?'Play recording':'Pause recording');}
for(const event of ['loadedmetadata','durationchange','timeupdate','seeked','play','pause','ended','emptied'])audio.addEventListener(event,sync);
window.addEventListener('brysi:play-track',e=>{const {id,trackIndex:requested}=e.detail||{};const i=rows.findIndex(r=>r.id===id);if(i>=0&&rows[i].kind==='track'){select(i,true);shell.scrollIntoView({block:'start'});window.history.replaceState(null,'','#brysi-player');return;}if(i<0||!Number.isInteger(requested)||requested<0||!Array.isArray(rows[i].tracks)||requested>=rows[i].tracks.length)return;const start=rows[i].tracks[requested].start;const target=Number.isFinite(start)&&start>=0?start:0;if(i!==index)select(i,true,target);else if(seekTo(target))audio.play().catch(()=>{$('bp-status').textContent='Press play to listen.';});shell.scrollIntoView({block:'start'});window.history.replaceState(null,'','#brysi-player');});
playButton.onclick=()=>{if(audio.paused)audio.play().catch(()=>{$('bp-status').textContent='Unable to start playback. Please try again.';});else audio.pause();};
seek.oninput=()=>{if(!seek.disabled)audio.currentTime=Number(seek.value);};
function jump(delta){if(Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,Math.max(0,audio.currentTime+delta));}
$('bp-back').onclick=()=>jump(-15);$('bp-forward').onclick=()=>jump(15);volume.oninput=()=>{audio.volume=Number(volume.value);};
// Lock screen, headphone and car controls. Browsers without Media Session support simply skip this.
const media=typeof navigator!=='undefined'&&'mediaSession'in navigator&&typeof MediaMetadata==='function'?navigator.mediaSession:null;
function describeMedia(){if(!media||!rows[index])return;const row=rows[index],track=trackRows[trackIndex],image={src:new URL(cover(row,true),location.href).href};if(row.artwork==='custom')image.sizes='640x640';media.metadata=new MediaMetadata({title:track?.title||row.title,artist:track?.artist||'DJ Brysi',album:track?row.title+' — DJ Brysi':'',artwork:[image]});}
function mediaPosition(){if(typeof media?.setPositionState!=='function')return;try{if(Number.isFinite(audio.duration)&&audio.duration>0)media.setPositionState({duration:audio.duration,playbackRate:audio.playbackRate||1,position:Math.min(audio.duration,Math.max(0,audio.currentTime))});else media.setPositionState();}catch{}}
function mediaNext(){if(trackIndex>=0&&trackIndex+1<trackRows.length)goTrack(trackIndex+1);else if(index+1<rows.length)select(index+1,true);}
function mediaPrevious(){const start=trackIndex>=0?trackRows[trackIndex].start:0;if(audio.currentTime-start>3)seekTo(start);else if(trackIndex>0)goTrack(trackIndex-1);else if(index>0)select(index-1,true);else seekTo(0);}
if(media){
 for(const [action,handler] of Object.entries({play:()=>audio.play().catch(()=>{}),pause:()=>audio.pause(),seekbackward:d=>jump(-(d?.seekOffset||15)),seekforward:d=>jump(d?.seekOffset||15),seekto:d=>{if(Number.isFinite(d?.seekTime)&&Number.isFinite(audio.duration))seekTo(Math.min(d.seekTime,Math.max(0,audio.duration-.05)));},previoustrack:mediaPrevious,nexttrack:mediaNext}))try{media.setActionHandler(action,handler);}catch{}
 for(const event of ['loadedmetadata','durationchange','seeked','play','pause','emptied'])audio.addEventListener(event,mediaPosition);
 for(const event of ['play','pause'])audio.addEventListener(event,()=>{media.playbackState=event==='play'?'playing':'paused';});
}
// Compact full-mix waveform generated by the upload centre. No listener-side MP3 download.
let overview=null,waveRequest=0,lastWaveFrame=0;
const waveCanvas=$('bp-wave'),detailCanvas=$('bp-detail-wave'),detailBox=$('bp-deck-detail'),detailZoom=$('bp-detail-zoom');
function clearOverview(){overview=null;stopWave();detailBox.hidden=false;detailZoom.disabled=true;waveCanvas.classList.remove('bp-overview-ready');waveCanvas.classList.add('bp-wave-pending');waveCanvas.setAttribute('aria-label','Recording waveform not yet analysed');detailCanvas.setAttribute('aria-label','Detailed waveform not yet analysed');waveCanvas.removeAttribute('title');paintOverview();}
const decodeWave=w=>window.BrysiDeckWaveform.decode(w);
async function loadOverview(row){
 const token=++waveRequest;clearOverview();try{const r=await fetch(api+'?id='+encodeURIComponent(row.id)+'&waveform=1',{cache:'no-store'});if(!r.ok)return;const d=decodeWave(await r.json());if(!d||token!==waveRequest||rows[index]?.id!==row.id)return;overview=d;detailZoom.disabled=d.version!==2||d.bins/d.duration<2;detailCanvas.setAttribute('aria-label',detailZoom.disabled?'Detailed waveform awaits analysis':'Scrolling waveform. Tap to seek.');stopWave();waveCanvas.classList.remove('bp-wave-pending');waveCanvas.classList.add('bp-overview-ready');waveCanvas.setAttribute('aria-label','Full recording waveform. Select a point to seek, or use the seek slider.');waveCanvas.title='Click or tap to seek';paintOverview();if(!audio.paused&&!reduced)waveform();}catch{}
}
function waveDuration(){return Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:overview?.duration||0;}
function drawWave(canvas,from,to,detail){window.BrysiDeckWaveform.draw(canvas,overview,{from,to,detail,total:waveDuration(),now:audio.currentTime||0,zoom:detailZoom.disabled?0:Number(detailZoom.value),tracks:trackRows});}
function pendingWave(canvas,message){if(!canvas.clientWidth)return;const g=canvas.getContext('2d'),ratio=Math.min(devicePixelRatio||1,2),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);if(!g||!w||!h)return;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}g.fillStyle='#100919';g.fillRect(0,0,w,h);g.fillStyle='#d8c3e3';g.font=Math.round(12*ratio)+'px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(message,w/2,h/2,w-16*ratio);}
function paintOverview(){if(!overview){pendingWave(waveCanvas,'Full mix waveform not yet available');pendingWave(detailCanvas,'Waveform awaiting analysis');return;}const total=waveDuration();drawWave(waveCanvas,0,total,false);if(!detailZoom.disabled){const span=Number(detailZoom.value),now=audio.currentTime||0;drawWave(detailCanvas,now-span/2,now+span/2,true);}else pendingWave(detailCanvas,'Detailed waveform awaiting analysis');}
function waveSeek(e,detail){if(!overview||(detail&&detailZoom.disabled))return;const canvas=detail?detailCanvas:waveCanvas,rect=canvas.getBoundingClientRect(),total=waveDuration();if(!rect.width||!total)return;const ratio=(e.clientX-rect.left)/rect.width,span=Number(detailZoom.value),target=detail?(audio.currentTime||0)+(ratio-.5)*span:ratio*total;seekTo(Math.min(Math.max(0,total-.05),Math.max(0,target)));paintOverview();}
waveCanvas.addEventListener('click',e=>waveSeek(e,false));detailCanvas.addEventListener('click',e=>waveSeek(e,true));detailZoom.onchange=paintOverview;
if('ResizeObserver' in window){const observer=new ResizeObserver(paintOverview);observer.observe(waveCanvas);observer.observe(detailCanvas);}
function waveform(now=0){if(!overview||audio.paused||reduced)return;if(now-lastWaveFrame>=80){lastWaveFrame=now;paintOverview();}frame=requestAnimationFrame(waveform);}
function stopWave(){cancelAnimationFrame(frame);}
audio.addEventListener('play',()=>{active=true;mini();paintOverview();stopWave();if(!reduced)waveform();});
audio.addEventListener('pause',stopWave);audio.addEventListener('ended',()=>{if(index+1<rows.length)select(index+1,true);else{active=false;mini();}});audio.addEventListener('error',()=>{$('bp-status').textContent='Recording unavailable. Please try another mix or SoundCloud.';});
$('bp-prev').onclick=()=>select(index-1,true);$('bp-next').onclick=()=>select(index+1,true);$('bp-close').onclick=()=>{audio.pause();active=false;mini();};
// The searchable catalogue is the single recording picker for DJ mixes.
const seriesOrder=['Pier Mixes','Trance Classics','Trance Classics CD Pack','Put Me In A Trance','Wigan Pier Classics','Trance Mixes','Bounce Mixes','Old Skool Mixes','House Mixes','Techno Mixes','Classic Mixes','Other Mixes'];
function seriesFor(row){
 const name=String(row.title||'').toLowerCase().replace(/[^a-z0-9]+/g,' ');
 if(/wigan\s+pier\s+classics/.test(name))return 'Wigan Pier Classics';
 if(/pier\s+mix(?:es)?/.test(name))return 'Pier Mixes';
 if(/trance\s+classics?\s+cd/.test(name))return 'Trance Classics CD Pack';
 if(/trance\s+classics|trance\s+classic/.test(name))return 'Trance Classics';
 if(/put\s+me\s+in\s+a\s+trance/.test(name))return 'Put Me In A Trance';
 if(row.genre==='Classics')return 'Classic Mixes';return ['Trance','Bounce','Old Skool','House','Techno'].includes(row.genre)?row.genre+' Mixes':'Other Mixes';
}
const normaliseMix=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const libraryGroup=$('bp-mix-groups'),librarySearch=$('mix-search'),seriesFilters=$('bp-series-filters'),libraryDialog=$('bp-library-cover-dialog'),libraryImage=$('bp-library-cover-image');
let librarySeries='All Mixes';
const knownBack={'65fbe2db-65d4-46a8-9d12-3f7b79afcde8':'/brysi-pier-mixes-1-back-dec2026.jpg','17ddd2ce-5ade-4a79-a547-c39b4f6b8fd8':'/tracklist.png?v=20261014-15'};
function libraryNode(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e;}
function artworkButton(row,kind,url,small=url){
 const b=libraryNode('button',null,'bp-library-art'),img=libraryNode('img'),label=libraryNode('span',kind+' cover');b.type='button';b.setAttribute('aria-label','Enlarge '+kind.toLowerCase()+' cover: '+row.title);img.alt=kind+' cover for '+row.title;loadCoverWhenNear(img,small);b.append(img,label);
 b.onclick=()=>{if(libraryDialog&&typeof libraryDialog.showModal==='function'){loadLargeCover(libraryImage,small,url);libraryImage.alt=kind+' cover — '+row.title;$('bp-library-cover-title').textContent=row.title+' — '+kind+' cover';libraryDialog.showModal();}else window.open(url,'_blank','noopener');};return b;
}
$('bp-library-cover-close').onclick=()=>libraryDialog.close();libraryDialog.addEventListener('click',e=>{if(e.target===libraryDialog)libraryDialog.close();});
function playFromLibrary(row){const p=rows.indexOf(row);if(p<0)return;if(index===p){if(audio.paused)audio.play().catch(()=>{});}else select(p,true);shell.scrollIntoView({block:'start'});history.replaceState(null,'','#brysi-player');}
function renderMixLibrary(){
 if(!libraryGroup)return;let mixes=rows.filter(r=>r.kind!=='track'),groups=new Map();if(!mixes.some(r=>/\bpier\s+mix(?:es)?\s*(?:(?:vol(?:ume)?)\s*)?2\b/.test(normaliseMix(r.title))))mixes.push({id:'coming-soon-pier-2',title:'Pier Mixes #2',genre:'Coming soon',comingSoon:true});for(const row of mixes){const series=seriesFor(row);if(!groups.has(series))groups.set(series,[]);groups.get(series).push(row);}
 const terms=normaliseMix(librarySearch.value).split(' ').filter(Boolean);if(librarySeries!=='All Mixes'&&!groups.has(librarySeries))librarySeries='All Mixes';
 seriesFilters.replaceChildren();for(const name of ['All Mixes',...seriesOrder.filter(g=>groups.has(g))]){const b=libraryNode('button',name);b.type='button';b.setAttribute('aria-pressed',String(librarySeries===name));b.onclick=()=>{librarySeries=name;renderMixLibrary();};seriesFilters.append(b);}
 libraryGroup.replaceChildren();let found=0;
 for(const name of seriesOrder){if(librarySeries!=='All Mixes'&&name!==librarySeries)continue;const matching=(groups.get(name)||[]).filter(r=>terms.every(t=>normaliseMix(r.title+' '+name+' '+r.genre).includes(t))).sort((a,b)=>a.title.localeCompare(b.title,'en-GB',{numeric:true,sensitivity:'base'}));if(!matching.length)continue;found+=matching.length;
  const section=libraryNode('section',null,'bp-series-group'),heading=libraryNode('h4',name),grid=libraryNode('div',null,'bp-series-grid');if(name==='Pier Mixes')section.id='pier-mixes';
  for(const row of matching){const item=libraryNode('article',null,'bp-library-card'),covers=libraryNode('div',null,'bp-library-covers'),back=row.has_back?customArt(row,'back'):knownBack[row.id];covers.append(artworkButton(row,'Front',cover(row),cover(row,true)));if(row.comingSoon){item.classList.add('bp-coming-soon');const info=libraryNode('div',null,'bp-library-info');info.append(libraryNode('h5',row.title),libraryNode('span','COMING SOON','bp-coming-soon-label'));item.append(covers,info);grid.append(item);continue;}if(back)covers.append(artworkButton(row,'Back',back,row.has_back?customArt(row,'back',true):back));else{const blank=libraryNode('div',null,'bp-library-art-missing');blank.append(libraryNode('span','Back cover not uploaded'));covers.append(blank);}
   const info=libraryNode('div',null,'bp-library-info'),title=libraryNode('h5',row.title),details=libraryNode('p',[row.genre,Array.isArray(row.tracks)&&row.tracks.length?row.tracks.length+' tracks':null].filter(Boolean).join(' · ')),play=libraryNode('button',index>=0&&rows[index]?.id===row.id&&!audio.paused?'▶ NOW PLAYING':'▶ PLAY MIX','bp-library-play');play.type='button';play.dataset.recordingId=row.id;play.onclick=()=>playFromLibrary(row);info.append(title,details,play);item.append(covers,info);grid.append(item);}
  section.append(heading,grid);libraryGroup.append(section);
 }
 $('mix-results').textContent=found+' of '+mixes.length+' releases';$('mix-empty').hidden=found>0||mixes.length===0;if(!mixes.length)$('mix-results').textContent='No published mixes yet.';
}
function syncLibraryPlaying(){for(const b of document.querySelectorAll('.bp-library-play,.bp-production-card')){const playing=b.dataset.recordingId===rows[index]?.id&&!audio.paused;const target=b.querySelector('.bp-production-action')||b;target.textContent=playing?'Ⅱ NOW PLAYING':b.classList.contains('bp-production-card')?'▶ PLAY TRACK':'▶ PLAY MIX';b.setAttribute('aria-current',String(playing));}}
function renderIndividualTracks(){
 const list=$('bp-individual-tracks'),status=$('bp-track-status');if(!list||!status)return;
 const tracks=rows.filter(r=>r.kind==='track');list.replaceChildren();list.hidden=!tracks.length;status.hidden=!!tracks.length;status.textContent=tracks.length?'':'No tracks published yet.';
 for(const row of tracks){const button=libraryNode('button',null,'bp-production-card'),image=libraryNode('img'),title=libraryNode('span',row.title,'bp-production-title'),genre=libraryNode('span',row.genre||'','bp-production-genre'),action=libraryNode('span','▶ PLAY TRACK','bp-production-action');
 button.type='button';button.dataset.recordingId=row.id;button.setAttribute('aria-label','Play '+row.title+' on Brysi Player');image.alt='';loadCoverWhenNear(image,cover(row,true));button.append(image,title,genre,action);button.onclick=()=>playFromLibrary(row);list.append(button);}
 syncLibraryPlaying();
}
librarySearch.addEventListener('input',renderMixLibrary);for(const ev of ['play','pause','ended','emptied'])audio.addEventListener(ev,syncLibraryPlaying);
const hostedLinks={'pier-mixes-1-free-download':'65fbe2db-65d4-46a8-9d12-3f7b79afcde8','put-me-in-a-trance-favourites':'17ddd2ce-5ade-4a79-a547-c39b4f6b8fd8'};
function hostedIndex(link){const href=link.getAttribute('href')||'';if(href==='#pier-mixes'||href==='#pier-mixes-1-tracklist')return rows.findIndex(r=>r.id===hostedLinks['pier-mixes-1-free-download']);try{const u=new URL(href,location.href);if(u.hostname!=='soundcloud.com')return -1;const path=u.pathname.split('/').filter(Boolean);return path[0]==='brysi1'&&path.length===2?rows.findIndex(r=>r.id===hostedLinks[path[1]]):-1;}catch{return -1;}}
function refreshHero(){const link=$('b3track');if(!link)return;const i=hostedIndex(link);const small=link.querySelector('small');if(small)small.textContent=i>=0?'Play on Brysi Player ↗':'Play on SoundCloud ↗';const sleeve=$('b3sleeve');if(sleeve&&i>=0)sleeve.setAttribute('aria-label','Play '+rows[i].title+' on Brysi Player');}
document.addEventListener('click',e=>{const link=e.target.closest('a');if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const i=hostedIndex(link);if(i<0)return;e.preventDefault();if(i!==index)select(i,true);else if(audio.paused)audio.play().catch(()=>{});shell.scrollIntoView({block:'start'});window.history.replaceState(null,'','#brysi-player');});
const heroTrack=$('b3track');if(heroTrack)new MutationObserver(refreshHero).observe(heroTrack,{attributes:true,attributeFilter:['href']});
fetch(api,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{rows=(d.rows||[]).filter(r=>typeof r.id==='string'&&typeof r.title==='string');window.dispatchEvent(new CustomEvent('brysi:track-catalog',{detail:rows}));if(!rows.length){renderMixLibrary();renderIndividualTracks();$('bp-status').textContent='No published recordings yet. Listen to the existing mix library on SoundCloud below.';return;}renderMixLibrary();
renderIndividualTracks();$('bp-controls').hidden=false;select(Math.max(0,rows.findIndex(r=>r.kind!=='track')));window.dispatchEvent(new CustomEvent('brysi:published-mixes',{detail:rows.map(r=>r.id)}));refreshHero();}).catch(()=>{window.dispatchEvent(new CustomEvent('brysi:track-catalog',{detail:[]}));$('mix-results').textContent='Mix library unavailable. Try again later.';const trackStatus=$('bp-track-status');if(trackStatus){trackStatus.hidden=false;trackStatus.textContent='Tracks are temporarily unavailable. Please try again shortly.';}$('bp-status').textContent='Direct player unavailable. Keep listening on SoundCloud.';});})();