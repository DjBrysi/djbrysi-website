export async function onRequestPost({request,env}) {
 const url=new URL(request.url);
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if (!url.hostname.endsWith('.djbrysi-website.pages.dev') || request.headers.get('Origin')!==url.origin) return reply(403,{error:'Preview only'});
 // Require an authenticated Cloudflare Access session; preview access policy must remain enabled.
 if (!request.headers.get('Cf-Access-Jwt-Assertion')) return reply(403,{error:'Preview authentication required'});
 try {
 if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415,{error:'JSON required'});
 const reader=request.body.getReader();let size=0, chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>20000){await reader.cancel();return reply(413,{error:'Request too large'});}chunks.push(value);}
 const data=JSON.parse(await new Blob(chunks).text());
 const valid=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 const optional=(v,n)=>typeof v==='string'&&v.length<=n;
 if(!valid(data.listener_name,100)||!valid(data.email,254)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)||!valid(data.mix_name,100)||!optional(data.dedication,500)||!optional(data.additional_tracks,500)||!['brysi','listener'].includes(data.mixing_order)||!Array.isArray(data.tracks)||data.tracks.length<15||data.tracks.length>30||!data.tracks.every(t=>t&&valid(t.title,500)&&optional(t.artist,500)))return reply(400,{error:'Check your details and select 15–30 tracks'});
 const id=crypto.randomUUID();
 await env.DB.prepare('INSERT INTO mix_requests (id,listener_name,email,mix_name,dedication,tracks,track_count,mixing_order,additional_tracks) VALUES (?,?,?,?,?,?,?,?,?)').bind(id,data.listener_name.trim(),data.email.trim(),data.mix_name.trim(),data.dedication,JSON.stringify(data.tracks.map(t=>({id:String(t.id??'').slice(0,100),artist:t.artist,title:t.title}))),data.tracks.length,data.mixing_order,data.additional_tracks).run();
 return reply(201,{reference:id});
 } catch {return reply(500,{error:'Unable to save request. Please try again.'});}
}
