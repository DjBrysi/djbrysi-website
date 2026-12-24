import {deployment} from '../_shared/deployment.js';
import {setup,json,validId,setupBackCovers,artworkKey,imageType,SMALL_MAX_BYTES,storeSmallArtwork} from '../_shared/brysi-player.js';
import {setupTracklists,withTracks,validateTracks} from '../_shared/brysi-tracklists.js';
// A limited key for an assistant working for the owner. It can replace covers and tracklists on recordings that already
// exist, and nothing else. The owner's sign-in and the upload centre are separate and never look at this key.
// The endpoint is off unless BRYSI_COVERS_KEY is saved as a secret in Cloudflare; deleting it and redeploying turns it off.
const MIN_KEY=32,MAX_COVER=5000000,MAX_TRACKS_BYTES=200000;
const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
async function allowed(request,env){
 const key=env.BRYSI_COVERS_KEY,given=/^Bearer ([\x21-\x7e]{32,256})$/.exec(request.headers.get('Authorization')||'')?.[1];
 if(typeof key!=='string'||key.length<MIN_KEY||!given)return false;
 const [a,b]=await Promise.all([digest(key),digest(given)]);let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];return difference===0;
}
const previousPrefix=(id,side)=>'brysi-artwork-previous/'+id+'/'+side+'/';
// Replaced covers are kept, never deleted. If the copy cannot be stored, the current cover is left alone.
async function keepPrevious(env,id,side){
 const current=await env.PIER_CD_AUDIO.get(artworkKey(id,side));if(!current)return false;
 await env.PIER_CD_AUDIO.put(previousPrefix(id,side)+String(Date.now()).padStart(15,'0')+'-'+crypto.randomUUID(),await current.arrayBuffer(),{httpMetadata:{contentType:current.httpMetadata?.contentType}});return true;
}
async function latestPrevious(env,id,side){
 let cursor,last=null;do{const page=await env.PIER_CD_AUDIO.list({prefix:previousPrefix(id,side),cursor});for(const o of page.objects)if(!last||o.key>last)last=o.key;cursor=page.truncated?page.cursor:null;}while(cursor);
 return last?env.PIER_CD_AUDIO.get(last):null;
}
async function saveCover(env,id,side,bytes,type){
 const kept=await keepPrevious(env,id,side);await env.PIER_CD_AUDIO.put(artworkKey(id,side),bytes,{httpMetadata:{contentType:type}});
 if(side==='back')await env.CLUB_DB.prepare('INSERT OR IGNORE INTO brysi_back_covers(id) VALUES(?)').bind(id).run();
 else await env.CLUB_DB.prepare("UPDATE brysi_mixes SET artwork='custom' WHERE id=?").bind(id).run();
 return json({saved:true,keptPrevious:kept});
}
export async function onRequest({request,env}){
 if(deployment(request,env)!=='production')return json({error:'Not found'},404);
 if(!await allowed(request,env))return json({error:'Not found'},404);
 if(!['GET','POST'].includes(request.method))return json({error:'Method not allowed'},405);
 if(!env.CLUB_DB||!env.PIER_CD_AUDIO)return json({error:'Storage unavailable'},503);
 const query=new URL(request.url).searchParams,action=query.get('action'),id=query.get('id');
 try{
  await setup(env);await setupBackCovers(env);await setupTracklists(env);
  if(request.method==='GET'){
   const {results}=await env.CLUB_DB.prepare('SELECT m.id,m.title,m.artwork,m.approved,CASE WHEN b.id IS NULL THEN 0 ELSE 1 END AS has_back,t.tracks AS track_json FROM brysi_mixes m LEFT JOIN brysi_back_covers b ON b.id=m.id LEFT JOIN brysi_mix_tracklists t ON t.id=m.id ORDER BY m.created_at DESC,m.id').all();
   return json({rows:results.map(withTracks)});
  }
  if(!['artwork','restore','tracklist'].includes(action))return json({error:'Not allowed with this key'},403);
  if(!validId(id)||!await env.CLUB_DB.prepare('SELECT id FROM brysi_mixes WHERE id=?').bind(id).first())return json({error:'Recording not found'},404);
  if(action==='tracklist'){
   const text=await request.text();if(text.length>MAX_TRACKS_BYTES)return json({error:'Tracklist is too large'},413);
   let d;try{d=JSON.parse(text);}catch{return json({error:'Invalid tracklist'},400);}
   const tracks=validateTracks(d?.tracks);if(!tracks?.length)return json({error:'Check names and ensure start times increase in track order'},400);
   await env.CLUB_DB.prepare('CREATE TABLE IF NOT EXISTS brysi_tracklist_history (id TEXT NOT NULL,tracks TEXT NOT NULL,replaced_at INTEGER NOT NULL DEFAULT (unixepoch()))').run();
   // Both together or neither, so a tracklist is never replaced without its copy.
   await env.CLUB_DB.batch([env.CLUB_DB.prepare('INSERT INTO brysi_tracklist_history(id,tracks) SELECT id,tracks FROM brysi_mix_tracklists WHERE id=?').bind(id),env.CLUB_DB.prepare('INSERT INTO brysi_mix_tracklists(id,tracks) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET tracks=excluded.tracks').bind(id,JSON.stringify(tracks))]);
   return json({saved:true,tracks});
  }
  const side=query.get('side');if(!['front','back'].includes(side))return json({error:'Invalid cover side'},400);
  if(action==='restore'){const old=await latestPrevious(env,id,side);if(!old)return json({error:'No earlier cover is kept'},404);return await saveCover(env,id,side,await old.arrayBuffer(),old.httpMetadata?.contentType);}
  const small=query.get('size')==='small',limit=small?SMALL_MAX_BYTES:MAX_COVER,size=Number(request.headers.get('Content-Length'));
  if(!Number.isSafeInteger(size)||size<12||size>limit)return json({error:'Cover must be JPG, PNG or WebP up to 5 MB'},413);
  const bytes=await request.arrayBuffer(),type=imageType(bytes);if(bytes.byteLength!==size||!type)return json({error:'Invalid image file'},415);
  if(small)return await storeSmallArtwork(env,id,side,bytes,type)?json({saved:true}):json({error:'Upload the original artwork first'},409);
  return await saveCover(env,id,side,bytes,type);
 }catch{return json({error:'Could not save'},503);}
}
