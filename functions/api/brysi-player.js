import {deployment} from '../_shared/deployment.js';
import {setup,json,validId,play,setupRecordingTypes,setupBackCovers,getArtwork,getWaveform} from '../_shared/brysi-player.js';
import {setupTracklists,withTracks} from '../_shared/brysi-tracklists.js';
// Tables only need creating once per running copy of the site, not before every cover and audio request.
const prepared=new WeakSet();
async function prepare(env){if(prepared.has(env.CLUB_DB))return;await setup(env);await setupRecordingTypes(env);await setupBackCovers(env);prepared.add(env.CLUB_DB);}
// Reads are safe to repeat, so a brief storage error gets one more try.
export async function onRequest(context){
 const first=await respond(context);if(first.status!==503||!context.env.CLUB_DB||!context.env.PIER_CD_AUDIO)return first;
 await new Promise(r=>setTimeout(r,150));return respond(context);
}
async function respond({request,env}){
 if(deployment(request,env)!=='production')return json({rows:[]},404);
 if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
 if(!env.CLUB_DB||!env.PIER_CD_AUDIO)return json({rows:[]},503);
 const id=new URL(request.url).searchParams.get('id');
 try{await prepare(env);
 if(id===null){if(request.method==='HEAD')return json({error:'Not found'},404);await setupTracklists(env);const {results}=await env.CLUB_DB.prepare("SELECT m.id,m.title,m.genre,m.artwork,CASE WHEN b.id IS NULL THEN 0 ELSE 1 END AS has_back,COALESCE(k.kind,'mix') AS kind,t.tracks AS track_json FROM brysi_mixes m LEFT JOIN brysi_back_covers b ON b.id=m.id LEFT JOIN brysi_recording_types k ON k.id=m.id LEFT JOIN brysi_mix_tracklists t ON t.id=m.id WHERE m.approved=1 AND m.evidence<>'' ORDER BY m.created_at DESC,m.id").all();return json({rows:results.map(withTracks)});}
 if(!validId(id))return json({error:'Not found'},404);
 const row=await env.CLUB_DB.prepare("SELECT id,bytes,artwork FROM brysi_mixes WHERE id=? AND approved=1 AND evidence<>''").bind(id).first();
 if(!row)return json({error:'Not found'},404);
 if(new URL(request.url).searchParams.get('waveform')==='1')return getWaveform(request,env,id);
 const query=new URL(request.url).searchParams,side=query.get('artwork'),options={small:query.get('size')==='small',cache:true};
 if(side==='back'){const back=await env.CLUB_DB.prepare('SELECT id FROM brysi_back_covers WHERE id=?').bind(id).first();return back?await getArtwork(request,env,id,'back',options):json({error:'Not found'},404);}
 return side==='1'?(row.artwork==='custom'?await getArtwork(request,env,id,'front',options):json({error:'Not found'},404)):await play(request,env,row);
 }catch{return json({error:'Player unavailable'},503);}
}
