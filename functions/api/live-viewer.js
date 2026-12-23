import {deployment, RELEASE_PREVIEW_ORIGIN} from '../_shared/deployment.js';
import {setup} from './live-reactions.js';
import {sessionFor} from '../_shared/live-session.js';
const reply=(status,data,extra={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...extra}});
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async text=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
const cookieName='__Host-brysi-viewer';
const tokenFrom=req=>req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
const validToken=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const cookie=t=>cookieName+'='+t+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400';
async function throttle(db,env,req){
 const ip=req.headers.get('CF-Connecting-IP');if(!ip)return false;
 const key=await crypto.subtle.importKey('raw',encoder.encode(env.BRYSI_LIVE_RATE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const minute=Math.floor(Date.now()/60000);
 const hash=hex(await crypto.subtle.sign('HMAC',key,encoder.encode(minute+':'+ip)));
 const row=await db.prepare('INSERT INTO live_viewer_rate(bucket,minute,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<15 RETURNING hits').bind(hash,minute).first();
 await db.prepare('DELETE FROM live_viewer_rate WHERE minute<?').bind(minute-2).run();
 return !!row;
}
export async function onRequest({request,env}){
 const url=new URL(request.url),mode=deployment(request,env);
 if(!mode||(mode==='preview'&&url.origin!==RELEASE_PREVIEW_ORIGIN)||!env.LIVE_DB||typeof env.BRYSI_LIVE_RATE_SECRET!=='string'||env.BRYSI_LIVE_RATE_SECRET.length<32)return reply(404,{error:'Not available'});
 const test=mode==='preview';
 try{
  if(request.method!=='GET'&&request.method!=='POST')return reply(405,{error:'Method not allowed'});
  if(request.method==='POST'&&(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0]!=='application/json'))return reply(403,{error:'Not allowed'});
  const db=env.LIVE_DB;await setup(db);
  await db.batch([
   db.prepare('CREATE TABLE IF NOT EXISTS live_viewer_sessions(session TEXT NOT NULL, token_hash TEXT NOT NULL, nickname_key TEXT NOT NULL, PRIMARY KEY(session,token_hash), UNIQUE(session,nickname_key))'),
   db.prepare('CREATE TABLE IF NOT EXISTS live_viewer_rate(bucket TEXT PRIMARY KEY,minute INTEGER NOT NULL,hits INTEGER NOT NULL)'),
   db.prepare('CREATE INDEX IF NOT EXISTS live_viewer_rate_minute ON live_viewer_rate(minute)')
  ]);
  const session=await sessionFor(env,test);
  const rawToken=tokenFrom(request),token=validToken(rawToken)?rawToken:null,hash=token?await digest(token):null;
  const viewer=session&&hash?await db.prepare('SELECT nickname_key FROM live_viewer_sessions WHERE session=? AND token_hash=?').bind(session,hash).first():null;
  if(request.method==='GET'){
   const current=session?await db.prepare('SELECT id,artist,title FROM live_tracks WHERE session=? AND closed=0 ORDER BY started_at DESC,rowid DESC LIMIT 1').bind(session).first():null;
   const reaction=current&&viewer?await db.prepare('SELECT reaction FROM live_track_votes WHERE track_id=? AND nickname_key=?').bind(current.id,viewer.nickname_key).first():null;
   return reply(200,{test,live:!!session,checkedIn:!!viewer,current, reaction:reaction?.reaction??null});
  }
  if(!await throttle(db,env,request))return reply(429,{error:'Please slow down and try again in a minute'});
  if(!session)return reply(409,{error:'Check in when Brysi is live'});
  const raw=await request.text();if(raw.length>1024)return reply(413,{error:'Too large'});
  let data;try{data=JSON.parse(raw)}catch{return reply(400,{error:'Invalid request'})}
  if(!data||typeof data!=='object')return reply(400,{error:'Invalid request'});
  if(data.action==='checkin'){
   if(viewer)return reply(200,{checkedIn:true,duplicate:true});
   const nickname=typeof data.nickname==='string'?data.nickname.normalize('NFKC').trim().replace(/\s+/g,' '):'';
   if(!nickname||nickname.length>40||/[\x00-\x1f\x7f]/.test(nickname))return reply(400,{error:'Enter a nickname of 1–40 characters'});
   const nicknameKey=nickname.toLowerCase(),newToken=token||hex(crypto.getRandomValues(new Uint8Array(32))),newHash=await digest(newToken);
   const results=await db.batch([
    db.prepare('INSERT OR IGNORE INTO live_viewer_sessions(session,token_hash,nickname_key) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM live_checkins WHERE session=? AND nickname_key=?)').bind(session,newHash,nicknameKey,session,nicknameKey),
    db.prepare('INSERT OR IGNORE INTO live_checkins(session,nickname,nickname_key) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM live_viewer_sessions WHERE session=? AND token_hash=? AND nickname_key=?)').bind(session,nickname,nicknameKey,session,newHash,nicknameKey)
   ]);
   const claimed=await db.prepare('SELECT nickname_key FROM live_viewer_sessions WHERE session=? AND token_hash=?').bind(session,newHash).first();
   if(!claimed||claimed.nickname_key!==nicknameKey)return reply(409,{error:'That nickname is already checked in. Choose another nickname.'});
   return reply(200,{checkedIn:true,duplicate:!results[0].meta.changes},{'Set-Cookie':cookie(newToken)});
  }
  if(data.action==='vote'){
   if(!viewer)return reply(401,{error:'Check in before reacting'});
   if(!['love','like','not_for_me'].includes(data.reaction)||typeof data.track_id!=='string'||data.track_id.length!==36)return reply(400,{error:'Invalid reaction'});
   const result=await db.prepare('INSERT INTO live_track_votes(track_id,nickname_key,reaction) SELECT id,?,? FROM live_tracks WHERE id=? AND session=? AND closed=0 AND id=(SELECT id FROM live_tracks WHERE session=? ORDER BY started_at DESC,rowid DESC LIMIT 1) ON CONFLICT(track_id,nickname_key) DO UPDATE SET reaction=excluded.reaction,updated_at=CURRENT_TIMESTAMP').bind(viewer.nickname_key,data.reaction,data.track_id,session,session).run();
   if(!result.meta.changes)return reply(409,{error:'This track is no longer playing'});
   return reply(200,{reaction:data.reaction});
  }
  return reply(400,{error:'Unknown action'});
 }catch{return reply(503,{error:'Live experience unavailable'})}
}
