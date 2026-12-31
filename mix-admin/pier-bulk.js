/* Bulk import for the private Pier CD Upload Centre: one folder in, one private draft per CD. */
(function(root){
 'use strict';
 const natural=(a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}),clean=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
 // Track number as written in a file name: "TRACK 12 ...", "Track No01-...", "14-Artist-Title", "Danny Walsh B4 (12)".
 function fileNumber(name){const base=name.replace(/\.mp3$/i,''),m=/track[\s_-]*(?:no)?[\s_.-]*0*(\d{1,2})(?!\d)/i.exec(base)||/^0*(\d{1,2})(?!\d)/.exec(base)||/\(0*(\d{1,2})\)$/.exec(base);return m?String(Number(m[1])):'';}
 // items: [{path,size,...}]. Returns one plan per CD: the release by its USB title, then the disc by its USB folder name.
 function plan(items,editions,stored){
  const byTitle=new Map(),dupes=new Set();
  for(const e of editions){const k=clean(e.usbTitle);if(!k)continue;if(byTitle.has(k))dupes.add(k);byTitle.set(k,e);}
  const groups=new Map();
  for(const item of items){const segs=item.path.split(/[\\/]/),file=segs.pop(),mp3=/\.mp3$/i.test(file),other=/\.(wma|wav|m4a|aac|aiff?|flac|ogg)$/i.exec(file);if(!mp3&&!other)continue;
   // The deepest match wins, because some releases sit inside another release's folder.
   const at=segs.findLastIndex(s=>byTitle.has(clean(s))),title=at<0?'':clean(segs[at]);if(!title&&!mp3)continue;
   const e=byTitle.get(title),discs=e?.usbDiscs||[],folder=segs[at+1]||'',d=discs.length===1?discs[0]:discs.find(x=>folder&&clean(x.label)===clean(folder));
   const k=e?title+'|'+(d?d.number:'?'+clean(folder)):'?'+segs.join('/'),name=e?segs[at]+(discs.length===1?'':d?' · CD '+d.number:folder?' · '+folder:''):segs.join('/')||'Loose files';
   if(!groups.has(k))groups.set(k,{title,name,disc:d,items:[],other:''});const g=groups.get(k);if(mp3)g.items.push(item);else g.other=other[1].toUpperCase();}
  return [...groups.values()].sort((a,b)=>natural(a.name,b.name)).map(g=>{
   const files=g.items.slice().sort((a,b)=>natural(a.path,b.path)),e=byTitle.get(g.title),out={name:g.name,edition:e||null,disc:'',parts:[],bytes:files.reduce((n,f)=>n+f.size,0),state:'ready',note:''};
   const skip=(state,note)=>Object.assign(out,{state,note});
   if(!e||dupes.has(g.title))return skip('skip','No single matching release in the archive.');
   const d=g.disc;if(!d)return skip('skip','This folder is not one of the discs listed for this release.');
   out.disc=String(d.number);
   if(/PUBLICATION BLOCKER/i.test(e.status||''))return skip('skip','Marked as not to be put online.');
   if(stored.some(r=>r.dj===e.dj&&String(r.volume)===e.volume&&String(r.disc)===out.disc))return skip('stored','');
   if(!files.length)return skip('skip',g.other+' files. Only MP3s can be uploaded, so choose the folder with the MP3 copies.');
   if(files.length>40||files.some(f=>!f.size||f.size>90000000))return skip('skip','Needs 1–40 MP3s, each no more than 90 MB.');
   if(d.files&&d.files!==files.length)return skip('skip','Expected '+d.files+' files, found '+files.length+'.');
   const tracks=e.tracks.filter(t=>String(t.disc)===out.disc),known=new Set(tracks.map(t=>String(t.number)));
   let numbers=files.map(()=>'');
   // One listed track for a whole disc of files is a continuous-mix entry, not track 1.
   if(tracks.length===1&&files.length>1);
   else if(tracks.length===files.length)numbers=tracks.map(t=>String(t.number));
   else{const names=files.map(f=>f.path.split(/[\\/]/).pop()),n=names.map(fileNumber),used=n.filter(Boolean),intro=names.filter((x,i)=>!n[i]&&/\b(start|intro)\b/i.test(x)).length;
    // One unnumbered intro file may sit beside numbered tracks; it stays unmatched.
    if(used.length&&intro<2&&used.length+intro===files.length&&new Set(used).size===used.length)numbers=n.map(x=>known.has(x)?x:'');}
   out.parts=files.map((f,i)=>({item:f,number:numbers[i]}));
   const matched=numbers.filter(Boolean).length;
   out.note=matched+' of '+files.length+' files matched'+(tracks.length!==files.length?' (tracklist has '+tracks.length+')':'');
   return out;});
 }
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 // Stores one CD as a private draft. Never approves it. deps: {api,fetch,duration,progress,id,pause}
 async function store(p,deps){
  const {api,progress=()=>{},pause=1500}=deps,go=deps.fetch,id=deps.id,e=p.edition,n=p.parts.length;
  const send=(url,opts)=>go(url,{cache:'no-store',...opts}),put=body=>send(api,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const reason=async r=>(await r.json().catch(()=>({}))).error||'Request failed ('+r.status+')';
  const manifest=[];
  for(const part of p.parts)manifest.push({bytes:part.item.size,duration:await deps.duration(part.item.file),track_number:part.number});
  try{
   for(let i=0;i<n;i++){
    progress('Track '+(i+1)+' of '+n);
    for(let attempt=1;;attempt++){
     let r=null,error='Connection or sign-in problem';
     try{r=await send(api+'?'+new URLSearchParams({dj:e.dj,volume:e.volume,disc:p.disc,batch:id,part:String(i+1)}),{method:'POST',headers:{'Content-Type':'audio/mpeg'},body:p.parts[i].item.file});}catch{}
     // After a lost reply the part may already be stored; the finalise step checks its size.
     if(r&&(r.ok||(attempt>1&&r.status===409)))break;
     if(r)error=await reason(r);
     if(attempt===3||(r&&r.status<500))throw Error('Track '+(i+1)+': '+error);
     await wait(pause*attempt);
    }
   }
   progress('Checking');
   let r;try{r=await put({id,action:'finalise',dj:e.dj,volume:e.volume,disc:p.disc,parts:manifest});}catch{throw Error('Connection lost while finishing. Refresh stored CDs before trying again.');}
   if(!r.ok)throw Error(await reason(r));
   return id;
  }catch(error){
   // The server refuses this if the CD was finalised, so a stored CD is never removed here.
   try{await put({id,action:'discard-parts',count:n});}catch{}
   throw error;
  }
 }
 root.PierBulk={plan,store,fileNumber};
})(globalThis);
