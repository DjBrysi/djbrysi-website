// Active membership is enforced by the existing /api/members/_middleware.js.
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
export async function onRequest({request,env,data}){
 const email=data?.clubEmail;if(!email)return reply(401,{error:'Member sign-in required'});
 const db=env.CLUB_DB;
 try{
  await db.batch([db.prepare("CREATE TABLE IF NOT EXISTS club_polls(id TEXT PRIMARY KEY,question TEXT NOT NULL,options_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('draft','open','closed')),revision INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),db.prepare("CREATE TABLE IF NOT EXISTS club_poll_votes(poll_id TEXT NOT NULL,email TEXT NOT NULL,choice INTEGER NOT NULL,voted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(poll_id,email))")]);
  if(request.method==='GET'){
   const [p,v]=await db.batch([db.prepare("SELECT p.id,p.question,p.options_json,p.status,p.updated_at,v.choice AS my_vote FROM club_polls p LEFT JOIN club_poll_votes v ON v.poll_id=p.id AND v.email=? WHERE p.status IN ('open','closed') ORDER BY CASE WHEN p.status='open' THEN 0 ELSE 1 END,p.updated_at DESC,p.id LIMIT 100").bind(email),db.prepare("SELECT v.poll_id,v.choice,COUNT(*) AS n FROM club_poll_votes v JOIN club_polls p ON p.id=v.poll_id WHERE p.status='closed' AND p.id IN (SELECT id FROM club_polls WHERE status IN ('open','closed') ORDER BY CASE WHEN status='open' THEN 0 ELSE 1 END,updated_at DESC,id LIMIT 100) GROUP BY v.poll_id,v.choice")]);
   return reply(200,{polls:p.results.map(x=>{const options=JSON.parse(x.options_json),counts=x.status==='closed'?options.map((_,i)=>v.results.find(r=>r.poll_id===x.id&&r.choice===i)?.n||0):null;return {id:x.id,question:x.question,options,status:x.status,my_vote:x.my_vote,counts,total:counts?counts.reduce((a,b)=>a+b,0):null}})});
  }
  if(request.method!=='POST'||request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
  const raw=await request.text();if(raw.length>1000)return reply(413,{error:'Vote too large'});
  let b;try{b=JSON.parse(raw)}catch{return reply(400,{error:'Invalid vote'})}
  if(!b||typeof b.poll_id!=='string'||!/^[a-f0-9-]{36}$/.test(b.poll_id)||!Number.isSafeInteger(b.choice)||b.choice<0)return reply(400,{error:'Select one option.'});
  const p=await db.prepare("SELECT status,options_json,revision FROM club_polls WHERE id=?").bind(b.poll_id).first();
  if(!p||p.status!=='open')return reply(409,{error:'This poll is no longer open.'});
  if(b.choice>=JSON.parse(p.options_json).length)return reply(400,{error:'Invalid option'});
  // Single immutable ballot per authenticated membership email. The status and revision
  // are checked in the insert so a concurrent close cannot accept a late vote.
  const result=await db.prepare("INSERT OR IGNORE INTO club_poll_votes(poll_id,email,choice) SELECT id,?,? FROM club_polls WHERE id=? AND status='open' AND revision=? AND EXISTS(SELECT 1 FROM members WHERE email=? AND status='Active')").bind(email,b.choice,b.poll_id,p.revision,email).run();
  return result.meta.changes?reply(200,{saved:true}):reply(409,{error:'Already voted, membership no longer active, or poll closed.'});
 }catch{return reply(503,{error:'Poll service unavailable'});}
}
