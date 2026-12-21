export async function onRequestGet({env}){
 const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{const {results}=await env.CLUB_DB.prepare('SELECT archive_key,track_id FROM pier_track_approvals').all();return reply(200,{approved:Object.fromEntries(results.map(r=>[r.archive_key,r.track_id]))})}
 catch{return reply(200,{approved:{}})}
}
