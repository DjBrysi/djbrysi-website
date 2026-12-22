import {allowedOrigin} from '../../_shared/deployment.js';
const cookie='__Host-brysi';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
async function hash(value){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
const session=request=>request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-brysi=([a-f0-9]{64})(?:;|$)/)?.[1];
async function tables(db){
 await db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS club_codes(email TEXT PRIMARY KEY,proof TEXT,sent INTEGER,attempts INTEGER,window_start INTEGER,sends INTEGER)"),
  db.prepare("CREATE TABLE IF NOT EXISTS club_sessions(digest TEXT PRIMARY KEY,email TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,remember INTEGER NOT NULL,ended INTEGER)"),
 ]);
 await db.prepare("CREATE INDEX IF NOT EXISTS club_history ON club_sessions(email,created DESC)").run();
}

const random=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
const setCookie=(token,age)=>cookie+'='+token+'; Secure; HttpOnly; Path=/; SameSite=Lax'+(age==null?'':'; Max-Age='+age);
const reply=(status,body,value)=>Response.json(body,{status,headers:{...headers,...(value?{'Set-Cookie':value}:{})}});
export function onRequestGet({request,env}){const origin=allowedOrigin(request,env);return origin?Response.redirect(origin+'/members',303):reply(403,{error:'Invalid request'});}
export async function onRequestPost({request,env}){
 const url=new URL(request.url);
 if(!allowedOrigin(request,env)||request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
 let body;
 try{
   const reader=request.body.getReader(),buf=new Uint8Array(2048);
   let n=0;
   while(true){
     const {done,value}=await reader.read();
     if(done)break;
     if(n+value.length>buf.length){reader.cancel();return reply(413,{error:'Request too large'});}
     buf.set(value,n);n+=value.length;
   }
   body=JSON.parse(new TextDecoder().decode(buf.subarray(0,n)));
 }catch{return reply(400,{error:'Invalid request'});}
 const db=env.CLUB_DB;
 try{
   await tables(db);
   if(body?.action==='logout'){
     const token=session(request);
     if(token)await db.prepare("UPDATE club_sessions SET ended=unixepoch() WHERE digest=? AND ended IS NULL").bind(await hash(token)).run();
     return reply(200,{ok:true},setCookie('',0));
   }
   const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'';
   if(email.length>254||!(/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/).test(email))return reply(400,{error:'Check your email address.'});
   const proof=(nonce,code)=>hash(JSON.stringify([email,nonce,code]));
   if(body.action==='send'){
     if(!env.RESEND_API_KEY)return reply(503,{error:'Email sign-in unavailable. Try later.'});
     const nonce=typeof body.nonce==='string'&&/^[a-f0-9]{64}$/.test(body.nonce)?body.nonce:random();
     const pin=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');
     const signature=await proof(nonce,pin);
     // Reserve a single challenge per active member, capped at five sends per hour.
     const reserved=await db.prepare(`INSERT INTO club_codes(email,proof,sent,attempts,window_start,sends)
       SELECT email,?,unixepoch(),0,unixepoch(),1 FROM members WHERE email=? AND status='Active'
       ON CONFLICT(email) DO UPDATE SET proof=excluded.proof,sent=excluded.sent,attempts=0,
       window_start=CASE WHEN window_start<=unixepoch()-3600 THEN unixepoch() ELSE window_start END,
       sends=CASE WHEN window_start<=unixepoch()-3600 THEN 1 ELSE sends+1 END
       WHERE sent<=unixepoch()-60 AND (sends<5 OR window_start<=unixepoch()-3600) RETURNING email`).bind(signature,email).first();
     if(reserved){
       const send=async()=>{
         try{
           const response=await fetch('https://api.resend.com/emails',{method:'POST',
             headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},
             body:JSON.stringify({from:'Club Brysi <requests@djbrysi.co.uk>',to:[email],subject:'Your Club Brysi sign-in code',
               text:'Your Club Brysi sign-in code\n\n'+pin+'\n\nExpires in 10 minutes. Keep this code private. If you did not request it, ignore this email.',
          html:`<div style="background:#09070c;padding:20px 10px;font-family:Arial,Helvetica,sans-serif;color:#faf6ff;text-align:center">
          <table role="presentation" align="center" cellspacing="0" cellpadding="0" width="100%" style="max-width:500px;margin:0 auto;border:1px solid #79469a;border-radius:12px;overflow:hidden;background:#17101f">
          <tr><td align="center" bgcolor="#100b17" background="https://www.djbrysi.co.uk/brysi-graffiti-v4.png" style="background-color:#100b17;background-image:url('https://www.djbrysi.co.uk/brysi-graffiti-v4.png');background-position:center;background-size:cover;padding:22px 12px 20px;border-bottom:3px solid #ff7900">
          <img src="https://www.djbrysi.co.uk/brysi-logo.png" width="160" height="86" alt="DJ Brysi" style="display:block;width:160px;max-width:100%;height:auto;margin:0 auto 10px;border:0;color:#fff;font-size:24px;font-weight:bold">
          <strong style="display:inline-block;background:#100b17;color:#ffb16f;font-size:12px;letter-spacing:3px;padding:7px 12px;border-radius:4px">CLUB BRYSI</strong>
          </td></tr>
          <tr><td align="center" bgcolor="#17101f" style="padding:24px 14px 26px;background:#17101f">
          <h1 style="font-size:24px;line-height:1.25;color:#fff;margin:0 0 8px">Your sign-in code</h1>
          <p style="font-size:14px;line-height:1.5;color:#d9c8ec;margin:0 0 20px">Enter this code to access Club Brysi.</p>
          <div dir="ltr" style="display:inline-block;background:#29143d;color:#fff;border:1px solid #b76aff;border-top:3px solid #ff7900;border-radius:8px;padding:14px 12px;font:bold 38px/1.25 monospace;letter-spacing:3px;white-space:nowrap;user-select:all;-webkit-user-select:all">${pin}</div>
          <p style="font-size:14px;line-height:1.5;color:#faf6ff;margin:15px 0 20px">Double-click or press and hold, then choose Copy.</p>
          <p style="font-size:13px;line-height:1.6;color:#d9c8ec;margin:0"><strong style="color:#ffb16f">Expires in 10 minutes.</strong><br>Keep this code private. If you didn’t request it, ignore this email.</p>
          </td></tr>
          <tr><td align="center" bgcolor="#100b17" style="background:#100b17;border-top:1px solid #79469a;padding:16px 12px"><a href="https://www.djbrysi.co.uk/" style="color:#ffb16f;font-size:13px;font-weight:bold;text-decoration:none">www.djbrysi.co.uk</a></td></tr>
          </table></div>`})});
           if(response.ok)return;
         }catch{}
         console.error('Club Brysi sign-in email failed');
         await db.prepare("UPDATE club_codes SET proof=NULL WHERE email=? AND proof=?").bind(email,signature).run();
       };
       await send();
     }
     return reply(200,{nonce});
   }
   const invalid=()=>reply(401,{error:'Code invalid or expired. Use the latest code for an active membership.'});
   if(body.action!=='verify'||typeof body.nonce!=='string'||!/^[a-f0-9]{64}$/.test(body.nonce)||typeof body.code!=='string'||!/^\d{6}$/.test(body.code))return invalid();
   const signature=await proof(body.nonce,body.code);
   const token=random(),digest=await hash(token),remember=body.remember===true;
   const age=remember?2592000:43200;
   const [result]=await db.batch([
     db.prepare(`INSERT INTO club_sessions(digest,email,created,expires,remember)
       SELECT ?,m.email,unixepoch(),unixepoch()+?,? FROM members m JOIN club_codes c ON c.email=m.email
       WHERE m.email=? AND m.status='Active' AND c.proof=? AND c.attempts<5 AND c.sent>unixepoch()-600`).bind(digest,age,Number(remember),email,signature),
     db.prepare("UPDATE club_codes SET attempts=attempts+1,proof=CASE WHEN proof=? THEN NULL ELSE proof END WHERE email=? AND attempts<5").bind(signature,email),
     db.prepare("DELETE FROM club_sessions WHERE created<unixepoch()-7776000")
   ]);
   if(!result.meta.changes)return invalid();
   return reply(200,{ok:true},setCookie(token,remember?age:null));
 }catch{return reply(503,{error:'Sign-in unavailable. Please try later.'});}
}
