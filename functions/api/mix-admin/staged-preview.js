import {authorized} from '../../_shared/admin-auth.js';

export async function onRequest({request,env}){
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const reply=(status,error)=>Response.json({error},{status,headers});
try{if(!await authorized(request,env))return reply(403,'Authentication required');}catch{return reply(403,'Authentication required');}
if(request.method!=='GET')return reply(405,'Method not allowed');
const id=new URL(request.url).searchParams.get('id')||'';
if(!/^\d{1,20}$/.test(id))return reply(400,'Invalid track ID');
try{
const prefix='staging/'+id+'/';
const page=await env.CLUB_AUDIO_PREVIEWS.list({prefix,limit:100,include:['customMetadata']});
const valid=page.objects.filter(o=>/^[a-f0-9]{64}\.mp3$/.test(o.key.slice(prefix.length))&&o.size>0&&o.size<=1000000&&o.customMetadata?.sha256===o.key.slice(prefix.length,-4));
if(page.truncated||valid.length>1)return reply(409,'Multiple staged versions; resolve before playback');
if(!valid.length)return reply(404,'No staged preview');
const o=await env.CLUB_AUDIO_PREVIEWS.get(valid[0].key);if(!o||o.size>1000000)return reply(404,'Preview unavailable');
const bytes=await o.arrayBuffer();
const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
if(hash!==valid[0].customMetadata.sha256)return reply(409,'Audio integrity check failed');
return new Response(bytes,{headers:{...headers,'Content-Type':'audio/mpeg','Content-Length':String(bytes.byteLength)}});
}catch{return reply(503,'Preview unavailable');}
}

