const issuer='https://djbrysi-website-pages.cloudflareaccess.com';
const audience='7d9980056836d29edc3a8ab9dcea9cc386e668567b3e9074befa96510f27ba06';
const host='v2-2-live-experience.djbrysi-website.pages.dev';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
async function authorized(request){
 if(new URL(request.url).hostname!==host)return false;
 const token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>16000)return false;
 const parts=token.split('.');if(parts.length!==3)return false;
 const [h,p,s]=parts;const header=json(h),claims=json(p);
 if(header.alg!=='RS256'||typeof header.kid!=='string')return false;
 const now=Date.now()/1000;
 if(claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(audience)||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now))||claims.email?.toLowerCase()!=='brysi84@gmail.com')return false;
 const response=await fetch(issuer+'/cdn-cgi/access/certs');if(!response.ok)return false;
 const keys=await response.json();const jwk=keys.keys?.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return false;
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p));
}
export async function onRequestGet({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 try{if(!await authorized(request))return reply(403,{error:'Administrator authentication required'});}catch{return reply(403,{error:'Administrator authentication could not be verified'});}
 try{const {results}=await env.DB.prepare('SELECT id,listener_name,email,mix_name,dedication,tracks,track_count,mixing_order,additional_tracks,status,admin_notes,mix_url,created_at,scheduled_at,mix_type FROM mix_requests ORDER BY created_at DESC LIMIT 100').all();const {results:notifications}=await env.DB.prepare('SELECT id,request_id,notification_type,delivery_status,created_at FROM mix_notifications WHERE request_id IN (SELECT id FROM mix_requests ORDER BY created_at DESC LIMIT 100) ORDER BY created_at DESC LIMIT 1000').all();return reply(200,{requests:results,notifications});}catch{return reply(500,{error:'Database unavailable'});}
}

export async function onRequestPost({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 try{if(request.headers.get('Origin')!==new URL(request.url).origin||!await authorized(request))return reply(403,{error:'Administrator authentication required'});}catch{return reply(403,{error:'Authentication failed'});}
 try{
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'JSON required'});
 const reader=request.body.getReader();let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16000){await reader.cancel();return reply(413,{error:'Too large'});}chunks.push(value);}
 const d=JSON.parse(await new Blob(chunks).text());
 if(d.action==='simulate_rejection'){
 const row=await env.DB.prepare('SELECT id,status FROM mix_requests WHERE id=?').bind(String(d.id||'')).first();
 if(!row)return reply(404,{error:'Request not found'});
 const id=crypto.randomUUID();
 await env.DB.prepare('INSERT INTO mix_notifications (id,request_id,notification_type,recipient,delivery_status) VALUES (?,?,?,?,?)').bind(id,row.id,'SIMULATED TEST '+row.status,'brysi84@gmail.com','Rejected').run();
 return reply(200,{simulated:true});
 }
 if(d.action==='retry_email'){
 const failed=await env.DB.prepare('SELECT * FROM mix_notifications WHERE id=? AND delivery_status=?').bind(String(d.notification_id||''),'Rejected').first();if(!failed)return reply(409,{error:'Only confirmed rejected emails can be retried'});
 const row=await env.DB.prepare('SELECT * FROM mix_requests WHERE id=?').bind(failed.request_id).first();if(!row||!['AUTO TEST '+row.status,'TEST '+row.status,'SIMULATED TEST '+row.status].includes(failed.notification_type))return reply(409,{error:'Notification superseded or request unavailable'});
 const newer=await env.DB.prepare('SELECT id FROM mix_notifications WHERE request_id=? AND created_at>=? AND id<>? AND delivery_status IN (?,?,?) LIMIT 1').bind(row.id,failed.created_at,failed.id,'Accepted by provider','Sending','Unknown').first();if(newer)return reply(409,{error:'A newer or uncertain attempt exists; check history'});
 const claim=await env.DB.prepare('UPDATE mix_notifications SET delivery_status=? WHERE id=? AND delivery_status=?').bind('Rejected - retry initiated',failed.id,'Rejected').run();if(!claim.meta.changes)return reply(409,{error:'Retry already initiated'});
 return await sendPreview({snapshot:row,status:row.status,automatic:true},env,reply);
 }
 if(d.action==='test_email')return await sendPreview({id:d.id,status:d.status},env,reply);
 if(typeof d.id!=='string'||!/^[a-f0-9-]{36}$/.test(d.id)||!['Pending','Accepted','Scheduled','Mixing','Completed','Declined'].includes(d.status)||typeof d.admin_notes!=='string'||d.admin_notes.length>4000||typeof d.mix_url!=='string'||d.mix_url.length>1000)return reply(400,{error:'Invalid details'});
 if(d.mix_url){let u;try{u=new URL(d.mix_url);}catch{return reply(400,{error:'Invalid mix link'});}if(u.protocol!=='https:'||!['soundcloud.com','www.soundcloud.com','on.soundcloud.com'].includes(u.hostname)||u.username||u.password)return reply(400,{error:'Use an HTTPS SoundCloud link'});}
 if(d.scheduled_at!==undefined&&(typeof d.scheduled_at!=='string'||(d.scheduled_at!==''&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d.scheduled_at))))return reply(400,{error:'Invalid scheduled date'});
 if(d.mix_type!==undefined&&!['live','private'].includes(d.mix_type))return reply(400,{error:'Invalid mix type'});
 if(d.status==='Scheduled'&&!d.scheduled_at)return reply(400,{error:'Choose a scheduled date and time'});
 const before=await env.DB.prepare('SELECT * FROM mix_requests WHERE id=?').bind(d.id).first();
 if(!before)return reply(404,{error:'Request not found'});
 const next={...before,status:d.status,admin_notes:d.admin_notes,mix_url:d.mix_url,scheduled_at:d.scheduled_at??before.scheduled_at,mix_type:d.mix_type??before.mix_type};
 const rescheduled=before.status==='Scheduled'&&next.status==='Scheduled'&&(before.scheduled_at!==next.scheduled_at||before.mix_type!==next.mix_type);
 const notify=before.status!==next.status||rescheduled;
 const result=await env.DB.prepare('UPDATE mix_requests SET status=?,admin_notes=?,mix_url=?,scheduled_at=?,mix_type=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=? AND scheduled_at IS ? AND mix_type IS ? AND admin_notes IS ? AND mix_url IS ?').bind(next.status,next.admin_notes,next.mix_url,next.scheduled_at,next.mix_type,d.id,before.status,before.scheduled_at,before.mix_type,before.admin_notes,before.mix_url).run();
 if(!result.meta.changes)return reply(409,{error:'Request changed elsewhere; reload before saving'});
 if(!notify)return reply(200,{saved:true,notification:'No email needed'});
 try{const response=await sendPreview({snapshot:next,status:next.status,automatic:true,rescheduled},env,reply);const outcome=await response.json();return reply(200,{saved:true,notification:outcome.sent?'Automatic test accepted by Resend':(outcome.error||'Email failed')});}catch{return reply(200,{saved:true,notification:'Email outcome unknown; check history and Resend before retrying'});}
 }catch{return reply(500,{error:'Unable to save changes'});}
}

