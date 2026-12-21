import {authorized} from '../../_shared/admin-auth.js';

export async function onRequest({request,env}){
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
try{if(!await authorized(request,env))return reply(403,{error:'Authentication required'});}catch{return reply(403,{error:'Authentication required'});}
if(request.method!=='GET')return reply(405,{error:'Method not allowed'});
try{
const c=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));if(!c.ok)throw Error();
const tracks=await c.json(), catalogue=new Map(tracks.map(t=>[String(t.id),t]));
const found=new Map();let objects=0,bytes=0,invalid=0,unknown=0,cursor;
do{
const page=await env.CLUB_AUDIO_PREVIEWS.list({prefix:'staging/',limit:1000,cursor,include:['customMetadata']});
for(const o of page.objects){
objects++;bytes+=o.size;
const m=/^staging\/(\d{1,20})\/([a-f0-9]{64})\.mp3$/.exec(o.key);
if(!m||o.size<1||o.size>1000000||o.customMetadata?.sha256!==m[2]){invalid++;continue;}
if(!catalogue.has(m[1])){unknown++;continue;}
if(!found.has(m[1]))found.set(m[1],[]);found.get(m[1]).push(m[2]);
}
cursor=page.truncated?page.cursor:undefined;
if(page.truncated&&!cursor)throw Error();
if(objects>50000)return reply(413,{error:'Inventory exceeds audit limit'});
}while(cursor);
const {results}=await env.CLUB_DB.prepare('SELECT track_id,sha256,enabled FROM member_audio_catalogue').all();
const registered=new Map(results.map(r=>[String(r.track_id),r]));
const genres=new Map(), missing=[],ready=[];let duplicates=0,registeredMatches=0,enabledMatches=0;
for(const [id,t] of catalogue){
const hashes=found.get(id)||[], row=registered.get(id);
if(hashes.length>1)duplicates+=hashes.length-1;
if(hashes.length===1&&!row)ready.push({id,artist:t.artist,title:t.title,sha256:hashes[0],categories:t.categories||[]});
if(row&&hashes.includes(row.sha256)){registeredMatches++;if(row.enabled)enabledMatches++;}
if(!hashes.length)missing.push({id,artist:t.artist,title:t.title,categories:t.categories});
for(const g of new Set(t.categories||[])){if(!genres.has(g))genres.set(g,{genre:g,total:0,matched:0});const v=genres.get(g);v.total++;if(hashes.length)v.matched++;}
}
return reply(200,{objects,bytes,invalid,unknown,duplicates,total:catalogue.size,matched:found.size,registeredMatches,enabledMatches,genres:[...genres.values()].sort((a,b)=>a.genre.localeCompare(b.genre)),missing,ready});
}catch{return reply(503,{error:'Staged inventory unavailable'});}
}

