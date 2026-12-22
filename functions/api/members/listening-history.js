// Only the authenticated member's own preview start history.
export async function onRequestGet({env,data}){
 const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
 const email=data?.clubEmail;if(!email)return reply(403,{error:'Member authentication required'});
 try{
  await env.CLUB_DB.prepare("CREATE TABLE IF NOT EXISTS club_preview_activity(email TEXT NOT NULL,track_id TEXT NOT NULL,day TEXT NOT NULL,starts INTEGER NOT NULL DEFAULT 0,last_played INTEGER NOT NULL,last_event TEXT NOT NULL,PRIMARY KEY(email,track_id,day))").run();
  const {results}=await env.CLUB_DB.prepare("SELECT track_id AS id, SUM(starts) AS starts, MAX(last_played) AS last_played FROM club_preview_activity WHERE email=? AND day>=date('now','-89 days') GROUP BY track_id ORDER BY last_played DESC,track_id").bind(email).all();
  return reply(200,{tracks:results});
 }catch{return reply(503,{error:'Listening history unavailable'});}
}

