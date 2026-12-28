(()=>{'use strict';const $=id=>document.getElementById(id),api='/api/mix-admin/brysi-player';let busy=false,ready=false,readingCover=false,localURL,pending=null;const node=(tag,v)=>{const e=document.createElement(tag);e.textContent=v;return e;};const update=()=>{$('upload').disabled=busy||readingCover||!ready||!$('file').files[0];$('cancel-upload').hidden=!pending;$('cancel-upload').disabled=busy;for(const name of ['file','cue-file','title','genre','kind','art-file','back-file'])$(name).disabled=busy||!!pending;$('upload').textContent=pending?'Resume private upload':'Upload privately';};
async function call(url,opts){const r=await fetch(url,{cache:'no-store',...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Request failed '+r.status);return d;}
const fmt=t=>{if(!Number.isFinite(t))return '';const s=Math.floor(t),h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+':'+String(m).padStart(2,'0'):String(Math.floor(s/60)))+':'+String(s%60).padStart(2,'0');};
function parseStart(value){const s=value.trim();if(!s)return null;if(!/^\d{1,4}:\d{2}(?::\d{2})?$/.test(s))throw Error('Use M:SS or H:MM:SS for start times.');const p=s.split(':').map(Number);if(p.slice(1).some(n=>n>=60))throw Error('Minutes and seconds must be under 60.');return p.reduce((a,n)=>a*60+n,0);}
function parseTracklistText(text){
 const tracks=[],errors=[],timestamp='\\d{1,4}:\\d{2}(?::\\d{2})?',leadingTime=new RegExp('^(?:\\[('+timestamp+')\\]|\\(('+timestamp+')\\)|('+timestamp+'))(?:\\s*[-–—|]\\s*|\\s+|$)'),trailingTime=new RegExp('(?:\\s+\\[('+timestamp+')\\]|\\s+\\(('+timestamp+')\\)|\\s+[-–—|]\\s+('+timestamp+')|\\t('+timestamp+'))$');
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
 for(let i=0;i<lines.length;i++){
  let line=lines[i].trim(),start=null;if(!line||/^#\s/.test(line))continue;
  if(/^(?:tracklist|track list)\s*:?$/i.test(line))continue;
  if(/^(?:#|no\.?|track(?:\s+no\.?)?)?\s*\t?(?:time(?:stamp)?|start)\tartist\t(?:title|track(?:\s+title)?)$/i.test(line)||/^artist\t(?:title|track(?:\s+title)?)(?:\t(?:time(?:stamp)?|start))?$/i.test(line))continue;
  try{
   line=line.replace(/^\d{1,3}(?:[.)]\s*|\s+[-–—]\s+|\t+)/,'').trim();
   const first=leadingTime.exec(line);if(first){start=parseStart(first[1]||first[2]||first[3]);line=line.slice(first[0].length).trim();}
   const last=trailingTime.exec(line);if(last){if(start!==null)throw Error('Two timestamps found');start=parseStart(last[1]||last[2]||last[3]||last[4]);line=line.slice(0,last.index).trim();}
   const tabbed=line.includes('\t'),separator=tabbed?'\t':line.match(/\s+[-–—|]\s+/)?.[0];
   if(!separator)throw Error('Expected Artist - Track title');const split=line.indexOf(separator),artist=line.slice(0,split).trim(),title=line.slice(split+separator.length).trim();
   if(!artist||!title)throw Error('Expected Artist - Track title');
   if(artist.length>200||title.length>250)throw Error('Artist or title is too long');
   if(start!==null&&start>86400)throw Error('Timestamp is more than 24 hours');
   tracks.push({artist,title,start});
  }catch(e){errors.push('Line '+(i+1)+': '+e.message);}
 }
 if(tracks.length>150)errors.push('Maximum 150 tracks per recording.');
 if(!tracks.length&&!errors.length)errors.push('No tracks found.');
 return {tracks,errors};
}
const timingDisposers=new WeakMap();
function timingPlayer(preview,row,file){
 const wrap=node('div',''),heading=node('strong',row.title),controls=node('div',''),back=node('button','−15s'),forward=node('button','+15s');
 wrap.className='bp-timing-player';heading.className='bp-timing-title';controls.className='bp-timing-controls';
 back.type=forward.type='button';back.setAttribute('aria-label','Rewind 15 seconds');forward.setAttribute('aria-label','Advance 15 seconds');
 const sync=()=>{back.disabled=forward.disabled=!Number.isFinite(preview.duration)||preview.duration<=0;};
 const seek=delta=>{if(!Number.isFinite(preview.duration)||preview.duration<=0)return;preview.currentTime=Math.max(0,Math.min(preview.duration,preview.currentTime+delta));};
 back.onclick=()=>seek(-15);forward.onclick=()=>seek(15);
 for(const event of ['loadedmetadata','durationchange','emptied','error'])preview.addEventListener(event,sync);sync();
 preview.addEventListener('play',()=>{for(const other of document.querySelectorAll('.bp-track-editor audio,#stored-preview,#local-preview'))if(other!==preview)other.pause();});
 const deck=window.createBrysiWaveform?.(preview,row);wrap.confirmTracks=tracks=>deck?.train(tracks);wrap.ensureWaveform=()=>deck?.ensure();wrap.bass=async()=>{if(!deck)throw Error('The waveform is unavailable');return deck.bass();};
 timingDisposers.set(preview,()=>{preview.pause();deck?.dispose();});
 controls.append(back,forward);wrap.append(heading,...(deck?[deck.box]:[node('p','Waveform unavailable. Playback and timing controls still work.')]),preview,controls);
 if(file&&deck)setTimeout(()=>deck.begin(file),0);
 return wrap;
}
// Keep private, unfinished edits in this browser; never auto-publish partial tracklists.
const trackDrafts=new Map(),draftPrefix='brysi-tracklist-draft-v1:';
const rawTracks=tracks=>tracks.map(t=>({artist:t.artist,title:t.title,start:fmt(t.start)}));
const equalRaw=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function warnUnsaved(e){e.preventDefault();e.returnValue='';}
// Leaving the page would stop an upload part-way, so the browser asks first.
window.addEventListener('beforeunload',e=>{if(busy||pending)warnUnsaved(e);});
function updateDraftWarning(){if(trackDrafts.size)window.addEventListener('beforeunload',warnUnsaved);else window.removeEventListener('beforeunload',warnUnsaved);}
function readDraft(id){
 if(trackDrafts.has(id))return trackDrafts.get(id);
 try{const raw=localStorage.getItem(draftPrefix+id);if(!raw)return null;const d=JSON.parse(raw);if(!d||!Array.isArray(d.rows)||d.rows.length>150||!d.rows.every(t=>t&&typeof t.artist==='string'&&typeof t.title==='string'&&typeof t.start==='string'))return null;trackDrafts.set(id,d);updateDraftWarning();return d;}
 catch{return null;}
}
function storeDraft(id,d){
 trackDrafts.set(id,d);updateDraftWarning();
 try{localStorage.setItem(draftPrefix+id,JSON.stringify(d));return true;}catch{return false;}
}
function clearDraft(id){
 trackDrafts.delete(id);updateDraftWarning();
 try{localStorage.removeItem(draftPrefix+id);return true;}catch{return false;}
}
function trackEditor(row,fileToAnalyse,cueText){
 const details=document.createElement('details'),summary=node('summary','Edit tracklist & timestamps'),form=document.createElement('form'),guide=node('p','Play the recording, pause at each transition, and use Mark time to capture the actual start. Or type M:SS / H:MM:SS. Blank times are allowed; automatic Now Playing activates only once all starts are confirmed.'),preview=document.createElement('audio'),list=node('div',''),add=node('button','+ Add track'),save=node('button','Save tracklist'),status=node('p','');
 details.className='bp-track-editor';form.className='bp-track-form';preview.controls=true;preview.preload='none';preview.setAttribute('aria-label','Tracklist timing preview');details.ontoggle=()=>{if(details.open){if(!preview.src)preview.src=api+'?id='+encodeURIComponent(row.id);$('stored-preview').pause();for(const other of document.querySelectorAll('.bp-track-editor audio'))if(other!==preview)other.pause();if(row.id==='65fbe2db-65d4-46a8-9d12-3f7b79afcde8')timing.ensureWaveform();}else preview.pause();};
 add.type='button';save.type='submit';status.setAttribute('role','status');
 const editors=[],stickySave=node('button','Save tracklist'),draftStatus=node('p',''),backup=node('button','Download tracklist (TXT)'),discard=node('button','Discard local draft');
 let baseline=rawTracks(row.tracks||[]),restored=readDraft(row.id),saving=false;
 const snapshot=()=>editors.map(x=>({artist:x.artist.value,title:x.title.value,start:x.start.value}));
 draftStatus.className='bp-draft-status';draftStatus.setAttribute('role','status');stickySave.type='submit';stickySave.className='bp-sticky-save';backup.type=discard.type='button';discard.hidden=true;
 function remember(){
  const rows=snapshot();
  if(equalRaw(rows,baseline)){const cleared=clearDraft(row.id);draftStatus.textContent=cleared?'No unsaved changes.':'No unsaved changes; browser draft storage could not be cleared.';discard.hidden=true;return;}
  const stored=storeDraft(row.id,{rows,baseline,checks:editors.map(x=>x.check),updated:Date.now()});discard.hidden=false;
  draftStatus.textContent=stored?'Draft autosaved on this device · not yet saved to website.':'Draft kept in this tab only — browser storage unavailable. Download the tracklist before leaving.';
 }
 form.addEventListener('input',e=>{if(!e.target.matches('.bp-edit-row input'))return;const x=editors.find(x=>x.line.contains(e.target));if(x){if(e.target===x.start){x.check=false;x.forgetMarks();}x.showNote();}remember();});
 // Play a few seconds either side of a start time, then stop. Moving elsewhere in the mix cancels the stop.
 const hint=node('p','');hint.className='bp-timing-hint';hint.setAttribute('role','status');
 // Always one line tall, so the rows never move under the pointer while listening.
 const count=node('p','Press Play to count in');count.className='bp-countdown';count.setAttribute('aria-hidden','true');
 function showCount(){
  if(!clip||clip.at===null)return;
  const left=clip.at-preview.currentTime,now=left<=0&&left>-2;
  count.classList.toggle('bp-now',now);
  count.textContent=left>0?'Starts in '+Math.ceil(left):now?'NOW':'Started '+Math.floor(-left)+' seconds ago';
  if(!preview.paused)requestAnimationFrame(showCount);
 }
 function endCount(message){count.classList.remove('bp-now');count.textContent=message;}
 let clip=null;preview.addEventListener('timeupdate',()=>{if(clip&&!preview.seeking&&preview.currentTime>=clip.to)preview.pause();});preview.addEventListener('pause',()=>{if(clip&&clip.at!==null)endCount('Stopped');clip=null;});preview.addEventListener('seeking',()=>{if(clip&&(preview.currentTime<clip.from-1||preview.currentTime>clip.to)){if(clip.at!==null)endCount('Press Play to count in');clip=null;}});
 function playAround(x){let t;try{t=parseStart(x.start.value);}catch(e){hint.textContent=e.message;return;}if(t===null){hint.textContent='This track has no start time yet. Play the mix and press Mark time where it starts.';return;}clip=null;preview.currentTime=Math.max(0,t-5);clip={from:Math.max(0,t-5),to:t+12,at:t,row:x};preview.play().then(()=>{showCount();x.check=false;x.showNote();remember();hint.textContent='Track '+(editors.indexOf(x)+1)+' is set to '+x.start.value+'. If it comes in on NOW, leave it. If not, press Mark time on its row when it does.';}).catch(e=>{if(e.name!=='AbortError')hint.textContent='Could not play the recording.';});}
 backup.onclick=()=>{
  // Same layout as the TXT import reads, so an exported file can be imported again.
  const clean=v=>v.replace(/\s+/g,' ').trim(),stamp=v=>{try{const t=parseStart(v);return t===null?'':'['+[Math.floor(t/3600),String(Math.floor(t/60)%60).padStart(2,'0'),String(t%60).padStart(2,'0')].join(':')+'] ';}catch{return '['+clean(v)+'] ';}};
  const lines=['# '+clean(row.title),'',...snapshot().map(t=>{const artist=clean(t.artist);return stamp(t.start)+artist+(/\s[-–—|]\s/.test(artist)?'\t':' - ')+clean(t.title);})];
  const url=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=(row.title.replace(/[\\/:*?"<>|\x00-\x1f]+/g,' ').trim()||'Tracklist')+' tracklist.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 discard.onclick=()=>{if(saving||!confirm('Discard the local draft and restore the currently saved website tracklist?'))return;list.replaceChildren();editors.length=0;baseline.forEach(t=>addRow(t));remember();status.textContent='Restored the saved tracklist.';};
 function addRow(track={artist:'',title:'',start:null}){
  const line=node('div',''),number=node('strong',''),artist=document.createElement('input'),title=document.createElement('input'),start=document.createElement('input'),listen=node('button','▶ Play'),mark=node('button','Mark time'),up=node('button','▲'),down=node('button','▼'),remove=node('button','Remove'),undo=node('button','Undo time'),actions=node('div',''),note=node('p',''),marks=[];
  line.className='bp-edit-row';number.className='bp-edit-no';artist.required=title.required=true;artist.maxLength=200;title.maxLength=250;artist.placeholder='Artist';title.placeholder='Track / remix';start.placeholder='M:SS';artist.setAttribute('aria-label','Artist');title.setAttribute('aria-label','Track title');start.setAttribute('aria-label','Track start');artist.value=track.artist;title.value=track.title;start.value=typeof track.start==='string'?track.start:fmt(track.start);listen.type=mark.type=up.type=down.type=remove.type=undo.type='button';undo.hidden=true;up.className=down.className='bp-edit-move';up.setAttribute('aria-label','Move up');down.setAttribute('aria-label','Move down');actions.className='bp-edit-actions';note.className='bp-edit-note';
  mark.onclick=()=>{if(!Number.isFinite(preview.duration)){hint.textContent='Nothing is playing yet. Press Play on a row first, then Mark time.';return;}marks.push({start:start.value,check:entry.check});undo.hidden=false;start.value=fmt(preview.currentTime);if(clip?.row===entry&&clip.at!==null){clip.at=null;endCount('New time set');}entry.check=false;entry.showNote();remember();hint.textContent='Track '+(editors.indexOf(entry)+1)+' now starts at '+start.value+'. Pressed by accident? Use Undo time on its row. Not saved to the website yet.';};
  // Each press of Undo time takes back one press of Mark time. Typing or moving a time starts afresh.
  undo.onclick=()=>{const last=marks.pop();if(!last)return;start.value=last.start;entry.check=last.check;if(!clip||clip.at===null||clip.row===entry){if(clip)clip.at=null;endCount('Press Play to count in');}entry.showNote();remember();undo.hidden=!marks.length;if(undo.hidden)mark.focus({preventScroll:true});hint.textContent='Undone. Track '+(editors.indexOf(entry)+1)+(last.start.trim()?' is back to '+last.start+'.':' has no start time again.');};
  const entry={line,number,artist,title,start,up,down,check:!!track.check,forgetMarks(){marks.length=0;undo.hidden=true;},showNote(){const missing=!artist.value.trim()&&!!title.value.trim();note.textContent=[missing?'Add the artist name.':'',entry.check?'Check this start time: press Play, then adjust if needed.':''].filter(Boolean).join(' ');note.hidden=!note.textContent;line.classList.toggle('bp-needs-check',!note.hidden);}};listen.onclick=()=>playAround(entry);remove.onclick=()=>{const name=[artist.value.trim(),title.value.trim()].filter(Boolean).join(' - ');if(!confirm('Are you sure you want to remove track '+(editors.indexOf(entry)+1)+(name?', '+name:'')+'?'))return;editors.splice(editors.indexOf(entry),1);line.remove();renumber();remember();};up.onclick=()=>move(entry,-1,up);down.onclick=()=>move(entry,1,down);actions.append(listen,mark,up,down,remove,undo);line.append(number,artist,title,start,actions,note);entry.showNote();editors.push(entry);list.append(line);renumber();return entry;
 }
 function renumber(){editors.forEach((x,i)=>{x.number.textContent=String(i+1).padStart(2,'0');x.up.disabled=!i;x.down.disabled=i===editors.length-1;});}
 // Swap a track with its neighbour. Start times must run in order, so the earlier time always ends up on the upper row.
 function move(x,by,button){
  const from=editors.indexOf(x),to=from+by;if(saving||from<0||to<0||to>=editors.length)return;
  const other=editors[to],top=button.getBoundingClientRect().top;editors[from]=other;editors[to]=x;
  const [upper,lower]=by<0?[x,other]:[other,x];upper.line.after(lower.line);
  let kept=false;try{const a=parseStart(upper.start.value),b=parseStart(lower.start.value);if(a!==null&&b!==null&&a>b){[upper.start.value,lower.start.value]=[lower.start.value,upper.start.value];[upper.check,lower.check]=[lower.check,upper.check];x.forgetMarks();other.forgetMarks();kept=true;}}catch{}
  if(clip&&clip.at!==null&&(clip.row===x||clip.row===other)){clip.at=null;endCount('Press Play to count in');}
  x.showNote();other.showNote();renumber();remember();
  // Keep the row under the pointer so it can be moved several places in a row.
  window.scrollBy(0,button.getBoundingClientRect().top-top);(button.disabled?(button===x.up?x.down:x.up):button).focus({preventScroll:true});
  hint.textContent='Moved to track '+(to+1)+(kept?'. The start times stayed in order, so it now starts at '+x.start.value+'.':'.')+' Not saved to the website yet.';
 }
 if(restored&&equalRaw(restored.rows,baseline)){clearDraft(row.id);restored=null;}
 if(restored){restored.rows.forEach((t,i)=>addRow({...t,check:restored.checks?.[i]===true}));discard.hidden=false;details.open=true;draftStatus.textContent=equalRaw(restored.baseline,baseline)?'Restored your unfinished draft. Save to update the website.':'Restored a local draft; the website tracklist has changed since it was made. Review before saving.';}
 else{baseline.forEach(t=>addRow(t));draftStatus.textContent='No unsaved changes.';}
 add.onclick=()=>{if(editors.length<150){addRow();remember();}};
 form.onsubmit=async e=>{
  e.preventDefault();if(saving)return;remember();const submitted=snapshot();
  try{
   const tracks=submitted.map(x=>({artist:x.artist.trim(),title:x.title.trim(),start:parseStart(x.start)}));
   if(Number.isFinite(preview.duration)&&tracks.some(t=>t.start!==null&&t.start>=preview.duration))throw Error('A start time is outside this recording.');
   const unchecked=editors.filter(x=>x.check).length;if(unchecked&&!confirm(unchecked+(unchecked===1?' start time is':' start times are')+' still marked to check. Save anyway?')){status.textContent='Not saved. Rows marked in orange still need a check.';return;}
   saving=true;save.disabled=stickySave.disabled=true;discard.disabled=true;const result=await call(api,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,action:'tracklist',tracks})});
   if(!result.saved)throw Error('Save was not confirmed');
   baseline=rawTracks(result.tracks||tracks);timing.confirmTracks?.(result.tracks||tracks);
   if(equalRaw(snapshot(),submitted)){editors.forEach((x,i)=>{x.artist.value=baseline[i].artist;x.title.value=baseline[i].title;x.start.value=baseline[i].start;x.check=false;x.showNote();});}
   remember();status.textContent=trackDrafts.has(row.id)?'Saved earlier version. Newer changes are still in your draft.':tracks.length&&tracks.every(t=>t.start!==null)?'Saved — Now Playing will activate on the public player if the times fit the recording.':'Tracklist saved. Add all start times to enable automatic Now Playing.';
  }catch(e){status.textContent=e.message+' — your draft has been kept.';}finally{saving=false;save.disabled=stickySave.disabled=false;discard.disabled=false;}
 };
 const importer=document.createElement('div'),file=document.createElement('input'),importButton=node('button','Import TXT into editor'),importStatus=node('p',''),importLabel=node('label','Import TXT tracklist');
 file.type='file';file.accept='.txt,text/plain';importLabel.append(file);importButton.type='button';importButton.disabled=true;importStatus.setAttribute('role','status');file.onchange=()=>{importButton.disabled=!file.files[0];importStatus.textContent='';};
 importer.className='bp-text-import';importer.append(importLabel,node('p','One track per line: 01. 00:00 Artist - Track title, or Artist - Track title. Tab-separated columns also work. Import replaces the rows in this editor only; click Save tracklist after reviewing. Missing timestamps stay blank.'),importButton,importStatus);
 importButton.onclick=async()=>{const selected=file.files[0];if(!selected)return;if(selected.size>262144){importStatus.textContent='Choose a TXT file up to 256 KB.';return;}importButton.disabled=true;try{const {tracks,errors}=parseTracklistText(await selected.text());if(errors.length){importStatus.textContent=errors.slice(0,8).join(' · ')+(errors.length>8?' · '+(errors.length-8)+' more errors':'')+'. Existing rows unchanged.';return;}if(editors.length&&!confirm('Replace the tracklist rows in this editor with '+tracks.length+' imported tracks? Nothing is saved until you click Save tracklist.'))return;list.replaceChildren();editors.length=0;tracks.forEach(t=>addRow(t));remember();const timed=tracks.filter(t=>t.start!==null).length;importStatus.textContent='Imported '+tracks.length+' tracks ('+timed+' timestamps). Review the rows and click Save tracklist when ready.';file.value='';}catch(e){importStatus.textContent='Could not read the file: '+e.message;}finally{importButton.disabled=!file.files[0];}};
 const cueImporter=node('div',''),cueInput=document.createElement('input'),cueButton=node('button','Fill in from .cue'),cueStatus=node('p',''),cueLabel=node('label','Import rekordbox .cue file');
 cueInput.type='file';cueInput.accept='.cue';cueLabel.append(cueInput);cueButton.type='button';cueButton.disabled=true;cueStatus.setAttribute('role','status');cueInput.onchange=()=>{cueButton.disabled=!cueInput.files[0];cueStatus.textContent='';};
 cueImporter.className='bp-text-import';cueImporter.append(cueLabel,node('p','Fills in the artists, titles and start times, and tidies capitals. Find it beside the recording in Music, PioneerDJ, Recording. The MP3 must be the full, untrimmed recording. The file is read on this device only.'),cueButton,cueStatus);
 async function importCue(text){
  const {tracks,repeats}=BrysiCue.parse(text);if(tracks.length>150)throw Error('Maximum 150 tracks per recording.');
  if(editors.length&&!confirm('Replace the tracklist rows in this editor with '+tracks.length+' tracks from rekordbox? Nothing is saved until you click Save tracklist.'))return false;
  list.replaceChildren();editors.length=0;const added=tracks.map(t=>addRow({artist:t.artist,title:t.title,start:null}));remember();
  const summary='Added '+tracks.length+' tracks'+(repeats.length?' and left out '+repeats.length+' repeated '+(repeats.length===1?'entry':'entries'):'')+'. ';cueStatus.textContent=summary+'Listening to the mix to find where each track takes over…';
  let points,problem='';
  try{const {bass,duration}=await timing.bass();if(tracks.at(-1).time>=duration)throw Error('The .cue file is longer than this recording');points=BrysiCue.refine(tracks.map(t=>t.time),bass,duration,row.genre).points;}
  catch(e){problem=e.message;points=BrysiCue.estimate(tracks.map(t=>t.time),row.genre);}
  if(!form.isConnected)return true;
  // Leave any row alone that was timed or removed by hand while listening.
  added.forEach((x,i)=>{if(!editors.includes(x)||x.start.value.trim())return;x.start.value=fmt(points[i].start);x.check=!points[i].sure;x.showNote();});remember();
  const check=added.filter(x=>x.check&&editors.includes(x)).length;
  cueStatus.textContent=summary+(problem?problem+', so these are estimates from the rekordbox times. Check each one.':check?check+' start times are marked to check.':'All start times found.')+' Press Play on a row to hear it, then click Save tracklist.';return true;
 }
 async function startCue(read){cueButton.disabled=cueInput.disabled=true;try{if(await importCue(await read()))cueInput.value='';}catch(e){cueStatus.textContent=e.message+' Existing rows unchanged.';}finally{cueInput.disabled=false;cueButton.disabled=!cueInput.files[0];}}
 cueButton.onclick=()=>{const selected=cueInput.files[0];if(selected)startCue(()=>readCue(selected));};
 if(cueText)setTimeout(()=>startCue(async()=>cueText),0);
 const timing=timingPlayer(preview,row,fileToAnalyse);timing.querySelector('.bp-timing-controls').append(stickySave);timing.append(count,hint,draftStatus);const tools=node('div','');tools.className='bp-draft-tools';tools.append(backup,discard);form.append(guide,timing,tools,cueImporter,importer,list,add,save,status);details.append(summary,form);return details;
}
async function readCue(file){if(!/\.cue$/i.test(file.name)||file.size>262144)throw Error('Choose a rekordbox .cue file up to 256 KB.');return file.text();}
const artworkSources={logo:'/brysi-logo.png','pier-1':'/brysi-pier-mixes-1-front.jpg',favourites:'/favourites.png'};
function validateImage(file){if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5000000||file.size<12))throw Error('Choose JPG, PNG or WebP artwork up to 5 MB.');}
// Public pages show a small display copy. The original is uploaded untouched and still opens when a cover is enlarged.
async function smallCopy(file){
 const bitmap=await createImageBitmap(file),scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const g=canvas.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const encode=(type,quality)=>new Promise(done=>canvas.toBlob(done,type,quality));
 let blob=await encode('image/webp',.85);
 // Browsers without WebP encoding return PNG here, so use JPEG on the player's own background colour.
 if(blob?.type!=='image/webp'){g.globalCompositeOperation='destination-over';g.fillStyle='#100919';g.fillRect(0,0,canvas.width,canvas.height);blob=await encode('image/jpeg',.85);}
 if(!blob||blob.size>600000)throw Error('Could not create the display copy');return blob;
}
async function uploadSmall(id,file,side){const copy=await smallCopy(file);return call(api+'?'+new URLSearchParams({action:'artwork',id,side,size:'small'}),{method:'POST',headers:{'Content-Type':copy.type},body:copy});}
async function uploadArt(id,file,side='front'){
 validateImage(file);const saved=await call(api+'?'+new URLSearchParams({action:'artwork',id,side}),{method:'POST',headers:{'Content-Type':file.type},body:file});
 // Without a display copy the site shows the original, so a failure here must not fail the upload.
 try{await uploadSmall(id,file,side);}catch{}return saved;
}
$('make-small').onclick=async()=>{
 const button=$('make-small'),status=$('small-status');button.disabled=true;let made=0,ready=0,failed=0;
 try{
  const jobs=(await call(api)).rows.flatMap(row=>[...(row.artwork==='custom'?[[row,'front','1']]:[]),...(row.has_back?[[row,'back','back']]:[])]);
  for(const [i,[row,side,name]] of jobs.entries()){
   status.textContent='Checking cover '+(i+1)+' of '+jobs.length+'…';const url=api+'?'+new URLSearchParams({id:row.id,artwork:name});
   try{
    const check=await fetch(url+'&size=small',{method:'HEAD',cache:'no-store'});if(!check.ok)throw Error('Cover unavailable');
    if(check.headers.get('X-Artwork-Size')==='small'){ready++;continue;}
    const original=await fetch(url,{cache:'no-store'});if(!original.ok)throw Error('Cover unavailable');
    await uploadSmall(row.id,await original.blob(),side);made++;
   }catch{failed++;}
  }
  status.textContent='Finished: '+made+' created, '+ready+' already done'+(failed?', '+failed+' failed. Press the button again to retry.':'.');
 }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};
function savePicture(blob,name){
 const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download=(name.replace(/[\\/:*?"<>|\x00-\x1f]+/g,' ').trim()||'Cover')+'.'+(blob.type.slice(6).replace('jpeg','jpg')||'jpg');
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// Downloads the full-size cover as it is stored, not the small display copy.
function coverDownload(row,side,name,status){
 const button=node('button','Download '+side+' cover');button.type='button';
 button.onclick=async()=>{button.disabled=true;status.textContent='Getting the '+side+' cover…';try{const r=await fetch(api+'?'+new URLSearchParams({id:row.id,artwork:name}),{cache:'no-store'});if(!r.ok)throw Error();const blob=await r.blob();if(!blob.type.startsWith('image/'))throw Error();savePicture(blob,row.title+' '+side+' cover');status.textContent='Downloaded the '+side+' cover.';}catch{status.textContent='The '+side+' cover could not be downloaded. Refresh the page and try again.';}finally{button.disabled=false;}};
 return button;
}
function artEditor(row){
 const details=document.createElement('details'),summary=node('summary','Edit recording details'),form=document.createElement('form'),recordingTitle=document.createElement('input'),genre=document.createElement('select'),kind=document.createElement('select'),choice=document.createElement('select'),file=document.createElement('input'),img=document.createElement('img'),save=node('button','Save details'),status=node('p','');
 details.className='bp-track-editor';img.alt='Current front cover';img.style.cssText='width:160px;height:160px;object-fit:contain;display:block';img.src=row.artwork==='custom'?api+'?id='+encodeURIComponent(row.id)+'&artwork=1&size=small':artworkSources[row.artwork]||artworkSources.logo;
 recordingTitle.value=row.title;recordingTitle.required=true;recordingTitle.maxLength=140;for(const value of [...$('genre').options].map(o=>o.value))genre.add(new Option(value,value));genre.value=row.genre;
 for(const [value,label] of [['mix','DJ mix'],['track','Individual track']])kind.add(new Option(label,value));kind.value=row.kind||'mix';
 for(const [value,label] of [['','Keep current artwork'],['logo','Brysi logo'],['pier-1','Pier Mixes #1'],['favourites','Put Me In A Trance — Favourites']])choice.add(new Option(label,value));
 file.type='file';file.accept='image/jpeg,image/png,image/webp';let objectUrl;
 file.onchange=()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);try{validateImage(file.files[0]);if(file.files[0]){objectUrl=URL.createObjectURL(file.files[0]);img.src=objectUrl;}}catch(e){status.textContent=e.message;file.value='';}};
 choice.onchange=()=>{if(choice.value){file.value='';img.src=artworkSources[choice.value];}};
 const backFile=document.createElement('input'),backImg=document.createElement('img');backFile.type='file';backFile.accept='image/jpeg,image/png,image/webp';backImg.alt='Back cover preview';backImg.style.cssText='width:160px;height:160px;object-fit:contain;display:block';backImg.hidden=!row.has_back;if(row.has_back)backImg.src=api+'?id='+encodeURIComponent(row.id)+'&artwork=back&size=small';let backUrl;
 backFile.onchange=()=>{if(backUrl)URL.revokeObjectURL(backUrl);try{validateImage(backFile.files[0]);if(backFile.files[0]){backUrl=URL.createObjectURL(backFile.files[0]);backImg.src=backUrl;backImg.hidden=false;}else{backImg.hidden=!row.has_back;if(row.has_back)backImg.src=api+'?id='+encodeURIComponent(row.id)+'&artwork=back&size=small';}}catch(e){status.textContent=e.message;backFile.value='';backImg.hidden=!row.has_back;if(row.has_back)backImg.src=api+'?id='+encodeURIComponent(row.id)+'&artwork=back&size=small';}};
 const label=(text,input)=>{const l=node('label',text);l.append(input);return l;};save.type='submit';status.setAttribute('role','status');
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const image=file.files[0],back=backFile.files[0];validateImage(image);validateImage(back);const title=recordingTitle.value.trim();if(!title)throw Error('Enter a recording title.');await put({id:row.id,action:'details',title,genre:genre.value,kind:kind.value,artwork:image?null:choice.value||null});if(image)await uploadArt(row.id,image);if(back)await uploadArt(row.id,back,'back');if(backUrl)URL.revokeObjectURL(backUrl);if(objectUrl)URL.revokeObjectURL(objectUrl);await load();$('status').textContent='Recording details saved: '+recordingTitle.value.trim();}catch(e){status.textContent=e.message;save.disabled=false;}};
 form.append(label('Recording title',recordingTitle),label('Genre',genre),label('Recording type',kind),img,...(row.artwork==='custom'?[coverDownload(row,'front','1',status)]:[]),label('Choose existing front cover',choice),label('Upload new front cover (up to 5 MB)',file),label('Upload or replace back cover (up to 5 MB)',backFile),backImg,...(row.has_back?[coverDownload(row,'back','back',status)]:[]),save,status);details.append(summary,form);return details;
}
let artPreviewUrl,backPreviewUrl;
// The picture inside the chosen MP3 becomes the front cover, unless a cover was chosen by hand.
let coverFromMp3=false,settingCover=false,coverRead=0;
function setCover(file){const box=new DataTransfer();if(file)box.items.add(file);settingCover=!!file;try{$('art-file').files=box.files;$('art-file').dispatchEvent(new Event('change'));}finally{settingCover=false;}}
async function useMp3Cover(mp3){
 const token=++coverRead;if(coverFromMp3)setCover(null);$('cover-status').textContent='';if(!mp3){readingCover=false;return;}
 readingCover=true;let note='';
 try{
  const found=await BrysiMp3Cover.read(mp3);if(token!==coverRead)return;
  if($('art-file').files[0])note='';
  else if(!found)note='No cover found inside this MP3. You can choose one yourself.';
  else if(found.data.length>5000000)note='The cover inside this MP3 is over 5 MB, so it was not used. Choose a smaller one.';
  else setCover(new File([found.data],'cover-from-mp3.'+found.type.slice(6).replace('jpeg','jpg'),{type:found.type}));
 }catch{note='The cover inside this MP3 could not be read. You can choose one yourself.';}
 finally{if(token===coverRead){readingCover=false;$('cover-status').textContent=note;update();}}
}
// Saves the exact picture from the MP3, named after the MP3.
$('cover-save').onclick=()=>{
 const cover=$('art-file').files[0],mp3=$('file').files[0];if(!coverFromMp3||!cover)return;
 savePicture(cover,((mp3?.name||'').replace(/\.mp3$/i,'').trim()||'Mix')+' front cover');
};
$('cover-remove').onclick=()=>{if(!busy&&!pending)setCover(null);};
$('art-file').onchange=()=>{const file=$('art-file').files[0],img=$('art-preview');if(artPreviewUrl)URL.revokeObjectURL(artPreviewUrl);img.hidden=true;try{validateImage(file);if(file){artPreviewUrl=URL.createObjectURL(file);img.src=artPreviewUrl;img.hidden=false;}}catch(e){$('msg').textContent=e.message;$('art-file').value='';}coverFromMp3=settingCover&&!!$('art-file').files[0];$('cover-source').hidden=!coverFromMp3;};
$('back-file').onchange=()=>{const file=$('back-file').files[0],img=$('back-preview');if(backPreviewUrl)URL.revokeObjectURL(backPreviewUrl);img.hidden=true;try{validateImage(file);if(file){backPreviewUrl=URL.createObjectURL(file);img.src=backPreviewUrl;img.hidden=false;}}catch(e){$('msg').textContent=e.message;$('back-file').value='';}};
// The same groups as the public mix library. A test keeps this copy identical to brysi-player.js.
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
const TRACK_GROUP='Individual Tracks',openGroups=new Set();
// Puts each recording under its series. Groups stay open or closed when the list reloads.
function showGroups(entries){
 const groups=new Map();for(const e of entries){const name=e.row.kind==='track'?TRACK_GROUP:seriesFor(e.row);if(!groups.has(name))groups.set(name,[]);groups.get(name).push(e);}
 for(const name of [...seriesOrder,TRACK_GROUP]){
  const list=groups.get(name);if(!list)continue;list.sort((a,b)=>a.row.title.localeCompare(b.row.title,'en-GB',{numeric:true,sensitivity:'base'}));
  const box=node('details',''),drafts=list.filter(e=>!e.row.approved).length,summary=node('summary',name),count=node('span',list.length+(drafts?' · '+drafts+' not published':''));
  box.className='bp-group';summary.append(count);if(list.some(e=>e.show))openGroups.add(name);box.open=openGroups.has(name);
  box.addEventListener('toggle',()=>{if(box.open)openGroups.add(name);else openGroups.delete(name);});box.append(summary,...list.map(e=>e.item));$('rows').append(box);
 }
}
// A button that opens and closes one of the editing panels under a recording.
function panelButton(panel,text){
 const button=node('button',text),sync=()=>button.setAttribute('aria-expanded',String(panel.open));button.type='button';panel.classList.add('bp-panel');
 // One panel at a time across the whole list. Typed changes stay in a closed panel, and the button stays under the pointer.
 button.onclick=()=>{const top=button.getBoundingClientRect().top;if(!panel.open)for(const other of $('rows').querySelectorAll('.bp-panel[open]'))other.open=false;panel.open=!panel.open;window.scrollBy(0,button.getBoundingClientRect().top-top);};panel.addEventListener('toggle',sync);sync();return button;
}
async function load(uploadId,uploadedFile,cueText){try{const d=await call(api);ready=true;$('status').textContent='Private storage connected';for(const p of $('rows').querySelectorAll('.bp-track-editor audio'))timingDisposers.get(p)?.();$('rows').replaceChildren();const entries=[];for(const row of d.rows){const item=node('article',''),title=node('strong',row.title+' · '+row.genre+' · '+(row.kind==='track'?'Individual track':'DJ mix')),desc=node('p',Math.round(row.bytes/1000000)+' MB · '+(row.approved?'Publicly available':'Private draft')),preview=node('button','Preview recording'),publish=node('button','Publish publicly'),disable=node('button','Unpublish'),remove=node('button','Delete');preview.onclick=()=>{$('local-preview').pause();$('stored-preview').src=api+'?id='+encodeURIComponent(row.id);$('stored-preview').play().catch(()=>{});};publish.disabled=!!row.approved;disable.disabled=!row.approved;const form=node('form',''),label=node('label','Permission evidence for the recording and underlying music'),evidence=document.createElement('textarea'),rights=node('label',''),check=document.createElement('input'),submit=node('button','Confirm & publish publicly');form.className='publish-form';form.hidden=true;evidence.required=true;evidence.maxLength=2000;evidence.rows=3;label.append(evidence);check.type='checkbox';check.required=true;rights.className='publish-rights';rights.append(check,document.createTextNode('I have permission to stream this recording and its underlying music publicly.'));submit.type='submit';form.append(label,rights,submit);const editor=trackEditor(row,row.id===uploadId&&row.kind!=='track'?uploadedFile:null,row.id===uploadId&&row.kind!=='track'?cueText:null);if(row.id===uploadId&&row.kind!=='track')editor.open=true;const canPublish=()=>{if(!trackDrafts.has(row.id))return true;editor.open=true;editor.scrollIntoView({block:'start',behavior:'smooth'});$('status').textContent='Save the unfinished tracklist for '+row.title+' before publishing.';editor.querySelector('.bp-draft-status').textContent='Save your draft before publishing this recording. Your edits have been kept.';return false;};publish.onclick=()=>{if(!canPublish())return;form.hidden=!form.hidden;if(!form.hidden)evidence.focus();};form.onsubmit=async e=>{e.preventDefault();if(!canPublish()||!evidence.value.trim()||!check.checked)return;submit.disabled=true;try{const result=await call(api,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.id,action:'publish',evidence:evidence.value.trim(),confirm:true})});if(result.approved!==true)throw Error('Publication was not confirmed');await load();$('status').textContent='Published successfully: '+row.title+' — now available on Brysi Player.';}catch(e){$('status').textContent=e.message;submit.disabled=false;}};disable.onclick=()=>action({id:row.id,action:'disable'});remove.className='bp-delete-mix';remove.disabled=!!row.approved;if(row.approved)remove.title='Unpublish it first';
 remove.onclick=async()=>{if(busy||!confirm('ARE YOU SURE?\n\nThis permanently deletes “'+row.title+'”: the MP3, its covers and its tracklist. It cannot be undone.'))return;for(const b of [remove,publish,preview])b.disabled=true;$('status').textContent='Deleting '+row.title+'…';$('stored-preview').pause();try{await put({id:row.id,action:'delete',title:row.title,confirm:true});trackDrafts.delete(row.id);try{localStorage.removeItem(draftPrefix+row.id);}catch{}updateDraftWarning();await load();$('status').textContent='Deleted: '+row.title;}catch(e){$('status').textContent='Not deleted: '+e.message;for(const b of [remove,publish,preview])b.disabled=false;}};
 const art=artEditor(row);item.append(title,desc,preview,panelButton(art,'Edit details'),panelButton(editor,'Edit tracklist'),publish,disable,remove,form,art,editor);entries.push({row,item,show:row.id===uploadId||editor.open});}showGroups(entries);if(!d.rows.length)$('rows').append(node('p','No recordings uploaded.'));}catch(e){ready=false;$('status').textContent=e.message;}finally{update();}}
async function action(body){try{await call(api,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});await load();}catch(e){$('status').textContent=e.message;}}
$('refresh').onclick=()=>load();$('file').onchange=()=>{const a=$('local-preview');a.pause();a.removeAttribute('src');a.load();if(localURL)URL.revokeObjectURL(localURL);let file=$('file').files[0];if(file){localURL=URL.createObjectURL(file);a.src=localURL;}useMp3Cover(file);update();};
const progress=(done,total)=>{$('upload-progress').hidden=false;$('upload-progress').value=Math.round(done/total*100);$('msg').textContent='Uploading privately · '+$('upload-progress').value+'% ('+(done/1000000).toFixed(1)+' / '+(total/1000000).toFixed(1)+' MB)';};
const put=body=>call(api,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
async function retry(fn){let error;for(let i=0;i<3;i++){try{return await fn();}catch(e){error=e;if(i<2)await new Promise(r=>setTimeout(r,600*(i+1)));}}throw error;}
$('upload-form').onsubmit=async e=>{e.preventDefault();const file=$('file').files[0];if(busy||readingCover||!ready||!file)return;if(!/\.mp3$/i.test(file.name)||file.size<1||file.size>500000000){$('msg').textContent='Select an MP3 up to 500 MB.';return;}try{validateImage($('art-file').files[0]);validateImage($('back-file').files[0]);}catch(e){$('msg').textContent=e.message;return;}let cueText=null;const cueFile=$('cue-file').files[0];busy=true;update();$('msg').textContent='Preparing private upload…';try{
 if(cueFile){if($('kind').value==='track')throw Error('A .cue file is only for DJ mixes. Remove it or change the recording type.');cueText=await readCue(cueFile);BrysiCue.parse(cueText);}
 if(!pending){const d=await call(api+'?'+new URLSearchParams({action:'start',title:$('title').value,genre:$('genre').value,artwork:'logo',bytes:String(file.size)}),{method:'POST'});if(!d.id||!Number.isSafeInteger(d.chunkBytes)||d.chunkBytes<5242880)throw Error('Unexpected upload response');pending={id:d.id,chunkBytes:d.chunkBytes,parts:[],file};}
 const {id,chunkBytes,parts}=pending,total=Math.ceil(file.size/chunkBytes);
 for(let i=parts.length;i<total;i++){progress(i*chunkBytes,file.size);const part=await retry(()=>call(api+'?'+new URLSearchParams({action:'part',id,part:String(i+1)}),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file.slice(i*chunkBytes,Math.min(file.size,(i+1)*chunkBytes))}));if(part.partNumber!==i+1||!part.etag)throw Error('Invalid chunk response');parts.push(part);}
 progress(file.size,file.size);$('msg').textContent='Finalising private recording…';await retry(()=>put({id,action:'complete',parts}));await put({id,action:'details',kind:$('kind').value});if($('art-file').files[0]){ $('msg').textContent='Saving artwork…';await uploadArt(id,$('art-file').files[0]);}if($('back-file').files[0]){$('msg').textContent='Saving back cover…';await uploadArt(id,$('back-file').files[0],'back');}pending=null;$('msg').textContent='Private recording saved. Find it under Stored recordings and select Publish publicly when ready.';await load(id,file,cueText);
 }catch(e){$('msg').textContent=e.message+(pending?' — press Resume private upload to retry without starting over.':'');}finally{busy=false;update();}};
// Drop the MP3, .cue and cover onto the form together.
const uploadForm=$('upload-form');uploadForm.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect=busy||pending?'none':'copy';}});
uploadForm.addEventListener('drop',e=>{
 if(!e.dataTransfer?.files.length)return;e.preventDefault();if(busy||pending)return;const used=[],skipped=[];
 for(const file of e.dataTransfer.files){const id=/\.mp3$/i.test(file.name)?'file':/\.cue$/i.test(file.name)?'cue-file':/^image\/(?:jpeg|png|webp)$/.test(file.type)?'art-file':null;if(!id){skipped.push(file.name);continue;}const box=new DataTransfer();box.items.add(file);$(id).files=box.files;$(id).dispatchEvent(new Event('change'));used.push(file.name);}
 $('msg').textContent=[used.length?'Added '+used.join(', ')+'.':'',skipped.length?'Not used: '+skipped.join(', ')+'.':''].filter(Boolean).join(' ');
});
$('cancel-upload').onclick=async()=>{if(busy||!pending||!confirm('Discard this incomplete private upload?'))return;busy=true;update();try{await put({id:pending.id,action:'abort'});pending=null;$('upload-progress').hidden=true;$('msg').textContent='Incomplete upload discarded.';}catch(e){$('msg').textContent=e.message;}finally{busy=false;update();}};
addEventListener('pagehide',()=>{if(localURL)URL.revokeObjectURL(localURL);if(artPreviewUrl)URL.revokeObjectURL(artPreviewUrl);if(backPreviewUrl)URL.revokeObjectURL(backPreviewUrl)});load();})();