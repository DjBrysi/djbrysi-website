import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequest} from '../functions/api/live-viewer.js';
import {onRequest as privateCheckin} from '../functions/api/live-checkin.js';
import {onRequest as privateReactions} from '../functions/api/live-reactions.js';
const origin='https://release-live-experience.djbrysi-website.pages.dev';
function dbAdapter(){
 const sqlite=new DatabaseSync(':memory:');
 const db={prepare(sql){let args=[];return {bind(...values){args=values;return this},async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}}}},async batch(stmts){sqlite.exec('BEGIN');try{const results=[];for(const stmt of stmts)results.push(await stmt.run());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 return db;
}
test('public sessions, privacy, duplicate names, vote changes, rate limits and release gate',async()=>{
 const env={LIVE_DB:dbAdapter(),BRYSI_LIVE_PREVIEW_ENABLED:'1',BRYSI_LIVE_RATE_SECRET:'x'.repeat(32)};
 const get=(cookie='',url=origin)=>onRequest({env,request:new Request(url+'/api/live-viewer',{headers:{Cookie:cookie}})});
 const post=(data,cookie='',ip='192.0.2.1',source=origin)=>onRequest({env,request:new Request(origin+'/api/live-viewer',{method:'POST',headers:{Origin:source,'Content-Type':'application/json','CF-Connecting-IP':ip,Cookie:cookie},body:JSON.stringify(data)})});
 assert.equal((await get('', 'https://www.djbrysi.co.uk')).status,404);
 const isolated=env.LIVE_DB;delete env.LIVE_DB;env.DB=dbAdapter();assert.equal((await get()).status,404);env.LIVE_DB=isolated;
 const initial=await get();assert.equal(initial.status,200);assert.deepEqual(await initial.json(),{test:true,live:true,checkedIn:false,current:null,reaction:null});
 assert.equal((await post({action:'checkin',nickname:'Bryan'},'', '192.0.2.1','https://other.example')).status,403);
 const checked=await post({action:'checkin',nickname:'Bryan'});assert.equal(checked.status,200);
 const c=checked.headers.get('Set-Cookie');assert.match(c,/HttpOnly/);assert.match(c,/SameSite=Strict/);
 const sessionCookie=c.split(';')[0];
 assert.equal((await post({action:'checkin',nickname:'BRYAN'},'','192.0.2.2')).status,409);
 assert.equal((await post({action:'checkin',nickname:'Other'},sessionCookie)).status,200);
 const session='TEST-'+new Date().toISOString().slice(0,10),id=crypto.randomUUID();
 await env.LIVE_DB.prepare('INSERT INTO live_tracks(id,session,artist,title) VALUES(?,?,?,?)').bind(id,session,'Artist','Title').run();
 const vote={action:'vote',track_id:id,reaction:'love',nickname:'Bryan'};
 assert.equal((await post(vote,'','192.0.2.2')).status,401);
 assert.equal((await post(vote,sessionCookie)).status,200);
 assert.equal((await post({...vote,reaction:'like'},sessionCookie)).status,200);
 const publicState=await (await get(sessionCookie)).json();assert.equal(publicState.reaction,'like');assert.equal(publicState.checkedIn,true);assert.deepEqual(Object.keys(publicState.current).sort(),['artist','id','title']);assert.equal(JSON.stringify(publicState).includes('Bryan'),false);
 await env.LIVE_DB.prepare('UPDATE live_tracks SET closed=1 WHERE id=?').bind(id).run();
 assert.equal((await post(vote,sessionCookie)).status,409);
 for(let i=0;i<15;i++)assert.equal((await post({action:'checkin',nickname:'Limited'},'', '192.0.2.3')).status,i===0?200:409);
 assert.equal((await post({action:'checkin',nickname:'Limited'},'', '192.0.2.3')).status,429);
 assert.equal((await privateCheckin({env,request:new Request(origin+'/api/live-checkin')})).status,403);
 assert.equal((await privateReactions({env,request:new Request(origin+'/api/live-reactions?details=1')})).status,403);
});

test('production requires explicit activation; public clients cannot request test mode',async()=>{
 const prod='https://www.djbrysi.co.uk', db=dbAdapter(), env={LIVE_DB:db,BRYSI_DEPLOYMENT:'production',BRYSI_LIVE_RATE_SECRET:'x'.repeat(32),TWITCH_CLIENT_ID:'mock',TWITCH_CLIENT_SECRET:'mock'};
 const call=()=>onRequest({env,request:new Request(prod+'/api/live-viewer?test=1')});
 assert.equal((await call()).status,404);
 env.BRYSI_RELEASE_ENABLED='1';
 const original=globalThis.fetch;
 globalThis.fetch=async url=>String(url).includes('oauth2/token')?Response.json({access_token:'mock',expires_in:3600}):Response.json({data:[]});
 try{const response=await call();assert.equal(response.status,200);const body=await response.json();assert.equal(body.test,false);assert.equal(body.live,false);
 const post=await onRequest({env,request:new Request(prod+'/api/live-viewer',{method:'POST',headers:{Origin:prod,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({action:'checkin',nickname:'Test',test:true})})});assert.equal(post.status,409);
 }finally{globalThis.fetch=original}
});
