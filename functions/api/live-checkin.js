const issuer='https://djbrysi-website-pages.cloudflareaccess.com';
const audience='7d9980056836d29edc3a8ab9dcea9cc386e668567b3e9074befa96510f27ba06';
const host='v2-2-live-experience.djbrysi-website.pages.dev';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
export async function authorized(request){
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

import {onRequestGet as twitch} from './twitch-status.js';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function onRequest({request,env}){
 if(new URL(request.url).hostname!==host)return reply(404,{error:'Not found'});
 try{
 const admin=await authorized(request).catch(()=>false);
 if(!admin)return reply(403,{error:'Preview authentication required'});
 const db=env.DB;
 await db.prepare('CREATE TABLE IF NOT EXISTS live_checkins (session TEXT NOT NULL, nickname TEXT NOT NULL, nickname_key TEXT NOT NULL, checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(session,nickname_key))').run();
 if(request.method==='GET'){
 const [recent,totals,sessions,supporters]=await db.batch([
 db.prepare("SELECT session,nickname,checked_at FROM live_checkins ORDER BY checked_at DESC LIMIT 500"),
 db.prepare("SELECT COUNT(*) AS checkins, COUNT(DISTINCT nickname_key) AS listeners, COUNT(DISTINCT session) AS sessions FROM live_checkins WHERE session NOT LIKE 'TEST-%'"),
 db.prepare("SELECT session, COUNT(*) AS listeners, MAX(checked_at) AS last_checkin FROM live_checkins WHERE session NOT LIKE 'TEST-%' GROUP BY session ORDER BY session DESC LIMIT 10"),
 db.prepare("SELECT MIN(nickname) AS nickname, COUNT(DISTINCT session) AS sessions, MAX(checked_at) AS last_checkin FROM live_checkins WHERE session NOT LIKE 'TEST-%' GROUP BY nickname_key ORDER BY sessions DESC, last_checkin DESC, nickname_key ASC LIMIT 20")
 ]);
 return reply(200,{checkins:recent.results,totals:totals.results[0],sessions:sessions.results,supporters:supporters.results});
 }
 if(request.method!=='POST'||request.headers.get('Origin')!=='https://'+host)return reply(403,{error:'Not allowed'});
 const raw=await request.text();if(raw.length>1024)return reply(413,{error:'Too large'});
 const data=JSON.parse(raw);
 const nickname=typeof data.nickname==='string'?data.nickname.normalize('NFKC').trim().replace(/\s+/g,' '):'';
 if(!nickname||nickname.length>40||/[\x00-\x1f\x7f]/.test(nickname))return reply(400,{error:'Enter a nickname of 1–40 characters'});
 let session;
 if(data.test===true)session='TEST-'+new Date().toISOString().slice(0,10);
 else{const response=await twitch({env});const status=await response.json();if(!response.ok)return reply(503,{error:'Twitch status unavailable'});if(!status.live||!status.started_at)return reply(409,{error:'Check in when Brysi is live'});session=status.started_at;}
 const result=await db.prepare('INSERT OR IGNORE INTO live_checkins(session,nickname,nickname_key) VALUES(?,?,?)').bind(session,nickname,nickname.toLowerCase()).run();
 return reply(200,{duplicate:result.meta.changes===0,test:data.test===true});
 }catch{return reply(500,{error:'Check-in service unavailable'});}
}
