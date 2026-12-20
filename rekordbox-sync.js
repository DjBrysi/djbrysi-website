(()=>{
'use strict';
const root=document.getElementById('rekordbox-sync');if(!root||location.hostname!=='v2-2-live-experience.djbrysi-website.pages.dev')return;
const $=id=>document.getElementById(id),select=$('rb-folder'),start=$('rb-start'),stop=$('rb-stop'),status=$('rb-status'),detected=$('rb-track'),mode=$('reaction-mode');
let dir=null,active=false,busy=false,last=null,generation=0,chosenMode=null;
function parse(raw){
 const lines=raw.replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(s=>s.trim());
 if(lines.length!==3||!lines[0]||!lines[1]||!/^[0-9]{13}$/.test(lines[2]))throw Error('Expected three lines: artist, title and Unix milliseconds. Check the Now Playing template.');
 const artist=lines[0],title=lines[1],played_at=Number(lines[2]);if(artist.length>100||title.length>160)throw Error('Track metadata is too long.');
 return {artist,title,played_at};
}
async function read(){
 const handle=await dir.getFileHandle('brysi-now-playing.txt'),file=await handle.getFile();
 if(file.size>8192)throw Error('Track file is too large. Select the dedicated Now Playing output folder.');
 return parse(await file.text());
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
  if(track.played_at<=0||track.played_at===last)return;
  if(Date.now()-track.played_at>15*60*1000||track.played_at>Date.now()+15000){last=track.played_at;say('Waiting for a fresh track from Rekordbox.');return}
  if(mode.value!==chosenMode){halt('Paused because Now Playing mode changed. Start again when ready.');return}
  const response=await fetch('/api/live-reactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...track,action:'auto-set',test:chosenMode==='test'}),cache:'no-store'}),data=await response.json();
  if(token!==generation||!active)return;
  if(!response.ok){if(response.status===409||response.status===400){last=track.played_at;say(data.error+' Waiting for the next track.');return}throw Error(data.error||'Unable to sync track')}
  last=track.played_at;say((chosenMode==='test'?'Test · ':'')+(data.saved?'Now playing synced: ':data.unchanged?'Already playing: ':'Already processed: ')+track.artist+' — '+track.title);
  document.dispatchEvent(new Event('brysi-now-playing-updated'));
 }catch(error){if(token===generation&&active)say(error.name==='NotFoundError'?'Waiting for brysi-now-playing.txt. Play a track in Rekordbox.':error.message||'Unable to read track file. Retrying…')}
 finally{busy=false;controls()}
}
select.addEventListener('click',async()=>{
 try{dir=await window.showDirectoryPicker({mode:'read'});last=null;try{const track=await read();detected.textContent=track.artist+' — '+track.title;say('Track file found. Choose Test or Real mode below, then start sync.')}catch(e){detected.textContent='No readable track yet';say('Folder selected. '+(e.name==='NotFoundError'?'Waiting for brysi-now-playing.txt.':e.message))}controls()}
 catch(e){if(e.name!=='AbortError')say('Unable to select folder: '+e.message)}
});
start.addEventListener('click',()=>{if(!dir||active||busy||!mode)return;chosenMode=mode.value;active=true;last=null;++generation;controls();say('Watching the local Now Playing file ('+chosenMode+' mode)…');tick()});
stop.addEventListener('click',()=>halt('Automatic sync stopped. Manual Now Playing is available.'));
mode?.addEventListener('change',()=>{if(active)halt('Paused because the mode changed. Start sync again when ready.')});
$('reaction-set')?.addEventListener('submit',()=>{if(active)halt('Automatic sync paused for manual track selection.')},true);
$('reaction-close')?.addEventListener('click',()=>{if(active)halt('Automatic sync paused when voting was closed.')},true);
window.addEventListener('pagehide',()=>halt());
if(!window.showDirectoryPicker){select.disabled=true;say('Open this dashboard in desktop Chrome or Edge on your Rekordbox computer to select the local output folder.');return}
controls();setInterval(tick,2500);
})();