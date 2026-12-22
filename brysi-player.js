(()=>{'use strict';const $=id=>document.getElementById(id),shell=$('brysi-player-anchor'),panel=$('brysi-player'),audio=$('bp-audio');if(!shell||!panel||!audio)return;
const art={logo:'/brysi-logo.png','pier-1':'/brysi-pier-mixes-1-front.jpg',favourites:'/favourites.png'},api='/api/brysi-player';let rows=[],index=-1,active=false,visible=true,ctx,analyser,frame,buffer;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function mini(){const open=active&&!visible;if(open&&!panel.classList.contains('bp-mini'))shell.style.minHeight=panel.offsetHeight+'px';panel.classList.toggle('bp-mini',open);document.body.classList.toggle('bp-mini-active',open);$('bp-close').hidden=!open;if(!open)shell.style.minHeight='';}
if('IntersectionObserver'in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;mini()},{rootMargin:'-100px 0px 0px 0px',threshold:0}).observe(shell);
function select(i,playNow=false){if(i<0||i>=rows.length)return;index=i;const row=rows[i];$('bp-select').value=String(i);$('bp-art').src=art[row.artwork]||art.logo;$('bp-prev').disabled=i===0;$('bp-next').disabled=i===rows.length-1;audio.src=api+'?id='+encodeURIComponent(row.id);renderTracks(row.tracks);$('bp-status').textContent=row.title+' · '+row.genre;if(playNow)audio.play().catch(()=>{$('bp-status').textContent='Press play to listen.';});}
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
}
$('bp-prev-track').onclick=()=>goTrack(trackIndex-1);$('bp-next-track').onclick=()=>goTrack(trackIndex+1);
function sync(){syncTrack();const valid=Number.isFinite(audio.duration)&&audio.duration>0;seek.disabled=!valid;seek.max=valid?audio.duration:100;seek.value=valid?audio.currentTime:0;$('bp-elapsed').textContent=time(audio.currentTime);$('bp-duration').textContent=time(audio.duration);playButton.textContent=audio.paused?'▶ PLAY':'Ⅱ PAUSE';playButton.setAttribute('aria-label',audio.paused?'Play mix':'Pause mix');}
for(const event of ['loadedmetadata','durationchange','timeupdate','seeked','play','pause','ended','emptied'])audio.addEventListener(event,sync);
playButton.onclick=()=>{if(audio.paused)audio.play().catch(()=>{$('bp-status').textContent='Unable to start playback. Please try again.';});else audio.pause();};
seek.oninput=()=>{if(!seek.disabled)audio.currentTime=Number(seek.value);};
function jump(delta){if(Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,Math.max(0,audio.currentTime+delta));}
$('bp-back').onclick=()=>jump(-15);$('bp-forward').onclick=()=>jump(15);volume.oninput=()=>{audio.volume=Number(volume.value);};
function waveform(){const canvas=$('bp-wave'),g=canvas.getContext('2d');if(!g||!analyser||audio.paused||reduced)return;analyser.getByteTimeDomainData(buffer);g.clearRect(0,0,canvas.width,canvas.height);let gradient=g.createLinearGradient(0,0,canvas.width,0);gradient.addColorStop(0,'#ff8a35');gradient.addColorStop(1,'#c84aff');g.strokeStyle=gradient;g.lineWidth=3;g.beginPath();for(let i=0;i<buffer.length;i++){const x=i*canvas.width/(buffer.length-1),y=buffer[i]/255*canvas.height;if(i===0)g.moveTo(x,y);else g.lineTo(x,y);}g.stroke();frame=requestAnimationFrame(waveform);}
function stopWave(){cancelAnimationFrame(frame);}
audio.addEventListener('play',()=>{active=true;mini();if(reduced)return;try{if(!ctx){const C=window.AudioContext||window.webkitAudioContext;ctx=new C();}ctx.resume().then(()=>{if(!analyser){analyser=ctx.createAnalyser();analyser.fftSize=1024;buffer=new Uint8Array(analyser.fftSize);const src=ctx.createMediaElementSource(audio);src.connect(analyser);analyser.connect(ctx.destination);}stopWave();waveform();}).catch(()=>{});}catch{}});
audio.addEventListener('pause',stopWave);audio.addEventListener('ended',()=>{if(index+1<rows.length)select(index+1,true);else{active=false;mini();}});audio.addEventListener('error',()=>{$('bp-status').textContent='Recording unavailable. Please try another mix or SoundCloud.';});
$('bp-select').onchange=()=>select(Number($('bp-select').value),active);$('bp-prev').onclick=()=>select(index-1,true);$('bp-next').onclick=()=>select(index+1,true);$('bp-close').onclick=()=>{audio.pause();active=false;mini();};
fetch(api,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{rows=(d.rows||[]).filter(r=>typeof r.id==='string'&&typeof r.title==='string');if(!rows.length){$('bp-status').textContent='No published recordings yet. Listen to the existing mix library on SoundCloud below.';return;}rows.forEach((row,i)=>{const option=document.createElement('option');option.value=i;option.textContent=row.title+' · '+row.genre;$('bp-select').append(option);});$('bp-controls').hidden=false;select(0);}).catch(()=>{$('bp-status').textContent='Direct player unavailable. Keep listening on SoundCloud.';});})();