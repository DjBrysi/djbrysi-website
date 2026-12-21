import {allowedOrigin} from '../../_shared/deployment.js';
const cookie='__Host-brysi';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
async function hash(value){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
const session=request=>request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-brysi=([a-f0-9]{64})(?:;|$)/)?.[1];

export async function onRequest(context){
 const {request,env}=context,url=new URL(request.url);
 const deny=(status=401)=>Response.json({error:'Member sign-in required'},{status,headers});
 if(!allowedOrigin(request,env))return deny(403);
 if(url.pathname==='/api/members/login')return context.next();
 const token=session(request);
 if(!token)return deny();
 try{
   const member=await env.CLUB_DB.prepare(`SELECT m.email FROM club_sessions s JOIN members m ON m.email=s.email
     WHERE s.digest=? AND s.ended IS NULL AND s.expires>unixepoch() AND m.status='Active'`).bind(await hash(token)).first();
   if(!member)return deny();
   context.data.clubEmail=member.email;
 }catch{return deny(503);}
 return context.next();
}
