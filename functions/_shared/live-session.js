import {onRequestGet as twitch} from '../api/twitch-status.js';
// Twitch gives a stream a new started_at when it drops and restarts. A restart soon after the
// stream was last seen live keeps the original session, so check-ins and reactions carry on.
export const RESTART_WINDOW_SECONDS=30*60;
// How long a failed Twitch lookup may rely on the last confirmed live stream.
export const OUTAGE_GRACE_SECONDS=10*60;
const REFRESH_SECONDS=20;

export async function sessionFor(env,test){
 if(test)return 'TEST-'+new Date().toISOString().slice(0,10);
 const db=env.LIVE_DB,now=Math.floor(Date.now()/1000);
 await db.prepare('CREATE TABLE IF NOT EXISTS live_stream_sessions(started_at TEXT PRIMARY KEY,session TEXT NOT NULL,last_seen INTEGER NOT NULL,live INTEGER NOT NULL)').run();
 const response=await twitch({env}).catch(()=>null);
 if(!response?.ok){
  const known=await db.prepare('SELECT session FROM live_stream_sessions WHERE live=1 AND last_seen>=? ORDER BY started_at DESC LIMIT 1').bind(now-OUTAGE_GRACE_SECONDS).first();
  if(known)return known.session;
  throw new Error('Twitch status unavailable');
 }
 const data=await response.json(),started=data.live&&typeof data.started_at==='string'?data.started_at:'';
 if(!started){
  await db.prepare('UPDATE live_stream_sessions SET live=0 WHERE live=1').run();
  return null;
 }
 const find=()=>db.prepare('SELECT session,last_seen,live FROM live_stream_sessions WHERE started_at=?').bind(started).first();
 let row=await find();
 if(!row){
  const startedSeconds=Math.floor(Date.parse(started)/1000)||now;
  // One statement, so simultaneous viewers cannot create different sessions for one stream.
  await db.prepare('INSERT OR IGNORE INTO live_stream_sessions(started_at,session,last_seen,live) SELECT ?,COALESCE((SELECT session FROM live_stream_sessions WHERE started_at<? AND last_seen>=? ORDER BY started_at DESC LIMIT 1),?),?,1')
   .bind(started,started,startedSeconds-RESTART_WINDOW_SECONDS,started,now).run();
  row=await find();
 }else if(!row.live||row.last_seen<now-REFRESH_SECONDS){
  await db.prepare('UPDATE live_stream_sessions SET last_seen=?,live=1 WHERE started_at=?').bind(now,started).run();
 }
 return row.session;
}
