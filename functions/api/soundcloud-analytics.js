import {authorized,getToken} from './soundcloud-test.js';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
export async function onRequestGet({request,env}){
 if(!await authorized(request).catch(()=>false))return reply(403,{error:'Preview authentication required'});
 try{
 const token=await getToken(env);
 const get=async url=>{const u=new URL(url);if(u.origin!=='https://api.soundcloud.com')throw Error('Unexpected API host');const r=await fetch(u,{headers:{Authorization:'OAuth '+token,Accept:'application/json'}});if(!r.ok)throw Error('SoundCloud API HTTP '+r.status);return r.json();};
 const p=await get('https://api.soundcloud.com/resolve?url='+encodeURIComponent('https://soundcloud.com/brysi1'));
 let next='https://api.soundcloud.com/users/'+encodeURIComponent(p.urn||'soundcloud:users:9161441')+'/tracks?limit=50&linked_partitioning=true';
 const tracks=new Map();let pages=0;
 while(next&&pages<20){const d=await get(next);const rows=Array.isArray(d)?d:d.collection;if(!Array.isArray(rows))throw Error('Unexpected track response');for(const t of rows){const id=t.urn||t.id;if(id)tracks.set(id,{title:t.title,plays:count(t.playback_count),likes:count(t.likes_count??t.favoritings_count),reposts:count(t.reposts_count),comments:count(t.comment_count),url:t.permalink_url});}next=d.next_href||null;pages++;}
 const rows=[...tracks.values()];const totals={};for(const k of ['plays','likes','reposts','comments']){const known=rows.filter(t=>t[k]!==null);totals[k]={value:known.length?known.reduce((s,t)=>s+t[k],0):null,coverage:known.length};}
 const complete=!next;
 return reply(200,{profile:{username:p.username,followers:count(p.followers_count),tracks:count(p.track_count)},retrieved:rows.length,complete,totals,tracks:rows.sort((a,b)=>(b.plays??-1)-(a.plays??-1)),updated:new Date().toISOString()});
 }catch(e){return reply(502,{error:/^SoundCloud API HTTP \d+$/.test(e.message)?e.message:'Unable to retrieve SoundCloud analytics'});}
}
