// The existing /api/members/_middleware.js validates active membership and development host.
export async function onRequestGet({env,data}){
 const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
 if(!data?.clubEmail)return reply(401,{error:'Member sign-in required'});
 try{
  await env.CLUB_DB.prepare("CREATE TABLE IF NOT EXISTS club_content(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,link TEXT NOT NULL,available_on TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const {results}=await env.CLUB_DB.prepare("SELECT id,kind,title,description,link,available_on,updated_at FROM club_content WHERE published=1 AND (available_on='' OR available_on<=date('now')) ORDER BY updated_at DESC,id LIMIT 100").all();
  return reply(200,{items:results});
 }catch{return reply(503,{error:'Club content unavailable'});}
}
