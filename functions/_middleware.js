import {CLUB_PREVIEW_ORIGIN,PRODUCTION_ORIGIN,canonicalRedirect} from './_shared/deployment.js';
import {authorized} from './_shared/admin-auth.js';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const adminPath=p=>/^\/(?:mix-admin(?:-match)?(?:\.html)?|soundcloud-analytics(?:\.html)?)(?:\/|$)/.test(p)||/^\/api\/(?:mix-admin(?:\/|$)|soundcloud-(?:analytics|insights-import|test)(?:\/|$))/.test(p);
const clubPath=p=>adminPath(p)||/^\/(?:members|join|build-your-mix|pier-archive)(?:\.html)?(?:\/|$)/.test(p)||/^\/api\/(?:members(?:\/|$)|club-updates(?:\/|$)|pier-matches(?:\/|$))/.test(p);
export function clubEnabled(request,env){
 const origin=new URL(request.url).origin;
 if(!env.CLUB_DB||typeof env.BRYSI_CLUB_RATE_SECRET!=='string'||env.BRYSI_CLUB_RATE_SECRET.length<32)return false;
 return origin===PRODUCTION_ORIGIN?env.BRYSI_DEPLOYMENT==='production'&&env.BRYSI_RELEASE_ENABLED==='1'&&env.BRYSI_CLUB_RELEASE_ENABLED==='1':
 origin===CLUB_PREVIEW_ORIGIN&&env.BRYSI_DEPLOYMENT!=='production'&&env.BRYSI_CLUB_PREVIEW_ENABLED==='1';
}
async function limit(request,env){
 const ip=request.headers.get('CF-Connecting-IP');if(!ip)return false;
 const minute=Math.floor(Date.now()/60000),enc=new TextEncoder();
 const k=await crypto.subtle.importKey('raw',enc.encode(env.BRYSI_CLUB_RATE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const hash=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(minute+':'+ip))),x=>x.toString(16).padStart(2,'0')).join('');
 const db=env.CLUB_DB;
 await db.prepare('CREATE TABLE IF NOT EXISTS club_rate (bucket TEXT PRIMARY KEY,minute INTEGER NOT NULL,hits INTEGER NOT NULL)').run();
 const row=await db.prepare('INSERT INTO club_rate(bucket,minute,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<30 RETURNING hits').bind(hash,minute).first();
 await db.prepare('DELETE FROM club_rate WHERE minute<?').bind(minute-2).run();
 return !!row;
}
export async function onRequest(context){
 const {request,env}=context;const redirect=canonicalRedirect(request);if(redirect)return redirect;let p;
 try{p=decodeURIComponent(new URL(request.url).pathname).toLowerCase().replace(/\/{2,}/g,'/');}catch{return reply(400,{error:'Invalid path'});}
 if(p==='/api/club-release-status')return reply(200,{enabled:clubEnabled(request,env)});
 if(!clubPath(p))return context.next();
 if(!clubEnabled(request,env))return reply(404,{error:'Club Brysi is not available yet'});
 if(adminPath(p)&&!await authorized(request,env))return reply(403,{error:'Administrator authentication required'});
 if(request.method==='POST'&&(/^\/join(?:\.html)?\/?$/.test(p)||/^\/api\/members\/(?:login|submit)\/?$/.test(p))){
  try{if(!await limit(request,env))return reply(429,{error:'Please slow down and try again in a minute'});}catch{return reply(503,{error:'Club Brysi temporarily unavailable'});}
 }
 const response=await context.next();
 if(adminPath(p)){const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store');headers.set('X-Robots-Tag','noindex, nofollow');return new Response(response.body,{status:response.status,headers});}
 return response;
}
