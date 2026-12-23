import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequest} from '../functions/api/live-viewer.js';
import {sessionFor,RESTART_WINDOW_SECONDS,OUTAGE_GRACE_SECONDS} from '../functions/_shared/live-session.js';
const origin='https://www.djbrysi.co.uk';
function dbAdapter(){
 const sqlite=new DatabaseSync(':memory:');
 return {sqlite,prepare(sql){let args=[];return {bind(...values){args=values;return this},async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}}}},async batch(stmts){const results=[];for(const stmt of stmts)results.push(await stmt.run());return results}};
}
// A controllable clock and Twitch. Every step moves past the 45-second Twitch status cache.
let clock=Date.parse('2027-01-01T20:00:00Z');
const realNow=Date.now,realFetch=globalThis.fetch,realError=console.error;
async function world(run){
 const w={stream:null,down:false,db:dbAdapter(),
  start(){clock+=60000;w.stream=new Date(clock).toISOString().replace('.000','');return w.stream},
  wait(seconds){clock+=seconds*1000}};
 w.env={LIVE_DB:w.db,BRYSI_DEPLOYMENT:'production',BRYSI_RELEASE_ENABLED:'1',BRYSI_LIVE_RATE_SECRET:'x'.repeat(32),TWITCH_CLIENT_ID:'mock',TWITCH_CLIENT_SECRET:'mock'};
 w.call=async(data,cookie='')=>{const r=await onRequest({env:w.env,request:new Request(origin+'/api/live-viewer',data?{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',Cookie:cookie},body:JSON.stringify(data)}:{headers:{Cookie:cookie}})});return {status:r.status,cookie:r.headers.get('Set-Cookie')?.split(';')[0],...await r.json()}};
 clock+=86400000;Date.now=()=>clock;console.error=()=>{};
 globalThis.fetch=async url=>String(url).includes('oauth2/token')?Response.json({access_token:'mock',expires_in:3600}):w.down?new Response('',{status:500}):Response.json({data:w.stream?[{started_at:w.stream,title:'Live',game_name:'Music',viewer_count:1}]:[]});
 try{await run(w)}finally{Date.now=realNow;globalThis.fetch=realFetch;console.error=realError}
}
test('a stream that drops and restarts keeps check-ins, track and reaction as one set',()=>world(async w=>{
 const first=w.start(),{cookie}=await w.call({action:'checkin',nickname:'Dave'}),id=crypto.randomUUID();
 w.db.sqlite.prepare('INSERT INTO live_tracks(id,session,artist,title) VALUES(?,?,?,?)').run(id,first,'Artist','Title');
 assert.equal((await w.call({action:'vote',track_id:id,reaction:'love'},cookie)).status,200);
 w.stream=null;w.wait(60);assert.equal((await w.call(null,cookie)).live,false);
 w.wait(300);assert.notEqual(w.start(),first);
 const back=await w.call(null,cookie);assert.equal(back.checkedIn,true);assert.equal(back.current.id,id);assert.equal(back.reaction,'love');
 assert.equal((await w.call({action:'checkin',nickname:'Dave'},cookie)).duplicate,true);
 // A second drop still belongs to the first session.
 w.stream=null;w.wait(60);await w.call();w.start();assert.equal((await w.call(null,cookie)).checkedIn,true);
 assert.equal(w.db.sqlite.prepare('SELECT COUNT(DISTINCT session) n FROM live_checkins').get().n,1);
}));
test('a stream started after the restart window is a new set',()=>world(async w=>{
 w.start();const {cookie}=await w.call({action:'checkin',nickname:'Dave'});
 w.stream=null;w.wait(60);await w.call();w.wait(RESTART_WINDOW_SECONDS+60);const next=w.start();
 assert.equal((await w.call(null,cookie)).checkedIn,false);assert.equal(await sessionFor(w.env,false),next);
}));
test('a long stream stays one session while it is being watched, then survives a drop',()=>world(async w=>{
 const first=w.start();await w.call();
 for(let i=0;i<8;i++){w.wait(1200);await w.call()}
 w.stream=null;w.wait(60);await w.call();w.start();assert.equal(await sessionFor(w.env,false),first);
}));
test('a short Twitch failure keeps the live panel working, a long one does not',()=>world(async w=>{
 w.start();const {cookie}=await w.call({action:'checkin',nickname:'Dave'});
 w.down=true;w.wait(120);const during=await w.call(null,cookie);assert.equal(during.status,200);assert.equal(during.live,true);assert.equal(during.checkedIn,true);
 w.wait(OUTAGE_GRACE_SECONDS);assert.equal((await w.call(null,cookie)).status,503);
 w.down=false;assert.equal((await w.call(null,cookie)).checkedIn,true);
}));
test('a Twitch failure never revives a stream already confirmed as ended',()=>world(async w=>{
 w.start();await w.call();w.stream=null;w.wait(60);assert.equal((await w.call()).live,false);
 w.down=true;w.wait(60);assert.equal((await w.call({action:'checkin',nickname:'Late'})).status,503);
}));
