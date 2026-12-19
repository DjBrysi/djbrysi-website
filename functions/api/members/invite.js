const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'}});
export function onRequestGet({data}){
  if(!data.inviteEmail)return reply(403,{error:'Sign in required'});
  return Response.redirect('https://v2-2-live-experience.djbrysi-website.pages.dev/join?verified=1',303);
}
export async function onRequestPost({request,env,data}){
  const email=data.inviteEmail;
  if(!email||request.headers.get('Origin')!==new URL(request.url).origin||
      request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Sign in required'});
  const {token,name,confirmEmail}=await request.json().catch(()=>null)||{};
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return reply(400,{error:'Invalid link'});
  if(confirmEmail===undefined)return reply(200,{email});
  if(email!==confirmEmail||typeof name!=='string'||!name.trim()||name.length>100||/[\x00-\x1f]/.test(name))
    return reply(400,{error:'Check your name and signed-in email'});
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
  const db=env.DB, claim=crypto.randomUUID();
  try{
    // Each later statement requires this transaction's fresh claim ID.
    const [result,,,mode]=await db.batch([
      db.prepare(`UPDATE member_invites SET accepted=CURRENT_TIMESTAMP,recipient=?,claim=?
        WHERE digest=? AND revoked IS NULL AND accepted IS NULL AND expires>CURRENT_TIMESTAMP
        AND NOT EXISTS(SELECT 1 FROM members WHERE lower(trim(email))=?)`).bind(email,claim,digest,email),
      db.prepare(`INSERT INTO members(email,display_name,status)
        SELECT recipient,?,CASE approval WHEN 1 THEN 'Invited' ELSE 'Active' END FROM member_invites WHERE claim=?`).bind(name.trim(),claim),
      db.prepare(`INSERT INTO member_audit(email,actor,action,new_status,new_name)
        SELECT m.email,m.email,'Accepted invite #'||i.id,m.status,m.display_name
        FROM member_invites i JOIN members m ON m.email=i.recipient WHERE i.claim=?`).bind(claim),
      db.prepare('SELECT approval FROM member_invites WHERE claim=?').bind(claim)
    ]);
    if(!result.meta.changes)return reply(409,{error:'Link unavailable or membership already exists. Contact Brysi.'});
    return reply(200,{pending:!!mode.results[0].approval});
  }catch{return reply(503,{error:'Unable to join. Please try again later.'});}
}

