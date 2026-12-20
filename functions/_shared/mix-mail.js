import {deployment,PREVIEW_ORIGIN,PRODUCTION_ORIGIN} from './deployment.js';
import {OWNER_EMAIL} from './admin-auth.js';
export function notificationMode(request,env){
 const mode=deployment(request,env);
 return mode==='preview'?'test':mode==='production'?(env.BRYSI_MEMBER_EMAILS_ENABLED==='1'?'live':'in-app'):'paused';
}
export const ensureVerifiedRequests=db=>db.prepare("CREATE TABLE IF NOT EXISTS club_verified_mix_requests(request_id TEXT PRIMARY KEY,email TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
const templates={Pending:['Request received','Thanks for building your own mix! Your request is awaiting review.'],Accepted:['Your mix is accepted','Brysi has accepted your request. Get ready for some tunes!'],Scheduled:['Your mix is scheduled','Your mix has been scheduled. Follow Brysi on Twitch for upcoming live sets.'],Mixing:['Your mix is in progress','Brysi is working on your personalised mix.'],Completed:['Your mix is ready','Your personalised mix is complete. Thanks for being part of the Brysi community!'],Declined:['An update on your request','Unfortunately Brysi cannot take on your request this time. Thanks for submitting it.']};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function sendMixNotification({request,env,row,status,automatic=false,rescheduled=false,test=false,notificationId}){
 const mode=notificationMode(request,env);
 if(mode==='paused'||mode==='in-app')return reply(403,{error:'Mix request emails are not enabled'});
 const live=mode==='live'&&!test;
 if(!Object.hasOwn(templates,status)||!row?.id)return reply(400,{error:'Invalid notification'});
 let recipient=OWNER_EMAIL;
 if(live){
  await ensureVerifiedRequests(env.DB);
  const verified=await env.DB.prepare("SELECT v.email FROM club_verified_mix_requests v JOIN members m ON m.email=v.email WHERE v.request_id=? AND m.status='Active'").bind(row.id).first();
  // No real emails for imported/legacy test requests or unverified/suspended addresses.
  if(!verified||typeof row.email!=='string'||verified.email!==row.email||!/^([^\s@,;<>]+)@([^\s@,;<>]+\.[^\s@,;<>]+)$/.test(verified.email))return reply(409,{error:'No email sent: request does not have an active verified recipient.'});
  recipient=verified.email;
 }
 let [heading,body]=templates[status];if(rescheduled)heading='Your mix schedule has changed';if(status==='Scheduled'&&row.mix_type==='private')body='Your private recording has been scheduled.';
 let mixLink='';if(status==='Completed'&&row.mix_url){try{const u=new URL(row.mix_url);if(u.protocol==='https:'&&['soundcloud.com','www.soundcloud.com','on.soundcloud.com'].includes(u.hostname)&&!u.username&&!u.password)mixLink='<p><a style="color:#d36aff" href="'+esc(u.href)+'">Listen to your mix</a></p>'}catch{}}
 let schedule='';if(status==='Scheduled'&&row.scheduled_at){const date=new Date(row.scheduled_at+'Z');if(Number.isFinite(date.getTime()))schedule='<p>Scheduled (UK): '+esc(new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true,timeZone:'UTC'}).format(date))+'</p><p>'+esc(row.mix_type==='private'?'Private recording':'Live on Twitch')+'</p>'}
 const trackUrl=live?PRODUCTION_ORIGIN+'/members#myrequests':PREVIEW_ORIGIN+'/track-your-mix.html#ref='+encodeURIComponent(row.id);
 const html='<div style="background:#100b19;color:#fff;padding:30px;font-family:Arial,sans-serif"><div style="max-width:560px;margin:auto"><img src="https://www.djbrysi.co.uk/brysi-logo.png" width="150" alt="DJ Brysi"><p style="color:#d36aff">BUILD YOUR OWN MIX</p><h1>'+esc(heading)+'</h1><p>Hi '+esc(row.listener_name)+',</p><p>'+esc(body)+'</p><div style="background:#241534;padding:18px;border-radius:8px"><strong>'+esc(row.mix_name)+'</strong><p>Status: '+esc(status)+'</p><p>Reference: '+esc(row.id)+'</p>'+(status==='Pending'&&row.track_count?'<p>Tracks: '+esc(row.track_count)+'</p>':'')+schedule+'</div>'+mixLink+(row.id==='TEST'?'':'<p><a style="display:inline-block;background:#70418c;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none" href="'+esc(trackUrl)+'">Track your mix</a></p>')+'<p><a style="color:#d36aff" href="https://www.twitch.tv/brysi84">Watch Brysi on Twitch</a></p><p><a style="color:#d36aff" href="https://www.djbrysi.co.uk">www.djbrysi.co.uk</a></p>'+(!live?'<p style="font-size:12px;color:#ccc">Private preview email. No listener has been contacted.</p>':'')+'</div></div>';
 const id=notificationId||crypto.randomUUID(),logged=row.id!=='TEST';
 const type=live?'AUTO '+status+(rescheduled?' (rescheduled)':''):(automatic?'AUTO TEST ':'TEST ')+status;
 if(logged){const claim=await env.DB.prepare('INSERT OR IGNORE INTO mix_notifications (id,request_id,notification_type,recipient,delivery_status) VALUES (?,?,?,?,?)').bind(id,row.id,type,recipient,'Sending').run();if(!claim.meta.changes)return reply(409,{sent:false,error:'Notification already recorded; check history.'});}
 const record=async(state,providerId=null)=>{if(logged)await env.DB.prepare('UPDATE mix_notifications SET delivery_status=?,provider_message_id=? WHERE id=?').bind(state,providerId,id).run()};
 if(!env.RESEND_API_KEY){await record('Rejected');return reply(503,{error:'Email secret missing'});}
 let response;try{response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{'Idempotency-Key':id,Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'DJ Brysi – Mix Requests <requests@djbrysi.co.uk>',to:[recipient],reply_to:'requests@djbrysi.co.uk',subject:(live?'':'[TEST] ')+'DJ Brysi | '+heading,html})});}catch{await record('Unknown');return reply(502,{error:'Email outcome unknown; check Resend before retrying'});}
 const provider=await response.json().catch(()=>({}));
 if(response.ok&&typeof provider.id==='string'&&provider.id){await record('Accepted by provider',provider.id);return reply(200,{sent:true,mode:live?'live':'test'});}
 const rejected=[400,401,403,404,422,429].includes(response.status);
 await record(rejected?'Rejected':'Unknown');
 return reply(502,{error:rejected?'Email provider rejected message ('+response.status+')':'Email outcome unknown; check Resend before retrying'});
}
