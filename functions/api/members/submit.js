const issuer='https://djbrysi-website-pages.cloudflareaccess.com';
const host='v2-2-live-experience.djbrysi-website.pages.dev';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
async function authorized(request,env){
 const audience='b14c963a1b4c3fca36a86ab58d2edd9bc4832d988892403cb73c631cdf2ed735';if(!audience||new URL(request.url).hostname!==host)return false;
 const token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>16000)return false;
 const parts=token.split('.');if(parts.length!==3)return false;
 const [h,p,s]=parts;const header=json(h),claims=json(p);
 if(header.alg!=='RS256'||typeof header.kid!=='string')return false;
 const now=Date.now()/1000;
 if(claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(audience)||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now))||typeof claims.email!=='string'||!claims.email.includes('@'))return false;
 const response=await fetch(issuer+'/cdn-cgi/access/certs');if(!response.ok)return false;
 const keys=await response.json();const jwk=keys.keys?.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return false;
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p))?claims.email.toLowerCase():false;
}

export async function onRequestPost({request,env}) {
 const url=new URL(request.url);
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if (url.hostname!==host || request.headers.get('Origin')!==url.origin) return reply(403,{error:'Preview only'});
 // Require an authenticated Cloudflare Access session; preview access policy must remain enabled.
 let email;try{email=await authorized(request,env);}catch{}if(!email)return reply(403,{error:'Member authentication required'});
 try {
 if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415,{error:'JSON required'});
 const reader=request.body.getReader();let size=0, chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>20000){await reader.cancel();return reply(413,{error:'Request too large'});}chunks.push(value);}
 const data=JSON.parse(await new Blob(chunks).text());if(!data||typeof data!=='object')return reply(400,{error:'Invalid request'});data.email=email;
 const valid=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 const optional=(v,n)=>typeof v==='string'&&v.length<=n;
 if(!valid(data.listener_name,100)||!valid(data.email,254)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)||!valid(data.mix_name,100)||!optional(data.dedication,500)||!optional(data.additional_tracks,500)||!['brysi','listener'].includes(data.mixing_order)||!Array.isArray(data.tracks)||data.tracks.length<15||data.tracks.length>30||!data.tracks.every(t=>t&&valid(t.title,500)&&optional(t.artist,500)))return reply(400,{error:'Check your details and select 15–30 tracks'});
 const catalogueResponse=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));if(!catalogueResponse.ok)throw Error('Catalogue unavailable');const catalogue=await catalogueResponse.json();const byId=new Map(catalogue.map(t=>[String(t.id),t]));const ids=data.tracks.map(t=>String(t.id));if(new Set(ids).size!==ids.length||ids.some(id=>!byId.has(id)))return reply(400,{error:'Select distinct tracks from the catalogue'});data.tracks=ids.map(id=>byId.get(id));
 const id=crypto.randomUUID();
 await env.DB.prepare('INSERT INTO mix_requests (id,listener_name,email,mix_name,dedication,tracks,track_count,mixing_order,additional_tracks) VALUES (?,?,?,?,?,?,?,?,?)').bind(id,data.listener_name.trim(),data.email.trim(),data.mix_name.trim(),data.dedication,JSON.stringify(data.tracks.map(t=>({id:String(t.id??'').slice(0,100),artist:t.artist,title:t.title}))),data.tracks.length,data.mixing_order,data.additional_tracks).run();
 try{await sendPreview({snapshot:{id,listener_name:data.listener_name.trim(),mix_name:data.mix_name.trim(),track_count:data.tracks.length},status:'Pending',automatic:true},env,reply);}catch{/* Request is already saved; do not encourage duplicate submission. */}
 return reply(201,{reference:id});
 } catch {return reply(500,{error:'Unable to save request. Please try again.'});}
}

