import {authorized} from '../../_shared/admin-auth.js';

async function tables(db){
 await db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS club_codes(email TEXT PRIMARY KEY,proof TEXT,sent INTEGER,attempts INTEGER,window_start INTEGER,sends INTEGER)"),
  db.prepare("CREATE TABLE IF NOT EXISTS club_sessions(digest TEXT PRIMARY KEY,email TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,remember INTEGER NOT NULL,ended INTEGER)"),
 ]);
 await db.prepare("CREATE INDEX IF NOT EXISTS club_history ON club_sessions(email,created DESC)").run();
}
export const onRequestGet = handle;
export const onRequestPost = handle;
async function handle({request,env}){
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
try{if(!await authorized(request,env))return reply(403,{error:'Authentication required'});}catch{return reply(403,{error:'Authentication required'});}
try{
await env.CLUB_DB.prepare("CREATE TABLE IF NOT EXISTS members (email TEXT PRIMARY KEY, display_name TEXT, status TEXT NOT NULL DEFAULT 'Invited' CHECK(status IN ('Invited','Active','Suspended')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
await env.CLUB_DB.prepare("INSERT OR IGNORE INTO members(email,display_name,status) VALUES(?,?,'Active')").bind('brysi84@gmail.com','Brysi').run();
await env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS member_audit (
 id INTEGER PRIMARY KEY, email TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
 old_status TEXT, new_status TEXT, old_name TEXT, new_name TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run();
if(new URL(request.url).searchParams.has('invites')) return await invites(request,env.CLUB_DB,reply);
await tables(env.CLUB_DB);
if(request.method==='POST') return await change(request,env.CLUB_DB,reply);
const email=new URL(request.url).searchParams.get('email');
if(email){const {results:requests}=await env.CLUB_DB.prepare("SELECT id,mix_name,status,track_count,created_at,scheduled_at FROM mix_requests WHERE lower(trim(email))=? ORDER BY created_at DESC LIMIT 100").bind(email.trim().toLowerCase()).all();const {results:audit}=await env.CLUB_DB.prepare("SELECT * FROM member_audit WHERE email=? ORDER BY id DESC LIMIT 100").bind(email.trim().toLowerCase()).all();
const {results:logins}=await env.CLUB_DB.prepare(`SELECT datetime(created,'unixepoch') AS signed_in,remember,
 CASE WHEN ended IS NOT NULL THEN 'Signed out' WHEN expires<=unixepoch() THEN 'Expired' ELSE 'Active' END AS state
 FROM club_sessions WHERE email=? ORDER BY created DESC LIMIT 100`).bind(email.trim().toLowerCase()).all();
return reply(200,{requests,audit,logins});}
const {results}=await env.CLUB_DB.prepare("WITH history AS (SELECT lower(trim(email)) AS email, count(*) AS request_count, min(created_at) AS first_request, max(created_at) AS last_request FROM mix_requests WHERE email IS NOT NULL AND trim(email)<>'' GROUP BY lower(trim(email))), addresses AS (SELECT email FROM members UNION SELECT email FROM history) SELECT a.email,(SELECT datetime(max(created),'unixepoch') FROM club_sessions WHERE email=a.email) AS last_login,m.display_name,coalesce(m.status,'Unregistered') AS status,m.created_at AS joined_at,coalesce(h.request_count,0) AS request_count,h.first_request,h.last_request FROM addresses a LEFT JOIN members m ON m.email=a.email LEFT JOIN history h ON h.email=a.email ORDER BY a.email").all();
return reply(200,{members:results});
}catch{return reply(503,{error:'Member directory unavailable'});}
}

async function change(request,db,reply){
  const fail=(status,error)=>reply(status,{error});
  if(request.headers.get('Origin')!==new URL(request.url).origin)
    return fail(403,'Invalid origin');
  if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')
    return fail(415,'JSON required');
  let data;
  try {
    const reader=request.body.getReader();
    let size=0, raw='';
    const decoder=new TextDecoder('utf-8',{fatal:true});
    while(true){
      const {done,value}=await reader.read();
      if(done) break;
      if((size+=value.length)>4096){reader.cancel();return fail(413,'Request too large');}
      raw+=decoder.decode(value,{stream:true});
    }
    data=JSON.parse(raw+decoder.decode());
  } catch {return fail(400,'Invalid request');}
  const {action,email:input,display_name:name=''}=data||{};
  const email=typeof input==='string'?input.trim().toLowerCase():'';
  if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\x00-\x1f\x7f]/.test(email))
    return fail(400,'Enter a valid email address');
  const actor='brysi84@gmail.com';
  const invalidate=[
    db.prepare("UPDATE club_sessions SET ended=unixepoch() WHERE email=? AND ended IS NULL AND expires>unixepoch()").bind(email),
    db.prepare("DELETE FROM club_codes WHERE email=?").bind(email)
  ];
  if(action==='logout'){
    await db.batch([...invalidate,db.prepare("INSERT INTO member_audit(email,actor,action,old_status,new_status) SELECT email,?,'Sign out all devices',status,status FROM members WHERE email=?").bind(actor,email)]);
    return reply(200,{email,status:'Signed out on all devices'});
  }
  if(email===actor) return fail(403,'Administrator protected');
  if(typeof name!=='string'||name.length>100||/[\x00-\x1f\x7f]/.test(name))
    return fail(400,'Invalid display name');
  const transitions={activate:['Invited','Active'],suspend:['Active','Suspended'],reinstate:['Suspended','Active']};
  if(typeof action!=='string'||!['add','edit',...Object.keys(transitions)].includes(action))
    return fail(400,'Unknown action');
  const before=await db.prepare('SELECT status,display_name FROM members WHERE email=?').bind(email).first();
  const adding=action==='add';
  if(adding&&before) return fail(409,'Already a member');
  if(!adding&&!before) return fail(404,'Member missing');
  const conflict=()=>fail(409,'Member changed. Refresh and try again.');
  const transition=transitions[action];
  if(transition&&before.status!==transition[0]) return conflict();
  if(action==='edit'&&data.previous_name!==before.display_name) return conflict();
  const status=adding?'Invited':transition?.[1]||before.status;
  const display=transition?before.display_name:name.trim();
  if(action==='edit'&&display===before.display_name) return fail(400,'Name unchanged');

  // Both statements run in one transaction with the same precondition.
  const guard=adding?'NOT EXISTS (SELECT 1 FROM members WHERE email=?)':
    'EXISTS (SELECT 1 FROM members WHERE email=? AND status=? AND display_name IS ?)';
  const args=adding?[email]:[email,before.status,before.display_name];
  const audit=db.prepare(`INSERT INTO member_audit(email,actor,action,old_status,new_status,old_name,new_name)
    SELECT ?,?,?,?,?,?,? WHERE ${guard}`).bind(email,actor,action,before?.status??null,status,before?.display_name??null,display,...args);
  const write=adding?db.prepare('INSERT INTO members(email,display_name,status) SELECT ?,?,? WHERE '+guard).bind(email,display,status,...args):
    db.prepare('UPDATE members SET display_name=?,status=? WHERE email=? AND status=? AND display_name IS ?').bind(display,status,...args);
  const [,result]=await db.batch([audit,write,...(action==='suspend'?invalidate:[])]);
  return result.meta.changes===1?reply(200,{email,status}):conflict();
}

