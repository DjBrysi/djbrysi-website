import {json,validId,stream,audioRow,withParts,setup} from '../../_shared/pier-cds.js';
export async function onRequest({request,env,data}){
 if(!data?.clubEmail)return json({error:'Member sign-in required'},401);
 if(env.BRYSI_PIER_STREAMING_ENABLED!=='1'||!env.PIER_CD_AUDIO)return json({rows:[]},404);
 if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
 const url=new URL(request.url);if(url.searchParams.has('cover'))return json({error:'Not found'},404);const id=url.searchParams.get('id');
 try{
 await setup(env);
 if(id===null){if(request.method==='HEAD')return json({error:'Not found'},404);const {results}=await env.CLUB_DB.prepare("SELECT id,dj,volume,disc,timestamps FROM pier_cd_audio WHERE approved=1 AND evidence<>'' ORDER BY dj,volume,disc").all();return json({rows:await withParts(env,results)});}
 if(!validId(id))return json({error:'Not found'},404);
 const row=await env.CLUB_DB.prepare("SELECT id,bytes FROM pier_cd_audio WHERE id=? AND approved=1 AND evidence<>''").bind(id).first();
 const audio=row&&await audioRow(env,row,new URL(request.url).searchParams.get('part'));
 return audio?stream(request,env,audio):json({error:'Not found'},404);
 }catch{return json({error:'CD playback unavailable'},503);}
}