async function sendPreview(d,env,reply){
 
 const templates={Pending:['Request received','Thanks for building your own mix! Your request is awaiting review.'],Accepted:['Your mix is accepted','Brysi has accepted your request. Get ready for some tunes!'],Scheduled:['Your mix is scheduled','Your mix has been scheduled. Follow Brysi on Twitch for upcoming live sets.'],Mixing:['Your mix is in progress','Brysi is working on your personalised mix.'],Completed:['Your mix is ready','Your personalised mix is complete. Thanks for being part of the Brysi community!'],Declined:['An update on your request','Unfortunately Brysi cannot take on your request this time. Thanks for submitting it.']};
 const status=d.status||'Pending';if(!Object.hasOwn(templates,status))return reply(400,{error:'Invalid template'});
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let row=d.snapshot||{listener_name:'Brysi Test',mix_name:'Pier Mix Test',id:'TEST'};

 if(!d.snapshot&&typeof d.id==='string'){row=await env.DB.prepare('SELECT listener_name,mix_name,id,mix_url,scheduled_at,mix_type FROM mix_requests WHERE id=?').bind(d.id).first();if(!row)return reply(404,{error:'Request not found'});}
 let [heading,body]=templates[status];if(d.rescheduled)heading='Your mix schedule has changed';if(status==='Scheduled'&&row.mix_type==='private')body='Your private recording has been scheduled.';let mixLink='';if(status==='Completed'&&row.mix_url){try{const u=new URL(row.mix_url);if(u.protocol==='https:'&&['soundcloud.com','www.soundcloud.com','on.soundcloud.com'].includes(u.hostname))mixLink='<p><a style="color:#d36aff" href="'+esc(u.href)+'">Listen to your mix</a></p>'}catch{}}
 const schedule=status==='Scheduled'&&row.scheduled_at?'<p>Scheduled (UK): '+esc(new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true,timeZone:'UTC'}).format(new Date(row.scheduled_at+'Z'))+' (UK time)')+'</p><p>'+esc(row.mix_type==='private'?'Private recording':'Live on Twitch')+'</p>':'';
 const html='<div style="background:#100b19;color:#fff;padding:30px;font-family:Arial,sans-serif"><div style="max-width:560px;margin:auto"><img src="https://www.djbrysi.co.uk/brysi-logo.png" width="150" alt="DJ Brysi"><p style="color:#d36aff">BUILD YOUR OWN MIX</p><h1>'+esc(heading)+'</h1><p>Hi '+esc(row.listener_name)+',</p><p>'+esc(body)+'</p><div style="background:#241534;padding:18px;border-radius:8px"><strong>'+esc(row.mix_name)+'</strong><p>Status: '+esc(status)+'</p><p>Reference: '+esc(row.id)+'</p>'+(status==='Pending'&&row.track_count?'<p>Tracks: '+esc(row.track_count)+'</p>':'')+schedule+'</div>'+mixLink+(row.id==='TEST'?'':'<p><a style="display:inline-block;background:#70418c;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none" href="https://v2-2-live-experience.djbrysi-website.pages.dev/track-your-mix.html#ref='+encodeURIComponent(row.id)+'">Track your mix</a></p>')+'<p><a style="color:#d36aff" href="https://www.twitch.tv/brysi84">Watch Brysi on Twitch</a></p><p><a style="color:#d36aff" href="https://www.djbrysi.co.uk">www.djbrysi.co.uk</a></p><p style="font-size:12px;color:#ccc">Private preview email. No listener has been contacted.</p></div></div>';
 const notificationId=crypto.randomUUID();
 if(row.id!=='TEST')await env.DB.prepare('INSERT INTO mix_notifications (id,request_id,notification_type,recipient,delivery_status) VALUES (?,?,?,?,?)').bind(notificationId,row.id,(d.automatic?'AUTO TEST ':'TEST ')+status,'brysi84@gmail.com','Sending').run();
 if(!env.RESEND_API_KEY){if(row.id!=='TEST')await env.DB.prepare('UPDATE mix_notifications SET delivery_status=? WHERE id=?').bind('Rejected',notificationId).run();return reply(503,{error:'Preview email secret missing'});}
 let response;try{response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{'Idempotency-Key':notificationId,Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'DJ Brysi – Mix Requests <requests@djbrysi.co.uk>',to:['brysi84@gmail.com'],reply_to:'requests@djbrysi.co.uk',subject:'[TEST] DJ Brysi | '+heading,html})});}catch{if(row.id!=='TEST')await env.DB.prepare('UPDATE mix_notifications SET delivery_status=? WHERE id=?').bind('Unknown',notificationId).run();return reply(502,{error:'Email outcome unknown; check Resend before retrying'});}
 const provider=await response.json().catch(()=>({}));
 if(row.id!=='TEST')await env.DB.prepare('UPDATE mix_notifications SET delivery_status=?,provider_message_id=? WHERE id=?').bind(response.ok?'Accepted by provider':(response.status>=500?'Unknown':'Rejected'),provider.id||null,notificationId).run();
 if(!response.ok)return reply(502,{error:'Email provider rejected test ('+response.status+')'});
 return reply(200,{sent:true});
 }
