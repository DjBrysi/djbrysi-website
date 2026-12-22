import {authorized} from '../../_shared/admin-auth.js';
import {setup,json,MAX_BYTES,validId,key,metadata,play} from '../../_shared/brysi-player.js';
export async function onRequest({request,env}){
 if(!await authorized(request,env))return json({error:'Administrator authentication required'},403);
 if(!['GET','HEAD','POST','PUT'].includes(request.method))return json({error:'Method not allowed'},405);
 if(!env.CLUB_DB||!env.PIER_CD_AUDIO)return json({error:'Private audio storage unavailable'},503);
 const url=new URL(request.url),id=url.searchParams.get('id');
 if(['POST','PUT'].includes(request.method)&&request.headers.get('Origin')!==url.origin)return json({error:'Invalid origin'},403);
 try{await setup(env);
 if(['GET','HEAD'].includes(request.method)){
  if(id!==null){if(!validId(id))return json({error:'Not found'},404);const row=await env.CLUB_DB.prepare('SELECT id,bytes FROM brysi_mixes WHERE id=?').bind(id).first();return row?play(request,env,row):json({error:'Not found'},404);}
  if(request.method==='HEAD')return json({error:'Not found'},404);const {results}=await env.CLUB_DB.prepare('SELECT id,title,genre,artwork,bytes,approved FROM brysi_mixes ORDER BY created_at DESC,id').all();return json({rows:results});
 }
 if(request.method==='POST'){
  const m=metadata(url),size=Number(request.headers.get('Content-Length'));if(!m)return json({error:'Enter title, genre and artwork'},400);
  if(!Number.isSafeInteger(size)||size<1||size>MAX_BYTES||!request.body)return json({error:'MP3 must be 1 byte to 90 MB'},413);
  if(request.headers.get('Content-Type')!=='audio/mpeg')return json({error:'MP3 audio required'},415);
  const newId=crypto.randomUUID(),k=key(newId),obj=await env.PIER_CD_AUDIO.put(k,request.body,{httpMetadata:{contentType:'audio/mpeg'},customMetadata:{purpose:'private-brysi-mix'}});
  if(!obj||obj.size!==size){if(obj)await env.PIER_CD_AUDIO.delete(k);return json({error:'Upload size mismatch'},409);}
  try{await env.CLUB_DB.prepare('INSERT INTO brysi_mixes(id,title,genre,artwork,bytes) VALUES(?,?,?,?,?)').bind(newId,m.title,m.genre,m.artwork,size).run();}catch(e){await env.PIER_CD_AUDIO.delete(k);throw e;}
  return json({id:newId,approved:false},201);
 }
 const raw=await request.text();if(raw.length>8000)return json({error:'Request too large'},413);let d;try{d=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
 if(!validId(d?.id))return json({error:'Invalid ID'},400);
 const row=await env.CLUB_DB.prepare('SELECT id,bytes FROM brysi_mixes WHERE id=?').bind(d.id).first();if(!row)return json({error:'Not found'},404);
 if(d.action==='disable'){await env.CLUB_DB.prepare('UPDATE brysi_mixes SET approved=0 WHERE id=?').bind(row.id).run();return json({approved:false});}
 if(d.action==='publish'){
  if(d.confirm!==true||typeof d.evidence!=='string'||!d.evidence.trim()||d.evidence.length>2000)return json({error:'Confirm public streaming rights and record evidence'},400);
  const obj=await env.PIER_CD_AUDIO.head(key(row.id));if(!obj||obj.size!==row.bytes)return json({error:'Audio unavailable'},409);
  await env.CLUB_DB.prepare('UPDATE brysi_mixes SET approved=1,evidence=? WHERE id=?').bind(d.evidence.trim(),row.id).run();return json({approved:true});
 }
 return json({error:'Unknown action'},400);
 }catch{return json({error:'Audio management unavailable'},503);}
}
