import {allowedOrigin} from '../_shared/deployment.js';
import {authorized} from './live-checkin.js';
import {onRequestGet as twitch} from './twitch-status.js';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const clean=(value,max)=>typeof value==='string'?value.normalize('NFKC').trim().replace(/\s+/g,' ').slice(0,max+1):'';
export async function sessionFor(env,test){
 if(test)return 'TEST-'+new Date().toISOString().slice(0,10);
 const response=await twitch({env});if(!response.ok)throw new Error('Twitch status unavailable');
 const data=await response.json();return data.live&&typeof data.started_at==='string'&&data.started_at?data.started_at:null;
}
export async function setup(db){
 await db.batch([
 db.prepare('CREATE TABLE IF NOT EXISTS live_checkins (session TEXT NOT NULL, nickname TEXT NOT NULL, nickname_key TEXT NOT NULL, checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(session,nickname_key))'),
 db.prepare('CREATE TABLE IF NOT EXISTS live_tracks (id TEXT PRIMARY KEY, session TEXT NOT NULL, artist TEXT NOT NULL, title TEXT NOT NULL, started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, closed INTEGER NOT NULL DEFAULT 0)'),
 db.prepare('CREATE INDEX IF NOT EXISTS live_tracks_session ON live_tracks(session,started_at)'),
 db.prepare("CREATE TABLE IF NOT EXISTS live_track_votes (track_id TEXT NOT NULL, nickname_key TEXT NOT NULL, reaction TEXT NOT NULL CHECK(reaction IN ('love','like','not_for_me')), updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(track_id,nickname_key))")
 ]);
}
const historySQL="SELECT t.id,t.artist,t.title,t.started_at,t.closed,SUM(CASE WHEN v.reaction='love' THEN 1 ELSE 0 END) AS love,SUM(CASE WHEN v.reaction='like' THEN 1 ELSE 0 END) AS likes,SUM(CASE WHEN v.reaction='not_for_me' THEN 1 ELSE 0 END) AS not_for_me FROM live_tracks t LEFT JOIN live_track_votes v ON v.track_id=t.id WHERE t.session=? GROUP BY t.id ORDER BY t.started_at DESC,t.rowid DESC LIMIT 20";
export async function onRequest({request,env}){
 const url=new URL(request.url);if(!allowedOrigin(request,env)||!env.LIVE_DB)return reply(404,{error:'Not found'});
 if(!await authorized(request,env).catch(()=>false))return reply(403,{error:'Preview authentication required'});
 try{
 const db=env.LIVE_DB;await setup(db);
 if(request.method==='GET'){
  const test=url.searchParams.get('test')==='1';
  const session=await sessionFor(env,test);
  if(!session)return reply(200,{test,session:null,current:null,history:[]});
  const {results}=await db.prepare(historySQL).bind(session).all();
  const result={test,session,current:results[0]?.closed===0?results[0]:null,history:results};
  // Individual nicknames are returned only to the authenticated private dashboard.
  if(url.searchParams.get('details')==='1'){
   const {results:details}=await db.prepare("WITH recent AS (SELECT id,session FROM live_tracks WHERE session=? ORDER BY started_at DESC,rowid DESC LIMIT 20) SELECT v.track_id,COALESCE(c.nickname,v.nickname_key) AS nickname,v.reaction,v.updated_at FROM recent t JOIN live_track_votes v ON v.track_id=t.id LEFT JOIN live_checkins c ON c.session=t.session AND c.nickname_key=v.nickname_key ORDER BY v.updated_at DESC,v.track_id,v.nickname_key LIMIT 501").bind(session).all();
   result.votes=details.slice(0,500);result.votes_truncated=details.length>500;
  }
  return reply(200,result);
 }
 if(request.method!=='POST'||request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply(403,{error:'Not allowed'});
 const raw=await request.text();if(raw.length>2048)return reply(413,{error:'Too large'});
 let data;try{data=JSON.parse(raw)}catch{return reply(400,{error:'Invalid request'})}
 if(!data||typeof data.test!=='boolean')return reply(400,{error:'Select test or live mode'});
 const session=await sessionFor(env,data.test);if(!session)return reply(409,{error:'Brysi must be live for real reactions. Use test mode instead.'});
 if(data.action==='auto-set'){
  const artist=clean(data.artist,100),title=clean(data.title,160),played=data.played_at,now=Date.now();
  if(!artist||!title||artist.length>100||title.length>160||!Number.isSafeInteger(played)||played<now-15*60*1000||played>now+15000)return reply(400,{error:'Track must have a valid artist, title and recent play time.'});
  if(data.test?session!=='TEST-'+new Date(played).toISOString().slice(0,10):played<Date.parse(session))return reply(409,{error:'Track belongs to an earlier session.'});
  const nonce=crypto.randomUUID(),id=crypto.randomUUID();
  await db.prepare('CREATE TABLE IF NOT EXISTS live_auto_events(session TEXT NOT NULL, played_at INTEGER NOT NULL, nonce TEXT NOT NULL, PRIMARY KEY(session,played_at))').run();
  const statements=[
   db.prepare("INSERT OR IGNORE INTO live_auto_events(session,played_at,nonce) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM live_auto_events WHERE session=? AND played_at>=?)").bind(session,played,nonce,session,played),
   db.prepare("UPDATE live_tracks SET closed=1 WHERE session=? AND closed=0 AND NOT (artist=? COLLATE NOCASE AND title=? COLLATE NOCASE) AND EXISTS(SELECT 1 FROM live_auto_events WHERE session=? AND played_at=? AND nonce=?)").bind(session,artist,title,session,played,nonce),
   db.prepare("INSERT INTO live_tracks(id,session,artist,title) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM live_auto_events WHERE session=? AND played_at=? AND nonce=?) AND NOT EXISTS(SELECT 1 FROM live_tracks WHERE session=? AND closed=0)").bind(id,session,artist,title,session,played,nonce,session)
  ];
  const results=await db.batch(statements);return reply(200,{saved:!!results[2].meta.changes,duplicate:!results[0].meta.changes,unchanged:!!results[0].meta.changes&&!results[2].meta.changes,session,test:data.test});
 }
 if(data.action==='set'){
  const artist=clean(data.artist,100),title=clean(data.title,160);
  if(!artist||!title||artist.length>100||title.length>160)return reply(400,{error:'Enter an artist and track title.'});
  const id=crypto.randomUUID();
  await db.batch([db.prepare('UPDATE live_tracks SET closed=1 WHERE session=? AND closed=0').bind(session),db.prepare('INSERT INTO live_tracks (id,session,artist,title) VALUES(?,?,?,?)').bind(id,session,artist,title)]);
  return reply(200,{id,session,test:data.test});
 }
 if(data.action==='close'){
  await db.prepare('UPDATE live_tracks SET closed=1 WHERE session=? AND closed=0').bind(session).run();
  return reply(200,{closed:true});
 }
 if(data.action==='vote'){
  const nickname=clean(data.nickname,40);
  if(!nickname||nickname.length>40||/[\x00-\x1f\x7f]/.test(nickname)||!['love','like','not_for_me'].includes(data.reaction)||typeof data.track_id!=='string'||data.track_id.length!==36)return reply(400,{error:'Enter your check-in nickname and select a reaction.'});
  const key=nickname.toLowerCase();
  const checked=await db.prepare('SELECT 1 AS ok FROM live_checkins WHERE session=? AND nickname_key=?').bind(session,key).first();
  if(!checked)return reply(409,{error:'Check in using this nickname before voting.'});
  const result=await db.prepare("INSERT INTO live_track_votes(track_id,nickname_key,reaction) SELECT id,?,? FROM live_tracks WHERE id=? AND session=? AND closed=0 AND id=(SELECT id FROM live_tracks WHERE session=? ORDER BY started_at DESC,rowid DESC LIMIT 1) ON CONFLICT(track_id,nickname_key) DO UPDATE SET reaction=excluded.reaction,updated_at=CURRENT_TIMESTAMP").bind(key,data.reaction,data.track_id,session,session).run();
  if(!result.meta.changes)return reply(409,{error:'This track is no longer playing. Please try the current track.'});
  return reply(200,{reaction:data.reaction,test:data.test});
 }
 return reply(400,{error:'Unknown action'});
 }catch(e){return reply(503,{error:e.message==='Twitch status unavailable'?e.message:'Reaction service unavailable'});}
}

