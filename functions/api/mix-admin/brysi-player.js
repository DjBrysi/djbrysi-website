import {authorized} from '../../_shared/admin-auth.js';
import {setup,json,MAX_BYTES,SINGLE_MAX_BYTES,CHUNK_BYTES,validId,key,metadata,play,setupUploads,expectedPart,validParts,setupRecordingTypes,setupBackCovers,artworkKey,imageType,getArtwork,artworks,genres,storeWaveform,SMALL_MAX_BYTES,storeSmallArtwork,deleteRecording} from '../../_shared/brysi-player.js';
import {setupTracklists,withTracks,validateTracks} from '../../_shared/brysi-tracklists.js';
export async function onRequest({request,env}){
 if(!await authorized(request,env))return json({error:'Administrator authentication required'},403);
 if(!['GET','HEAD','POST','PUT'].includes(request.method))return json({error:'Method not allowed'},405);
 if(!env.CLUB_DB||!env.PIER_CD_AUDIO)return json({error:'Private audio storage unavailable'},503);
 const url=new URL(request.url),id=url.searchParams.get('id');
 if(['POST','PUT'].includes(request.method)&&request.headers.get('Origin')!==url.origin)return json({error:'Invalid origin'},403);
 try{await setup(env);await setupRecordingTypes(env);await setupBackCovers(env);
 if(['GET','HEAD'].includes(request.method)){
  if(id!==null){if(!validId(id))return json({error:'Not found'},404);const row=await env.CLUB_DB.prepare('SELECT id,bytes FROM brysi_mixes WHERE id=?').bind(id).first();if(!row)return json({error:'Not found'},404);const side=url.searchParams.get('artwork'),options={small:url.searchParams.get('size')==='small'};return side==='back'?await getArtwork(request,env,id,'back',options):side==='1'?await getArtwork(request,env,id,'front',options):await play(request,env,row);}
  if(request.method==='HEAD')return json({error:'Not found'},404);await setupTracklists(env);const {results}=await env.CLUB_DB.prepare("SELECT m.id,m.title,m.genre,m.artwork,m.bytes,m.approved,CASE WHEN b.id IS NULL THEN 0 ELSE 1 END AS has_back,COALESCE(k.kind,'mix') AS kind,t.tracks AS track_json FROM brysi_mixes m LEFT JOIN brysi_back_covers b ON b.id=m.id LEFT JOIN brysi_recording_types k ON k.id=m.id LEFT JOIN brysi_mix_tracklists t ON t.id=m.id ORDER BY m.created_at DESC,m.id").all();return json({rows:results.map(withTracks)});
 }
 const action=url.searchParams.get('action');
 if(request.method==='POST'&&action==='artwork'){
  const side=url.searchParams.get('side')||'front';if(!['front','back'].includes(side))return json({error:'Invalid cover side'},400);
  if(!validId(id)||!await env.CLUB_DB.prepare('SELECT id FROM brysi_mixes WHERE id=?').bind(id).first())return json({error:'Recording not found'},404);
  const small=url.searchParams.get('size')==='small',size=Number(request.headers.get('Content-Length'));if(!Number.isSafeInteger(size)||size<12||size>(small?SMALL_MAX_BYTES:5000000))return json({error:small?'Display copy is too large':'Artwork must be JPG, PNG or WebP up to 5 MB'},413);
  const bytes=await request.arrayBuffer(),type=imageType(bytes);if(bytes.byteLength!==size||!type)return json({error:'Invalid image file'},415);
  if(small)return await storeSmallArtwork(env,id,side,bytes,type)?json({saved:true}):json({error:'Upload the original artwork first'},409);
  await env.PIER_CD_AUDIO.put(artworkKey(id,side),bytes,{httpMetadata:{contentType:type}});
  if(side==='back')await env.CLUB_DB.prepare('INSERT OR IGNORE INTO brysi_back_covers(id) VALUES(?)').bind(id).run();
  else await env.CLUB_DB.prepare("UPDATE brysi_mixes SET artwork='custom' WHERE id=?").bind(id).run();return json({saved:true});
 }

 if(request.method==='POST'&&action==='start'){
  const m=metadata(url),size=Number(url.searchParams.get('bytes'));if(!m)return json({error:'Enter title, genre and artwork'},400);
  if(!Number.isSafeInteger(size)||size<1||size>MAX_BYTES)return json({error:'MP3 must be 1 byte to 500 MB'},413);
  await setupUploads(env);const newId=crypto.randomUUID(),upload=await env.PIER_CD_AUDIO.createMultipartUpload(key(newId),{httpMetadata:{contentType:'audio/mpeg'},customMetadata:{purpose:'private-brysi-mix'}});
  try{await env.CLUB_DB.prepare('INSERT INTO brysi_mix_uploads(id,upload_id,title,genre,artwork,bytes) VALUES(?,?,?,?,?,?)').bind(newId,upload.uploadId,m.title,m.genre,m.artwork,size).run();}catch(e){await upload.abort();throw e;}
  return json({id:newId,chunkBytes:CHUNK_BYTES},201);
 }
 if(request.method==='POST'&&action==='part'){
  if(!validId(id))return json({error:'Invalid upload'},400);
  await setupUploads(env);const pending=await env.CLUB_DB.prepare('SELECT * FROM brysi_mix_uploads WHERE id=?').bind(id).first();if(!pending)return json({error:'Upload not found'},404);
  const n=Number(url.searchParams.get('part')),expected=expectedPart(pending.bytes,n);if(!expected||Number(request.headers.get('Content-Length'))!==expected||!request.body)return json({error:'Incorrect chunk size'},400);
  const bytes=await request.arrayBuffer();if(bytes.byteLength!==expected)return json({error:'Incorrect chunk size'},400);
  const upload=env.PIER_CD_AUDIO.resumeMultipartUpload(key(id),pending.upload_id),part=await upload.uploadPart(n,bytes);return json(part,200);
 }
 if(request.method==='POST'&&action!==null)return json({error:'Unknown upload action'},400);
 if(request.method==='POST'){
  const m=metadata(url),size=Number(request.headers.get('Content-Length'));if(!m)return json({error:'Enter title, genre and artwork'},400);
  if(!Number.isSafeInteger(size)||size<1||size>SINGLE_MAX_BYTES||!request.body)return json({error:'MP3 must be 1 byte to 90 MB'},413);
  if(request.headers.get('Content-Type')!=='audio/mpeg')return json({error:'MP3 audio required'},415);
  const newId=crypto.randomUUID(),k=key(newId),obj=await env.PIER_CD_AUDIO.put(k,request.body,{httpMetadata:{contentType:'audio/mpeg'},customMetadata:{purpose:'private-brysi-mix'}});
  if(!obj||obj.size!==size){if(obj)await env.PIER_CD_AUDIO.delete(k);return json({error:'Upload size mismatch'},409);}
  try{await env.CLUB_DB.prepare('INSERT INTO brysi_mixes(id,title,genre,artwork,bytes) VALUES(?,?,?,?,?)').bind(newId,m.title,m.genre,m.artwork,size).run();}catch(e){await env.PIER_CD_AUDIO.delete(k);throw e;}
  return json({id:newId,approved:false},201);
 }
 const raw=await request.text();if(raw.length>450000)return json({error:'Request too large'},413);let d;try{d=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
 if(raw.length>80000&&d?.action!=='waveform')return json({error:'Request too large'},413);
 if(raw.length>8000&&!['tracklist','waveform'].includes(d?.action))return json({error:'Request too large'},413);
 if(!validId(d?.id))return json({error:'Invalid ID'},400);
 if(d.action==='complete'||d.action==='abort'){
  await setupUploads(env);const pending=await env.CLUB_DB.prepare('SELECT * FROM brysi_mix_uploads WHERE id=?').bind(d.id).first();
  const existing=await env.CLUB_DB.prepare('SELECT id,approved FROM brysi_mixes WHERE id=?').bind(d.id).first();
  if(existing)return d.action==='complete'?json({id:d.id,approved:!!existing.approved}):json({error:'Recording already stored'},409);
  if(!pending)return json({error:'Upload not found'},404);
  const k=key(d.id);
  if(d.action==='abort'){
   const obj=await env.PIER_CD_AUDIO.head(k);if(obj)return json({error:'Recording has completed; retry finalising'},409);
   await env.PIER_CD_AUDIO.resumeMultipartUpload(k,pending.upload_id).abort();
   await env.CLUB_DB.prepare('DELETE FROM brysi_mix_uploads WHERE id=?').bind(d.id).run();return json({aborted:true});
  }
  if(!validParts(d.parts,pending.bytes))return json({error:'Invalid or incomplete chunks'},400);
  let obj=await env.PIER_CD_AUDIO.head(k);
  if(!obj)obj=await env.PIER_CD_AUDIO.resumeMultipartUpload(k,pending.upload_id).complete(d.parts);
  if(!obj||obj.size!==pending.bytes)return json({error:'Upload size mismatch; recording not published'},409);
  await env.CLUB_DB.batch([env.CLUB_DB.prepare('INSERT INTO brysi_mixes(id,title,genre,artwork,bytes) VALUES(?,?,?,?,?)').bind(d.id,pending.title,pending.genre,pending.artwork,pending.bytes),env.CLUB_DB.prepare('DELETE FROM brysi_mix_uploads WHERE id=?').bind(d.id)]);
  return json({id:d.id,approved:false},201);
 }
 const row=await env.CLUB_DB.prepare('SELECT id,bytes FROM brysi_mixes WHERE id=?').bind(d.id).first();if(!row)return json({error:'Not found'},404);
 if(d.action==='waveform'){if(!await storeWaveform(env,row.id,d.waveform))return json({error:'Invalid waveform'},400);return json({saved:true});}
 if(d.action==='details'){
  if(!['mix','track'].includes(d.kind))return json({error:'Invalid recording type'},400);
  if(d.artwork!=null&&!artworks.includes(d.artwork))return json({error:'Invalid artwork'},400);
  if(d.title!==undefined&&(typeof d.title!=='string'||!d.title.trim()||d.title.trim().length>140))return json({error:'Enter a title up to 140 characters'},400);
  if(d.genre!==undefined&&!genres.includes(d.genre))return json({error:'Invalid genre'},400);
  const statements=[env.CLUB_DB.prepare('INSERT INTO brysi_recording_types(id,kind) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind').bind(row.id,d.kind)];
  if(d.artwork!=null)statements.push(env.CLUB_DB.prepare('UPDATE brysi_mixes SET artwork=? WHERE id=?').bind(d.artwork,row.id));
  if(d.title!==undefined)statements.push(env.CLUB_DB.prepare('UPDATE brysi_mixes SET title=? WHERE id=?').bind(d.title.trim(),row.id));
  if(d.genre!==undefined)statements.push(env.CLUB_DB.prepare('UPDATE brysi_mixes SET genre=? WHERE id=?').bind(d.genre,row.id));
  await env.CLUB_DB.batch(statements);return json({saved:true});
 }
 if(d.action==='tracklist'){const tracks=validateTracks(d.tracks);if(!tracks)return json({error:'Check names and ensure start times increase in track order'},400);await setupTracklists(env);await env.CLUB_DB.prepare('INSERT INTO brysi_mix_tracklists(id,tracks) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET tracks=excluded.tracks').bind(row.id,JSON.stringify(tracks)).run();return json({saved:true,tracks});}
 if(d.action==='disable'){await env.CLUB_DB.prepare('UPDATE brysi_mixes SET approved=0 WHERE id=?').bind(row.id).run();return json({approved:false});}
 if(d.action==='delete'){
  // Only a private recording can go, and the title must match, so a stale page cannot delete the wrong one.
  const mix=await env.CLUB_DB.prepare('SELECT title,approved FROM brysi_mixes WHERE id=?').bind(row.id).first();if(!mix)return json({error:'Not found'},404);
  if(mix.approved)return json({error:'Unpublish this recording before deleting it'},409);
  if(d.confirm!==true||d.title!==mix.title)return json({error:'Refresh the page and confirm the recording to delete'},400);
  await setupTracklists(env);await deleteRecording(env,row.id);return json({deleted:true});
 }
 if(d.action==='publish'){
  if(d.confirm!==true||typeof d.evidence!=='string'||!d.evidence.trim()||d.evidence.length>2000)return json({error:'Confirm public streaming rights and record evidence'},400);
  const obj=await env.PIER_CD_AUDIO.head(key(row.id));if(!obj||obj.size!==row.bytes)return json({error:'Audio unavailable'},409);
  await env.CLUB_DB.prepare('UPDATE brysi_mixes SET approved=1,evidence=? WHERE id=?').bind(d.evidence.trim(),row.id).run();return json({approved:true});
 }
 return json({error:'Unknown action'},400);
 }catch{return json({error:'Audio management unavailable'},503);}
}
