import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {onRequest} from '../functions/join.js';
const origin='https://www.djbrysi.co.uk';
const hash=value=>createHash('sha256').update(value).digest('hex');
function dbHarness(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../.github/CLUB-PRODUCTION-SCHEMA.sql',import.meta.url),'utf8'));
 const db={prepare(sql){let args=[];return {bind(...values){args=values;return this},async first(){return sqlite.prepare(sql).get(...args)||null},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}},async batchResult(){return /^\s*SELECT\b/i.test(sql)?{results:sqlite.prepare(sql).all(...args)}:this.run()}}},async batch(stmts){sqlite.exec('BEGIN');try{const results=[];for(const s of stmts)results.push(await s.batchResult());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 return {db,sqlite};
}
test('invitation code can be verified once after reloading, with approval and recipient checks intact', async()=>{
 const {db,sqlite}=dbHarness();
 const env={BRYSI_DEPLOYMENT:'production',BRYSI_RELEASE_ENABLED:'1',CLUB_DB:db,RESEND_API_KEY:'fixture'};
 const invite=(token,approval=0,expiry='+48 hours')=>sqlite.prepare("INSERT INTO member_invites(digest,approval,expires) VALUES(?,?,datetime('now',?))").run(hash(token),approval,expiry);
 const call=(data,requestOrigin=origin)=>onRequest({env,request:new Request(origin+'/join',{method:'POST',headers:{Origin:requestOrigin,'Content-Type':'application/json'},body:JSON.stringify(data)})});
 const original=globalThis.fetch;let pin;let sends=0;
 globalThis.fetch=async(url,opts)=>{assert.equal(url,'https://api.resend.com/emails');sends++;pin=JSON.parse(opts.body).text.match(/\b\d{6}\b/)[0];return Response.json({id:'fixture'})};
 try{
  const token='a'.repeat(64),email='active@example.test',name='Active Test';invite(token);
  const details={token,email,name};
  assert.equal((await call({...details,action:'send'},'https://example.test')).status,403);
  assert.equal((await call({...details,action:'send'})).status,200);
  assert.equal((await call({...details,action:'send'})).status,429);
  assert.equal(sends,1);
  assert.equal((await call({...details,name:'Changed name',action:'verify',code:pin})).status,400);
  assert.equal((await call({...details,email:'other@example.test',action:'verify',code:pin})).status,400);
  const verified=await call({...details,action:'verify',code:pin});
  assert.equal(verified.status,200);assert.deepEqual(await verified.json(),{pending:false});
  assert.equal(sqlite.prepare('SELECT status FROM members WHERE email=?').get(email).status,'Active');
  assert.equal((await call({...details,action:'verify',code:pin})).status,409);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM member_audit WHERE email=?').get(email).n,1);
  const pendingToken='b'.repeat(64),pendingEmail='pending@example.test';invite(pendingToken,1);
  const pendingDetails={token:pendingToken,email:pendingEmail,name:'Pending Test'};
  assert.equal((await call({...pendingDetails,action:'send'})).status,200);
  const pending=await call({...pendingDetails,action:'verify',code:pin});
  assert.equal(pending.status,200);assert.deepEqual(await pending.json(),{pending:true});
  assert.equal(sqlite.prepare('SELECT status FROM members WHERE email=?').get(pendingEmail).status,'Invited');
  const expiredToken='c'.repeat(64);invite(expiredToken,0,'-1 hour');
  assert.equal((await call({token:expiredToken,email:'expired@example.test',name:'Expired',action:'send'})).status,409);
  const revokedToken='d'.repeat(64);invite(revokedToken);
  sqlite.prepare('UPDATE member_invites SET revoked=CURRENT_TIMESTAMP WHERE digest=?').run(hash(revokedToken));
  assert.equal((await call({token:revokedToken,email:'revoked@example.test',name:'Revoked',action:'send'})).status,409);
  assert.equal(sends,2);
 }finally{globalThis.fetch=original;sqlite.close()}
});
