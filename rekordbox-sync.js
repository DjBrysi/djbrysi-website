(()=>{
'use strict';
const root=document.getElementById('rekordbox-sync');if(!root||location.hostname!=='v2-2-live-experience.djbrysi-website.pages.dev')return;
const $=id=>document.getElementById(id),select=$('rb-folder'),start=$('rb-start'),stop=$('rb-stop'),status=$('rb-status'),detected=$('rb-track'),mode=$('reaction-mode');
let dir=null,active=false,busy=false,last=null,generation=0,chosenMode=null;
let cachedFile=null,cachedTrack=null,observed=null;
function timestamp(value){
 if(typeof value==='number'||typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value.trim())){
  const n=Number(value);return Number.isFinite(n)&&n>0?Math.round(n<1e12?n*1000:n):null;
 }
 if(typeof value==='string'){const n=Date.parse(value);return Number.isFinite(n)?n:null}
 return null;
}
function parse(raw,lastModified){
 let config;try{config=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error('Now Playing config is being updated or is not readable JSON.')}
 let track=config?.currentTrack;
 if(!track||typeof track!=='object')throw Error('No current track in Now Playing yet. Play a track in Rekordbox.');
 const artist=typeof track.artist==='string'?track.artist.trim():'',title=typeof track.title==='string'?track.title.trim():'';
 if(!artist||!title||artist.length>100||title.length>160)throw Error('Current track needs a valid artist and title.');
 const fingerprint=JSON.stringify([artist,title,typeof track.id==='string'||typeof track.id==='number'?track.id:null]);
 let played_at=timestamp(track.timestamp);
 if(!played_at&&Array.isArray(config.playlistHistory)){
  const history=config.playlistHistory.findLast(x=>x?.artist===track.artist&&x?.title===track.title);
  played_at=timestamp(history?.timestamp);
 }
 // A config without a play timestamp must first show a genuine track change.
 // Never publish the old track just because an unrelated setting was edited.
 if(!played_at){
  if(observed&&observed.fingerprint===fingerprint)played_at=observed.played_at;
  else if(observed)played_at=lastModified;
 }
 observed={fingerprint,played_at};
 return {artist,title,played_at};
}
async function read(){
 const handle=await dir.getFileHandle('config.json'),file=await handle.getFile(),key=file.lastModified+':'+file.size;
 if(file.size>64*1024*1024)throw Error('Now Playing config is too large for browser sync.');
 if(cachedFile===key&&cachedTrack)return cachedTrack;
 const track=parse(await file.text(),file.lastModified);
 cachedFile=key;cachedTrack=track;return track;
}
function say(message){status.textContent=message}
function controls(){select.disabled=active||busy;start.disabled=!dir||active||busy||!mode;stop.disabled=!active}
function halt(message){active=false;++generation;controls();if(message)say(message)}
async function tick(){
 if(!dir||busy||!active)return;
 const token=generation;busy=true;controls();
 try{
  const track=await read();if(token!==generation||!active)return;
  detected.textContent=track.artist+' — '+track.title;
  if(!track.played_at){say('Waiting for the next track — current track has no play timestamp.');return}if(track.played_at===last)return;
  if(Date.now()-track.played_at>15*60*1000||track.played_at>Date.now()+15000){last=track.played_at;say('Waiting for a fresh track from Rekordbox.');return}
  if(mode.value!==chosenMode){halt('Paused because Now Playing mode changed. Start again when ready.');return}
  const response=await fetch('/api/live-reactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...track,action:'auto-set',test:chosenMode==='test'}),cache:'no-store'}),data=await response.json();
  if(token!==generation||!active)return;
  if(!response.ok){if(response.status===409||response.status===400){last=track.played_at;say(data.error+' Waiting for the next track.');return}throw Error(data.error||'Unable to sync track')}
  last=track.played_at;say((chosenMode==='test'?'Test · ':'')+(data.saved?'Now playing synced: ':data.unchanged?'Already playing: ':'Already processed: ')+track.artist+' — '+track.title);
  document.dispatchEvent(new Event('brysi-now-playing-updated'));
 }catch(error){if(token===generation&&active)say(error.name==='NotFoundError'?'Waiting for config.json. Play a track in Rekordbox.':error.message||'Unable to read track file. Retrying…')}
 finally{busy=false;controls()}
}
select.addEventListener('click',async()=>{
 try{dir=await window.showDirectoryPicker({mode:'read'});last=null;cachedFile=cachedTrack=observed=null;try{const track=await read();detected.textContent=track.artist+' — '+track.title;say('Existing Now Playing config found. Choose Test or Real mode below, then start sync.')}catch(e){detected.textContent='No readable track yet';say('Folder selected. '+(e.name==='NotFoundError'?'Waiting for config.json.':e.message))}controls()}
 catch(e){if(e.name!=='AbortError')say('Unable to select folder: '+e.message)}
});
start.addEventListener('click',()=>{if(!dir||active||busy||!mode)return;chosenMode=mode.value;active=true;last=null;++generation;controls();say('Watching your existing Now Playing config ('+chosenMode+' mode)…');tick()});
stop.addEventListener('click',()=>halt('Automatic sync stopped. Manual Now Playing is available.'));
mode?.addEventListener('change',()=>{if(active)halt('Paused because the mode changed. Start sync again when ready.')});
$('reaction-set')?.addEventListener('submit',()=>{if(active)halt('Automatic sync paused for manual track selection.')},true);
$('reaction-close')?.addEventListener('click',()=>{if(active)halt('Automatic sync paused when voting was closed.')},true);
window.addEventListener('pagehide',()=>halt());
if(!window.showDirectoryPicker){select.disabled=true;say('Open this dashboard in desktop Chrome or Edge on your Rekordbox computer to select the local output folder.');return}
controls();setInterval(tick,2500);
})();