async function invites(request,db,reply){
  await db.prepare(`CREATE TABLE IF NOT EXISTS member_invites(
    id INTEGER PRIMARY KEY, digest TEXT UNIQUE NOT NULL, approval INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP, expires TEXT NOT NULL,
    revoked TEXT, accepted TEXT, recipient TEXT, claim TEXT UNIQUE)`).run();
  if(request.method==='GET'){
    const {results}=await db.prepare(`SELECT id,approval,created_at,expires,recipient,accepted,
      CASE WHEN accepted IS NOT NULL THEN 'Accepted' WHEN revoked IS NOT NULL THEN 'Revoked'
      WHEN expires<=CURRENT_TIMESTAMP THEN 'Expired' ELSE 'Open' END AS state
      FROM member_invites ORDER BY id DESC`).all();
    return reply(200,{invites:results});
  }
  if(request.headers.get('Origin')!==new URL(request.url).origin||
    request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
  const input=await request.json().catch(()=>null);
  if(input?.action==='revoke'&&Number.isSafeInteger(input.id)){
    const result=await db.prepare(`UPDATE member_invites SET revoked=CURRENT_TIMESTAMP
      WHERE id=? AND accepted IS NULL AND revoked IS NULL AND expires>CURRENT_TIMESTAMP`).bind(input.id).run();
    return result.meta.changes?reply(200,{ok:true}):reply(409,{error:'Invitation no longer open'});
  }
  if(input?.action!=='generate'||typeof input.approval!=='boolean')return reply(400,{error:'Choose approval mode'});
  const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
  const row=await db.prepare("INSERT INTO member_invites(digest,approval,expires) VALUES(?,?,datetime('now','+48 hours')) RETURNING id").bind(digest,Number(input.approval)).first();
  return reply(201,{id:row.id,link:new URL('/join?v=2#'+token,request.url).href});
}


