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
 const {results}=await env.DB.prepare("SELECT id,mix_name,status,track_count,scheduled_at,mix_type,CASE WHEN status='Completed' THEN mix_url ELSE NULL END AS mix_url FROM mix_requests WHERE lower(email)=? ORDER BY created_at DESC LIMIT 100").bind(email).all();
 return reply(200,{email,requests:results});
 }catch{return reply(503,{error:'Member service unavailable'});}
}
