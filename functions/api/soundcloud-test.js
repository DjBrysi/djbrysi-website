import {authorized} from '../_shared/admin-auth.js';
export {authorized};


let token, expires=0, pending;
export async function getToken(env){
 if(token&&Date.now()<expires)return token;
 if(!pending)pending=(async()=>{
 const r=await fetch('https://secure.soundcloud.com/oauth/token',{method:'POST',headers:{Authorization:'Basic '+btoa(env.SC_CLIENT_ID+':'+env.SC_CLIENT_SECRET),'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:'grant_type=client_credentials'});
 if(!r.ok)throw Error('SoundCloud authentication HTTP '+r.status);
 const d=await r.json();if(!d.access_token)throw Error('Missing access token');token=d.access_token;expires=Date.now()+Math.max(0,(d.expires_in||3600)-120)*1000;return token;
 })().finally(()=>{pending=null});
 return pending;
}
export async function onRequestGet({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if(!await authorized(request,env).catch(()=>false))return reply(403,{error:'Preview authentication required'});
 if(!env.SC_CLIENT_ID||!env.SC_CLIENT_SECRET)return reply(503,{error:'SoundCloud secrets missing',client_id_configured:!!env.SC_CLIENT_ID,client_secret_configured:!!env.SC_CLIENT_SECRET});
 try{
 const t=await getToken(env);
 const r=await fetch('https://api.soundcloud.com/resolve?url='+encodeURIComponent('https://soundcloud.com/brysi1'),{headers:{Authorization:'OAuth '+t,Accept:'application/json'}});
 if(!r.ok)return reply(502,{authenticated:true,error:'Profile lookup HTTP '+r.status});
 const p=await r.json();
 return reply(200,{authenticated:true,profile:{username:p.username,urn:p.urn,followers:p.followers_count??null,tracks:p.track_count??null,permalink:p.permalink_url}});
 }catch(e){return reply(502,{error:/^SoundCloud authentication HTTP \d+$/.test(e.message)?e.message:'SoundCloud connection failed'});}
}
