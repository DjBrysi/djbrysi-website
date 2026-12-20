import {authorized} from '../_shared/admin-auth.js';


export async function onRequestPost({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 try{
 if(request.headers.get('Origin')!==new URL(request.url).origin||!await authorized(request,env))return reply(403,{error:'Preview authentication required'});
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'JSON required'});
 const reader=request.body.getReader();let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024){await reader.cancel();return reply(413,{error:'Too large'});}chunks.push(value);}
 const {reference}=JSON.parse(await new Blob(chunks).text());
 if(typeof reference!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(reference))return reply(404,{error:'Request not found'});
 const row=await env.DB.prepare('SELECT mix_name,status,track_count,scheduled_at,mix_type,mix_url FROM mix_requests WHERE id=?').bind(reference.toLowerCase()).first();
 if(!row)return reply(404,{error:'Request not found'});
 return reply(200,{mix_name:row.mix_name,status:row.status,track_count:row.track_count,scheduled_at:['Scheduled','Mixing'].includes(row.status)?row.scheduled_at:null,mix_type:row.mix_type,mix_url:row.status==='Completed'?row.mix_url:null});
 }catch{return reply(500,{error:'Unable to retrieve request'});}
}
