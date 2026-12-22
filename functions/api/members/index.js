import {notificationMode} from '../../_shared/mix-mail.js';
import {ownerAccount} from '../../_shared/admin-auth.js';
export async function onRequestGet({request,env,data:auth}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
 const email=auth?.clubEmail;
 if(!email)return reply(403,{error:'Member authentication required'});
 try{
 if(new URL(request.url).searchParams.has('catalogue')){
   const res=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));
   if(!res.ok)throw Error();
   return new Response(res.body,{headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
 }
 const {results}=await env.CLUB_DB.prepare("SELECT id,mix_name,status,track_count,scheduled_at,mix_type,CASE WHEN status='Completed' THEN mix_url ELSE NULL END AS mix_url FROM mix_requests WHERE lower(email)=? ORDER BY created_at DESC LIMIT 100").bind(email).all();
 const profile=await env.CLUB_DB.prepare("SELECT display_name,status,created_at FROM members WHERE email=? AND status='Active'").bind(email).first();
 if(!profile)return reply(403,{error:'Active membership required'});
 // This is only a navigation hint for the verified member, not admin authorization.
 // Match the owner identity already enforced by Cloudflare Access JWT checks on admin APIs.
 const admin_dashboard_available=ownerAccount(email);
 return reply(200,{email,profile,requests:results,admin_dashboard_available,mix_request_mode:notificationMode(request,env)});
 }catch{return reply(503,{error:'Member service unavailable'});}
}

export async function onRequestPost({request,env,data}){
 const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
 const email=data?.clubEmail;
 if(!email||request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'Sign in again.'});
 if(request.headers.get('Content-Type')!=='application/json'||!request.body)return reply(400,{error:'Invalid request.'});
 let name;
 try{
   const reader=request.body.getReader(),bytes=new Uint8Array(2048);
   let offset=0;
   while(true){
     const {value,done}=await reader.read();
     if(done)break;
     if(offset+value.length>bytes.length){reader.cancel();return reply(413,{error:'Name too long.'});}
     bytes.set(value,offset);offset+=value.length;
   }
   name=JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset))).display_name.trim();
   if(!name||name.length>100||/[\x00-\x1f]/.test(name))throw Error();
 }catch{return reply(400,{error:'Enter a display name of up to 100 characters.'});}
 try{
   const db=env.CLUB_DB;
   const [,updated]=await db.batch([
     db.prepare(`INSERT INTO member_audit(email,actor,action,old_status,new_status,old_name,new_name)
       SELECT email,email,'edit',status,status,display_name,? FROM members
       WHERE email=? AND status='Active' AND display_name IS NOT ?`).bind(name,email,name),
     db.prepare("UPDATE members SET display_name=? WHERE email=? AND status='Active'").bind(name,email)
   ]);
   if(!updated.meta.changes)return reply(403,{error:'Sign in again.'});
   return reply(200,{display_name:name});
 }catch{return reply(503,{error:'Could not save your profile.'});}
}

