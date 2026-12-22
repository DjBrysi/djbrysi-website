import {notificationMode,sendMixNotification} from '../../_shared/mix-mail.js';
import {OWNER_EMAIL} from '../../_shared/admin-auth.js';
import {authorized} from '../../_shared/admin-auth.js';

export async function onRequestGet({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 try{if(!await authorized(request,env))return reply(403,{error:'Administrator authentication required'});}catch{return reply(403,{error:'Administrator authentication could not be verified'});}
 try{const {results}=await env.CLUB_DB.prepare('SELECT id,listener_name,email,mix_name,dedication,tracks,track_count,mixing_order,additional_tracks,status,admin_notes,mix_url,created_at,scheduled_at,mix_type FROM mix_requests ORDER BY created_at DESC LIMIT 100').all();const {results:notifications}=await env.CLUB_DB.prepare('SELECT id,request_id,notification_type,delivery_status,created_at FROM mix_notifications WHERE request_id IN (SELECT id FROM mix_requests ORDER BY created_at DESC LIMIT 100) ORDER BY created_at DESC LIMIT 1000').all();return reply(200,{requests:results,notifications,notification_mode:notificationMode(request,env)});}catch{return reply(500,{error:'Database unavailable'});}
}

export async function onRequestPost({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 try{if(request.headers.get('Origin')!==new URL(request.url).origin||!await authorized(request,env))return reply(403,{error:'Administrator authentication required'});}catch{return reply(403,{error:'Authentication failed'});}
 try{
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'JSON required'});
 const reader=request.body.getReader();let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16000){await reader.cancel();return reply(413,{error:'Too large'});}chunks.push(value);}
 const d=JSON.parse(await new Blob(chunks).text());if(!d||typeof d!=='object')return reply(400,{error:'Invalid request'});
 const mode=notificationMode(request,env);if(mode==='paused')return reply(403,{error:'Mix notifications are paused'});
 if(d.action==='simulate_rejection'){
 if(mode!=='test')return reply(403,{error:'Simulation is development only'});
 const row=await env.CLUB_DB.prepare('SELECT id,status FROM mix_requests WHERE id=?').bind(String(d.id||'')).first();
 if(!row)return reply(404,{error:'Request not found'});
 const id=crypto.randomUUID();
 await env.CLUB_DB.prepare('INSERT INTO mix_notifications (id,request_id,notification_type,recipient,delivery_status) VALUES (?,?,?,?,?)').bind(id,row.id,'SIMULATED TEST '+row.status,OWNER_EMAIL,'Rejected').run();
 return reply(200,{simulated:true});
 }
 if(d.action==='retry_email'){
 if(mode==='in-app')return reply(403,{error:'Mix request emails are not enabled'});
 const failed=await env.CLUB_DB.prepare('SELECT * FROM mix_notifications WHERE id=? AND delivery_status=?').bind(String(d.notification_id||''),'Rejected').first();if(!failed)return reply(409,{error:'Only confirmed rejected emails can be retried'});
 const row=await env.CLUB_DB.prepare('SELECT * FROM mix_requests WHERE id=?').bind(failed.request_id).first();const eligible=row&&(mode==='live'?['AUTO '+row.status,'AUTO '+row.status+' (rescheduled)'].includes(failed.notification_type)&&failed.recipient===row.email:['AUTO TEST '+row.status,'TEST '+row.status,'SIMULATED TEST '+row.status].includes(failed.notification_type)&&failed.recipient===OWNER_EMAIL);if(!eligible)return reply(409,{error:'Notification superseded or request unavailable'});
 const newer=await env.CLUB_DB.prepare('SELECT id FROM mix_notifications WHERE request_id=? AND created_at>=? AND id<>? AND delivery_status IN (?,?,?) LIMIT 1').bind(row.id,failed.created_at,failed.id,'Accepted by provider','Sending','Unknown').first();if(newer)return reply(409,{error:'A newer or uncertain attempt exists; check history'});
 const claim=await env.CLUB_DB.prepare('UPDATE mix_notifications SET delivery_status=? WHERE id=? AND delivery_status=?').bind('Rejected - retry initiated',failed.id,'Rejected').run();if(!claim.meta.changes)return reply(409,{error:'Retry already initiated'});
 return await sendMixNotification({request,env,row,status:row.status,automatic:true,rescheduled:failed.notification_type.endsWith(' (rescheduled)')});
 }
 if(d.action==='test_email'){
 if(mode==='in-app')return reply(403,{error:'Mix request emails are not enabled'});
 let row={listener_name:'Brysi Test',mix_name:'Pier Mix Test',id:'TEST'};
 if(mode==='test'&&typeof d.id==='string'){row=await env.CLUB_DB.prepare('SELECT * FROM mix_requests WHERE id=?').bind(d.id).first();if(!row)return reply(404,{error:'Request not found'});}
 return await sendMixNotification({request,env,row,status:d.status||'Pending',test:true});
 }
 if(typeof d.id!=='string'||!/^[a-f0-9-]{36}$/.test(d.id)||!['Pending','Accepted','Scheduled','Mixing','Completed','Declined'].includes(d.status)||typeof d.admin_notes!=='string'||d.admin_notes.length>4000||typeof d.mix_url!=='string'||d.mix_url.length>1000)return reply(400,{error:'Invalid details'});
 if(d.mix_url){let u;try{u=new URL(d.mix_url);}catch{return reply(400,{error:'Invalid mix link'});}if(u.protocol!=='https:'||!['soundcloud.com','www.soundcloud.com','on.soundcloud.com'].includes(u.hostname)||u.username||u.password)return reply(400,{error:'Use an HTTPS SoundCloud link'});}
 if(d.scheduled_at!==undefined&&(typeof d.scheduled_at!=='string'||(d.scheduled_at!==''&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.scheduled_at))))return reply(400,{error:'Invalid scheduled date'});
 if(d.mix_type!==undefined&&!['live','private'].includes(d.mix_type))return reply(400,{error:'Invalid mix type'});
 if(d.status==='Scheduled'&&!d.scheduled_at)return reply(400,{error:'Choose a scheduled date and time'});
 const before=await env.CLUB_DB.prepare('SELECT * FROM mix_requests WHERE id=?').bind(d.id).first();
 if(!before)return reply(404,{error:'Request not found'});
 const next={...before,status:d.status,admin_notes:d.admin_notes,mix_url:d.mix_url,scheduled_at:d.scheduled_at??before.scheduled_at,mix_type:d.mix_type??before.mix_type};
 const rescheduled=before.status==='Scheduled'&&next.status==='Scheduled'&&(before.scheduled_at!==next.scheduled_at||before.mix_type!==next.mix_type);
 const notify=before.status!==next.status||rescheduled;
 const result=await env.CLUB_DB.prepare('UPDATE mix_requests SET status=?,admin_notes=?,mix_url=?,scheduled_at=?,mix_type=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=? AND scheduled_at IS ? AND mix_type IS ? AND admin_notes IS ? AND mix_url IS ?').bind(next.status,next.admin_notes,next.mix_url,next.scheduled_at,next.mix_type,d.id,before.status,before.scheduled_at,before.mix_type,before.admin_notes,before.mix_url).run();
 if(!result.meta.changes)return reply(409,{error:'Request changed elsewhere; reload before saving'});
 if(!notify)return reply(200,{saved:true,notification:'Request saved.'});
 if(mode==='in-app')return reply(200,{saved:true,notification:'Updated in the member’s Club Notifications Centre.'});
 try{const response=await sendMixNotification({request,env,row:next,status:next.status,automatic:true,rescheduled});const outcome=await response.json();return reply(200,{saved:true,notification:outcome.sent?(mode==='live'?'Member notification accepted by Resend':'Automatic test accepted by Resend'):(outcome.error||'Email failed')});}catch{return reply(200,{saved:true,notification:'Email outcome unknown; check history and Resend before retrying'});}
 }catch{return reply(500,{error:'Unable to save changes'});}
}

