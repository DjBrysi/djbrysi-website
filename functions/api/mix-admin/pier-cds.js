import {authorized} from '../../_shared/admin-auth.js';
import {MAX_BYTES,json,validId,storageKey,setup,edition,validateTimes,stream,partKey,validPart,partsFor,audioRow,validateManifest,withParts,privateCover} from '../../_shared/pier-cds.js';
export async function onRequest({request,env}){
 if(!await authorized(request,env))return json({error:'Administrator authentication required'},403);
 const url=new URL(request.url),id=url.searchParams.get('id');
 if(!['GET','HEAD','POST','PUT'].includes(request.method))return json({error:'Method not allowed'},405);
 if(!env.PIER_CD_AUDIO||!env.CLUB_DB)return json({error:'Private CD storage not connected',storage:false},503);
 if(['POST','PUT'].includes(request.method)&&request.headers.get('Origin')!==url.origin)return json({error:'Invalid origin'},403);
 try{
 await setup(env);
 const side=url.searchParams.get('cover');
 if(side!==null){
  if(!validId(id))return json({error:'Unknown stored CD'},404);
  const row=await env.CLUB_DB.prepare('SELECT id,dj,volume FROM pier_cd_audio WHERE id=?').bind(id).first();
  return row?await privateCover(request,env,row,side):json({error:'Unknown stored CD'},404);
 }
 if(request.method==='GET'||request.method==='HEAD'){
  if(id!==null){if(!validId(id))return json({error:'Not found'},404);const row=await env.CLUB_DB.prepare('SELECT id,bytes FROM pier_cd_audio WHERE id=?').bind(id).first();const audio=row&&await audioRow(env,row,url.searchParams.get('part'));return audio?stream(request,env,audio):json({error:'Not found'},404);}
  if(request.method==='HEAD')return json({error:'Not found'},404);
  const {results}=await env.CLUB_DB.prepare('SELECT * FROM pier_cd_audio ORDER BY created_at DESC,id').all();
  return json({storage:true,memberRelease:env.BRYSI_PIER_STREAMING_ENABLED==='1',rows:await withParts(env,results)});
 }
 if(request.method==='POST'){
  const dj=url.searchParams.get('dj'),volume=url.searchParams.get('volume'),disc=url.searchParams.get('disc');
  const tracks=await edition(request,env,dj,volume,disc);if(!tracks)return json({error:'Unknown archive edition or disc'},400);
  const size=Number(request.headers.get('Content-Length'));if(!Number.isSafeInteger(size)||size<1||size>MAX_BYTES||!request.body)return json({error:'MP3 must be between 1 byte and 90 MB'},413);
  if(request.headers.get('Content-Type')!=='audio/mpeg')return json({error:'MP3 audio required'},415);
  const batch=url.searchParams.get('batch'),part=url.searchParams.get('part');
  if(batch!==null||part!==null){
   if(!validId(batch)||(!validPart(part)||Number(part)>40))return json({error:'Invalid batch or track'},400);
   if(await env.CLUB_DB.prepare('SELECT id FROM pier_cd_audio WHERE id=?').bind(batch).first())return json({error:'CD is already finalised'},409);
   const key=partKey(batch,Number(part));
   const obj=await env.PIER_CD_AUDIO.put(key,request.body,{httpMetadata:{contentType:'audio/mpeg'},onlyIf:{etagDoesNotMatch:'*'},customMetadata:{purpose:'private-pier-cd-part',dj,volume,disc}});
   if(!obj||obj.size!==size){if(obj)await env.PIER_CD_AUDIO.delete(key);return json({error:'Upload size mismatch'},409);}
   return json({uploaded:true},201);
  }
  let timestamps;try{timestamps=validateTimes(request.headers.get('X-Pier-Timestamps')||'{}',tracks);}catch{return json({error:'Invalid track timestamps'},400);}
  const newId=crypto.randomUUID(),key=storageKey(newId);
  const obj=await env.PIER_CD_AUDIO.put(key,request.body,{httpMetadata:{contentType:'audio/mpeg'},customMetadata:{purpose:'private-pier-cd'}});
  if(!obj||obj.size!==size){if(obj)await env.PIER_CD_AUDIO.delete(key);return json({error:'Upload size mismatch'},409);}
  try{await env.CLUB_DB.prepare('INSERT INTO pier_cd_audio(id,dj,volume,disc,bytes,timestamps) VALUES(?,?,?,?,?,?)').bind(newId,dj,volume,disc,size,timestamps).run();}
  catch(e){await env.PIER_CD_AUDIO.delete(key);throw e;}
  return json({id:newId,approved:false},201);
 }
 const raw=await request.text();if(raw.length>24000)return json({error:'Too large'},413);
 let d;try{d=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
 if(!validId(d?.id))return json({error:'Invalid disc'},400);
 const row=await env.CLUB_DB.prepare('SELECT * FROM pier_cd_audio WHERE id=?').bind(d.id).first();
 if(d.action==='finalise'){
  if(row)return json({error:'CD is already finalised'},409);
  const tracks=await edition(request,env,d.dj,d.volume,d.disc);if(!tracks)return json({error:'Unknown archive edition or disc'},400);
  let manifest;try{manifest=validateManifest(d.parts,tracks);}catch(e){return json({error:e.message},400);}
  for(const p of manifest.parts){const obj=await env.PIER_CD_AUDIO.head(partKey(d.id,p.position));if(!obj||obj.size!==p.bytes||obj.customMetadata?.dj!==d.dj||obj.customMetadata?.volume!==d.volume||obj.customMetadata?.disc!==d.disc)return json({error:'Missing or mismatched track '+p.position},409);}
  await env.CLUB_DB.batch([env.CLUB_DB.prepare('INSERT INTO pier_cd_audio(id,dj,volume,disc,bytes,timestamps) VALUES(?,?,?,?,?,?)').bind(d.id,d.dj,d.volume,d.disc,manifest.bytes,manifest.timestamps),...manifest.parts.map(p=>env.CLUB_DB.prepare('INSERT INTO pier_cd_parts(cd_id,position,bytes,duration,track_number) VALUES(?,?,?,?,?)').bind(d.id,p.position,p.bytes,p.duration,p.track_number))]);
  return json({id:d.id,approved:false},201);
 }
 if(d.action==='discard-parts'){
  if(row)return json({error:'CD is already finalised'},409);
  if(!Number.isInteger(d.count)||d.count<1||d.count>40)return json({error:'Invalid count'},400);
  await env.PIER_CD_AUDIO.delete(Array.from({length:d.count},(_,i)=>partKey(d.id,i+1)));return json({discarded:true});
 }
 if(!row)return json({error:'Not found'},404);
 if(d.action==='timestamps'){
  if((await partsFor(env,row.id)).length)return json({error:'Split tracks use automatically calculated timestamps'},400);
  const tracks=await edition(request,env,row.dj,row.volume,row.disc);if(!tracks)return json({error:'Archive edition unavailable'},400);
  let ts;try{ts=validateTimes(JSON.stringify(d.timestamps),tracks);}catch{return json({error:'Invalid timestamps'},400);}
  await env.CLUB_DB.prepare('UPDATE pier_cd_audio SET timestamps=? WHERE id=?').bind(ts,row.id).run();return json({saved:true});
 }
 if(d.action==='disable'){await env.CLUB_DB.prepare('UPDATE pier_cd_audio SET approved=0 WHERE id=?').bind(row.id).run();return json({approved:false});}
 if(d.action==='remove'){
  if(d.confirm!==true)return json({error:'Confirm the removal'},400);
  if(row.approved)return json({error:'Disable member playback before removing this CD'},409);
  // Audio goes first: if anything fails, the CD stays listed and can be removed again. Release artwork is kept.
  await env.PIER_CD_AUDIO.delete([storageKey(row.id),...(await partsFor(env,row.id)).map(p=>partKey(row.id,p.position))]);
  await env.CLUB_DB.batch([env.CLUB_DB.prepare('DELETE FROM pier_cd_parts WHERE cd_id=?').bind(row.id),env.CLUB_DB.prepare('DELETE FROM pier_cd_audio WHERE id=?').bind(row.id)]);
  return json({removed:true});
 }
 if(d.action==='approve'){
  if(d.confirm!==true||typeof d.evidence!=='string'||!d.evidence.trim()||d.evidence.length>2000)return json({error:'Rights evidence required'},400);
  const parts=await partsFor(env,row.id);
  if(parts.length){for(const p of parts){const obj=await env.PIER_CD_AUDIO.head(partKey(row.id,p.position));if(!obj||obj.size!==p.bytes)return json({error:'Audio unavailable'},409);}}
  else{const obj=await env.PIER_CD_AUDIO.head(storageKey(row.id));if(!obj||obj.size!==row.bytes)return json({error:'Audio unavailable'},409);}
  await env.CLUB_DB.batch([env.CLUB_DB.prepare('UPDATE pier_cd_audio SET approved=0 WHERE dj=? AND volume=? AND disc=?').bind(row.dj,row.volume,row.disc),env.CLUB_DB.prepare('UPDATE pier_cd_audio SET approved=1,evidence=? WHERE id=?').bind(d.evidence.trim(),row.id)]);
  return json({approved:true,memberRelease:env.BRYSI_PIER_STREAMING_ENABLED==='1'});
 }
 return json({error:'Unknown action'},400);
 }catch{return json({error:'CD management unavailable'},503);}
}