async function sendPreview(d,env,reply){
 
 const templates={Pending:['Request received','Thanks for building your own mix! Your request is awaiting review.'],Accepted:['Your mix is accepted','Brysi has accepted your request. Get ready for some tunes!'],Scheduled:['Your mix is scheduled','Your mix has been scheduled. Follow Brysi on Twitch for upcoming live sets.'],Mixing:['Your mix is in progress','Brysi is working on your personalised mix.'],Completed:['Your mix is ready','Your personalised mix is complete. Thanks for being part of the Brysi community!'],Declined:['An update on your request','Unfortunately Brysi cannot take on your request this time. Thanks for submitting it.']};
 const status=d.status||'Pending';if(!Object.hasOwn(templates,status))return reply(400,{error:'Invalid template'});
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let row=d.snapshot||{listener_name:'Brysi Test',mix_name:'Pier Mix Test',id:'TEST'};

 if(!d.snapshot&&typeof d.id==='string'){row=await env.DB.prepare('SELECT listener_name,mix_name,id,mix_url,scheduled_at,mix_type FROM mix_requests WHERE id=?').bind(d.id).first();if(!row)return reply(404,{error:'Request not found'});}
 let [heading,body]=templates[status];if(d.rescheduled)heading='Your mix schedule has changed';if(status==='Scheduled'&&row.mix_type==='private')body='Your private recording has been scheduled.';let mixLink='';if(status==='Completed'&&row.mix_url){try{const u=new URL(row.mix_url);if(u.protocol==='https:'&&['soundcloud.com','www.soundcloud.com','on.soundcloud.com'].includes(u.hostname))mixLink='<p><a style="color:#d36aff" href="'+esc(u.href)+'">Listen to your mix</a></p>'}catch{}}
 const schedule=status==='Scheduled'&&row.scheduled_at?'<p>Scheduled (UK): '+esc(new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true,timeZone:'UTC'}).format(new Date(row.scheduled_at+'Z'))+' (UK time)')+'</p><p>'+esc(row.mix_type==='private'?'Private recording':'Live on Twitch')+'</p>':'';
 const html='<div style="background:#100b19;color:#fff;padding:30px;font-family:Arial,sans-serif"><div style="max-width:560px;margin:auto"><img src="https://www.djbrysi.co.uk/brysi-logo.png" width="150" alt="DJ Brysi"><p style="color:#d36aff">BUILD YOUR OWN MIX</p><h1>'+esc(heading)+'</h1><p>Hi '+esc(row.listener_name)+',</p><p>'+esc(body)+'</p><div style="background:#241534;padding:18px;border-radius:8px"><strong>'+esc(row.mix_name)+'</strong><p>Status: '+esc(status)+'</p><p>Reference: '+esc(row.id)+'</p><p>Tracks: '+esc(row.track_count)+'</p>'+schedule+'</div>'+mixLink+(row.id==='TEST'?'':'<p><a style="display:inline-block;background:#70418c;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none" href="https://v2-2-live-experience.djbrysi-website.pages.dev/track-your-mix.html#ref='+encodeURIComponent(row.id)+'">Track your mix</a></p>')+'<p><a style="color:#d36aff" href="https://www.twitch.tv/brysi84">Watch Brysi on Twitch</a></p><p><a style="color:#d36aff" href="https://www.djbrysi.co.uk">www.djbrysi.co.uk</a></p><p style="font-size:12px;color:#ccc">Private preview email. No listener has been contacted.</p></div></div>';
 const notificationId='ack-'+row.id;
 const claim=await env.DB.prepare('INSERT OR IGNORE INTO mix_notifications (id,request_id,notification_type,recipient,delivery_status) VALUES (?,?,?,?,?)').bind(notificationId,row.id,'AUTO TEST Pending','brysi84@gmail.com','Sending').run();if(!claim.meta.changes)return reply(200,{sent:false,error:'Acknowledgement already recorded'});
 if(!env.RESEND_API_KEY){await env.DB.prepare('UPDATE mix_notifications SET delivery_status=? WHERE id=?').bind('Rejected',notificationId).run();return reply(503,{error:'Preview email secret missing'});}
 let response;try{response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{'Idempotency-Key':notificationId,Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:'DJ Brysi – Mix Requests <requests@djbrysi.co.uk>',to:['brysi84@gmail.com'],reply_to:'requests@djbrysi.co.uk',subject:'[TEST] DJ Brysi | '+heading,html})});}catch{if(row.id!=='TEST')await env.DB.prepare('UPDATE mix_notifications SET delivery_status=? WHERE id=?').bind('Unknown',notificationId).run();return reply(502,{error:'Email outcome unknown; check Resend before retrying'});}
 const provider=await response.json().catch(()=>({}));
 if(row.id!=='TEST')await env.DB.prepare('UPDATE mix_notifications SET delivery_status=?,provider_message_id=? WHERE id=?').bind(response.ok?'Accepted by provider':(response.status>=500?'Unknown':'Rejected'),provider.id||null,notificationId).run();
 if(!response.ok)return reply(502,{error:'Email provider rejected test ('+response.status+')'});
 return reply(200,{sent:true});
 }
