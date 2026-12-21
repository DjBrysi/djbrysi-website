import {allowedOrigin} from './_shared/deployment.js';
// Keep the invitation artwork on the same Access path as the public page.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if(context.request.method==='POST'){
    try{return await register(context);}
    catch{return reply(503,{error:'Registration unavailable. Please try again later.'});}
  }
  const card = url.searchParams.get('asset') === 'club-card-v2';
  if (!card && url.searchParams.get('asset') !== 'logo') return context.next();
  if (!['GET', 'HEAD'].includes(context.request.method)) return new Response(null, {status:405});
  const logo = await context.env.ASSETS.fetch(new URL(card ? '/club-brysi-card.b64' : '/brysi-logo.png',url).href);
  if (!logo.ok || (!card && !logo.headers.get('content-type')?.startsWith('image/png'))) {
    return new Response(null, {status:404});
  }
  return new Response(context.request.method === 'HEAD' ? null : card ? Uint8Array.from(atob(await logo.text()), ch => ch.charCodeAt(0)) : logo.body, {
    headers: {'Content-Type':card ? 'image/jpeg' : 'image/png','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}
  });
}

const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
async function hash(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}

async function register({request,env}){
  const origin=allowedOrigin(request,env);
  if(!origin||new URL(request.url).origin!==origin||request.headers.get('Origin')!==origin||
    request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
  if(!request.body)return reply(400,{error:'Missing details'});
  const reader=request.body.getReader(), buf=new Uint8Array(4096);
  let size=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    if(size+value.length>buf.length){reader.cancel();return reply(413,{error:'Request too large'});}
    buf.set(value,size);size+=value.length;
  }
  let input;
  try{input=JSON.parse(new TextDecoder().decode(buf.subarray(0,size)));}
  catch{return reply(400,{error:'Invalid request'});}
  const {token,action,code}=input||{};
  const email=typeof input?.email==='string'?input.email.trim().toLowerCase():'';
  const name=typeof input?.name==='string'?input.name.trim():'';
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||!['send','verify'].includes(action))
    return reply(400,{error:'Open your original invitation link.'});
  if(!name||name.length>100||/[\x00-\x1f\x7f]/.test(name)||email.length>254||
    !/^[a-z0-9_.+%-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(email))
    return reply(400,{error:'Check your display name and email address.'});
  const db=env.CLUB_DB,digest=await hash(token);
  const unavailable=()=>reply(409,{error:'Invitation unavailable or membership already exists. Contact Brysi.'});
  const valid=`digest=? AND revoked IS NULL AND accepted IS NULL AND expires>CURRENT_TIMESTAMP
    AND NOT EXISTS(SELECT 1 FROM members WHERE lower(trim(email))=?)`;
  if(!await db.prepare('SELECT id FROM member_invites WHERE '+valid).bind(digest,email).first())return unavailable();
  const proof=value=>hash(JSON.stringify([token,email,name,value]));

    await db.prepare(`CREATE TABLE IF NOT EXISTS join_codes (
      digest TEXT PRIMARY KEY, proof TEXT NOT NULL, sent INTEGER NOT NULL,
      attempts INTEGER NOT NULL, sends INTEGER NOT NULL)`).run();
  if(action==='send'){
    if(!env.RESEND_API_KEY)return reply(503,{error:'Email delivery is unavailable. Contact Brysi.'});
    const pin=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
    const signature=await proof(pin);
    const reservation=await db.prepare(`INSERT INTO join_codes VALUES(?,?,unixepoch(),0,1)
      ON CONFLICT(digest) DO UPDATE SET proof=excluded.proof,sent=excluded.sent,attempts=0,sends=sends+1
      WHERE sent<=unixepoch()-60 AND sends<5 RETURNING sends`).bind(digest,signature).first();
    if(!reservation)return reply(429,{error:'Wait one minute between codes. Each invitation allows five sends.'});
    let response;
    try{
      response=await fetch('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({from:'Club Brysi <requests@djbrysi.co.uk>',to:[email],
          subject:'Your Club Brysi verification code',
          text:'Your Club Brysi verification code\n\n'+pin+'\n\nExpires in 10 minutes. Keep this code private. If you did not request it, ignore this email.',
          html:`<div style="background:#110c19;padding:24px 12px;font-family:Arial,sans-serif;text-align:center;color:#fff">
          <div style="margin:auto;max-width:420px;background:#21152f;padding:28px 12px;border-radius:18px">
          <strong style="color:#ffb36e;letter-spacing:3px">CLUB BRYSI</strong>
          <h1 style="font-size:21px;color:#fff">Your verification code</h1>
          <div dir="ltr" style="display:inline-block;background:#f7edff;color:#251233;border-radius:12px;padding:14px 18px;font:bold 40px/1.25 monospace;letter-spacing:4px;white-space:nowrap;user-select:all;-webkit-user-select:all">${pin}</div>
          <p style="color:#fff">Double-click or press and hold, then choose Copy.</p>
          <p style="color:#e0cce9;font-size:14px">Expires in 10 minutes. Keep this code private.<br>If you didn’t request it, ignore this email.</p>
          </div></div>`})
      });
    }catch{}
    if(!response?.ok){
      await db.prepare("UPDATE join_codes SET proof='' WHERE digest=? AND proof=?").bind(digest,signature).run();
      return reply(502,{error:'Could not send a code. Please try again later or contact Brysi.'});
    }
    return reply(200,{sent:true});
  }
  const invalid=()=>reply(400,{error:'Incorrect or expired code. Check your latest email or request another code.'});
  if(typeof code!=='string'||!/^\d{6}$/.test(code))return invalid();
  const signature=await proof(code), claim=crypto.randomUUID();
  const [result,,,mode]=await db.batch([
    db.prepare(`UPDATE member_invites SET accepted=CURRENT_TIMESTAMP,recipient=?,claim=?
      WHERE ${valid} AND EXISTS(SELECT 1 FROM join_codes WHERE digest=? AND proof=?
        AND sent>unixepoch()-600 AND attempts<5)`).bind(email,claim,digest,email,digest,signature),
      db.prepare(`INSERT INTO members(email,display_name,status)
        SELECT recipient,?,CASE approval WHEN 1 THEN 'Invited' ELSE 'Active' END FROM member_invites WHERE claim=?`).bind(name.trim(),claim),
      db.prepare(`INSERT INTO member_audit(email,actor,action,new_status,new_name)
        SELECT m.email,m.email,'Accepted invite #'||i.id,m.status,m.display_name
        FROM member_invites i JOIN members m ON m.email=i.recipient WHERE i.claim=?`).bind(claim),
      db.prepare('SELECT approval FROM member_invites WHERE claim=?').bind(claim),
    db.prepare(`UPDATE join_codes SET attempts=attempts+1 WHERE digest=? AND attempts<5 AND sent>unixepoch()-600`).bind(digest),
    db.prepare('DELETE FROM join_codes WHERE digest=? AND EXISTS(SELECT 1 FROM member_invites WHERE claim=?)').bind(digest,claim)
  ]);
  if(!result.meta.changes)return invalid();
  return reply(200,{pending:!!mode.results[0].approval});
}

