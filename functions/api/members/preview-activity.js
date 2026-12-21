// Preview start telemetry. Existing members middleware verifies active sessions.
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequestPost({request,env,data}){
 const email=data?.clubEmail;if(!email)return reply(401,{error:'Member sign-in required'});
 if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
 const raw=await request.text();if(raw.length>512)return reply(413,{error:'Event too large'});
 let b;try{b=JSON.parse(raw)}catch{return reply(400,{error:'Invalid event'})}
 if(!b||typeof b.id!=='string'||!/^\d{1,20}$/.test(b.id)||typeof b.event!=='string'||!/^[a-f0-9-]{36}$/.test(b.event))return reply(400,{error:'Invalid preview event'});
 try{
  const db=env.CLUB_DB;await db.batch([db.prepare("CREATE TABLE IF NOT EXISTS club_preview_activity(email TEXT NOT NULL,track_id TEXT NOT NULL,day TEXT NOT NULL,starts INTEGER NOT NULL DEFAULT 0,last_played INTEGER NOT NULL,last_event TEXT NOT NULL,PRIMARY KEY(email,track_id,day))"),db.prepare("CREATE INDEX IF NOT EXISTS club_preview_day ON club_preview_activity(day,track_id)")]);
  const result=await db.prepare("INSERT INTO club_preview_activity(email,track_id,day,starts,last_played,last_event) SELECT ?,?,date('now'),1,unixepoch(),? WHERE EXISTS(SELECT 1 FROM member_audio_catalogue WHERE track_id=? AND enabled=1) AND EXISTS(SELECT 1 FROM members WHERE email=? AND status='Active') ON CONFLICT(email,track_id,day) DO UPDATE SET starts=starts+1,last_played=excluded.last_played,last_event=excluded.last_event WHERE last_event<>excluded.last_event AND last_played<=excluded.last_played-10").bind(email,b.id,b.event,b.id,email).run();
  // Bounded retention; the admin report covers no more than the latest 90 days.
  await db.prepare("DELETE FROM club_preview_activity WHERE day<date('now','-89 days')").run();
  return reply(200,{recorded:result.meta.changes===1});
 }catch{return reply(503,{error:'Playback analytics unavailable'});}
}
