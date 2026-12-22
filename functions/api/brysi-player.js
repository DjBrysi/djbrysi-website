import {deployment} from '../_shared/deployment.js';
import {setup,json,validId,play} from '../_shared/brysi-player.js';
export async function onRequest({request,env}){
 if(deployment(request,env)!=='production')return json({rows:[]},404);
 if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
 if(!env.CLUB_DB||!env.PIER_CD_AUDIO)return json({rows:[]},503);
 const id=new URL(request.url).searchParams.get('id');
 try{await setup(env);
 if(id===null){if(request.method==='HEAD')return json({error:'Not found'},404);const {results}=await env.CLUB_DB.prepare("SELECT id,title,genre,artwork FROM brysi_mixes WHERE approved=1 AND evidence<>'' ORDER BY created_at DESC,id").all();return json({rows:results});}
 if(!validId(id))return json({error:'Not found'},404);
 const row=await env.CLUB_DB.prepare("SELECT id,bytes FROM brysi_mixes WHERE id=? AND approved=1 AND evidence<>''").bind(id).first();
 return row?play(request,env,row):json({error:'Not found'},404);
 }catch{return json({error:'Player unavailable'},503);}
}
