import {notificationMode,ensureVerifiedRequests,sendMixNotification} from '../../_shared/mix-mail.js';
export async function onRequestPost({request,env,data:auth}) {
 const url=new URL(request.url);
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 const mode=notificationMode(request,env);
 if (mode==='paused'||request.headers.get('Origin')!==url.origin) return reply(403,{error:'Mix requests are not enabled on this website'});

 const email=auth?.clubEmail;if(!email)return reply(403,{error:'Member authentication required'});
 try {
 if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415,{error:'JSON required'});
 const reader=request.body.getReader();let size=0, chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>20000){await reader.cancel();return reply(413,{error:'Request too large'});}chunks.push(value);}
 const data=JSON.parse(await new Blob(chunks).text());if(!data||typeof data!=='object')return reply(400,{error:'Invalid request'});data.email=email;
 const valid=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 const optional=(v,n)=>typeof v==='string'&&v.length<=n;
 if(!valid(data.listener_name,100)||!valid(data.email,254)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)||!valid(data.mix_name,100)||!optional(data.dedication,500)||!optional(data.additional_tracks,500)||!['brysi','listener'].includes(data.mixing_order)||!Array.isArray(data.tracks)||data.tracks.length<15||data.tracks.length>30||!data.tracks.every(t=>t&&valid(t.title,500)&&optional(t.artist,500)))return reply(400,{error:'Check your details and select 15–30 tracks'});
 const catalogueResponse=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));if(!catalogueResponse.ok)throw Error('Catalogue unavailable');const catalogue=await catalogueResponse.json();const byId=new Map(catalogue.map(t=>[String(t.id),t]));const ids=data.tracks.map(t=>String(t.id));if(new Set(ids).size!==ids.length||ids.some(id=>!byId.has(id)))return reply(400,{error:'Select distinct tracks from the catalogue'});data.tracks=ids.map(id=>byId.get(id));
 const id=crypto.randomUUID();
 const insert=env.CLUB_DB.prepare('INSERT INTO mix_requests (id,listener_name,email,mix_name,dedication,tracks,track_count,mixing_order,additional_tracks) VALUES (?,?,?,?,?,?,?,?,?)').bind(id,data.listener_name.trim(),data.email.trim(),data.mix_name.trim(),data.dedication,JSON.stringify(data.tracks.map(t=>({id:String(t.id??'').slice(0,100),artist:t.artist,title:t.title}))),data.tracks.length,data.mixing_order,data.additional_tracks);
 if(mode==='live'){await ensureVerifiedRequests(env.CLUB_DB);await env.CLUB_DB.batch([insert,env.CLUB_DB.prepare('INSERT INTO club_verified_mix_requests(request_id,email) VALUES (?,?)').bind(id,email)]);}else await insert.run();
 if(mode==='in-app')return reply(201,{reference:id,mode,notification:'Updates will appear in your Club Notifications Centre.'});
 let notification='Request saved. Email not confirmed; check your Club request status.';
 try{const response=await sendMixNotification({request,env,row:{id,email,listener_name:data.listener_name.trim(),mix_name:data.mix_name.trim(),track_count:data.tracks.length},status:'Pending',automatic:true,notificationId:'ack-'+id});const result=await response.json();notification=result.sent?(mode==='live'?'Acknowledgement accepted by email provider.':'Test acknowledgement accepted by email provider.'):'Request saved. Email not confirmed; check your Club request status.';}catch{/* Request is already saved; do not encourage duplicate submission. */}
 return reply(201,{reference:id,mode,notification});
 } catch {return reply(500,{error:'Unable to save request. Please try again.'});}
}

