import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {clubEnabled,onRequest} from '../functions/_middleware.js';
import {deployment} from '../functions/_shared/deployment.js';
const production='https://www.djbrysi.co.uk';
const preview='https://release-club-brysi.djbrysi-website.pages.dev';
const req=(origin,path='/members')=>new Request(origin+path);
const env={BRYSI_DEPLOYMENT:'production',BRYSI_RELEASE_ENABLED:'1',BRYSI_CLUB_RELEASE_ENABLED:'1',BRYSI_CLUB_RATE_SECRET:'x'.repeat(32),CLUB_DB:{}};
test('club requires a separate flag, secret, binding, and exact origin',()=>{
 assert.equal(clubEnabled(req(production),env),true);
 for(const key of ['BRYSI_CLUB_RELEASE_ENABLED','BRYSI_CLUB_RATE_SECRET','CLUB_DB']){const copy={...env};delete copy[key];assert.equal(clubEnabled(req(production),copy),false);}
 assert.equal(clubEnabled(req('https://djbrysi.co.uk'),env),false);
 assert.equal(clubEnabled(req(preview),env),false);
 assert.equal(clubEnabled(req(preview),{...env,BRYSI_DEPLOYMENT:'preview',BRYSI_CLUB_PREVIEW_ENABLED:'1'}),true);
});
test('disabled Club does not disable previously released listener API',async()=>{
 const inactive={...env,BRYSI_CLUB_RELEASE_ENABLED:'0'};
 assert.equal(deployment(req(production),inactive),'production');
 const next=()=>new Response('existing route');
 assert.equal(await (await onRequest({request:req(production,'/api/live-viewer'),env:inactive,next})).text(),'existing route');
 for(const p of ['/members','/join','/build-your-mix','/pier-archive','/api/members/login','/api/mix-admin','/mix-admin.html','/soundcloud-analytics','/api/pier-matches'])assert.equal((await onRequest({request:req(production,p),env:inactive,next})).status,404,p);
});
test('anonymous visitors are blocked from private pages and endpoints',async()=>{
 const next=()=>new Response('private data');
 for(const p of ['/mix-admin','/mix-admin.html','/mix-admin-match','/api/mix-admin','/api/mix-admin/matches','/api/soundcloud-analytics','/soundcloud-analytics.html'])assert.equal((await onRequest({request:req(production,p),env,next})).status,403,p);
 assert.equal((await onRequest({request:req(production,'/api/pier-matches'),env,next:()=>new Response('public matches')})).status,200);
});
test('fresh schema is valid and bootstraps only owner, no requests or test members',()=>{
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../.github/CLUB-PRODUCTION-SCHEMA.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../.github/CLUB-PRODUCTION-SCHEMA.sql',import.meta.url),'utf8'));
 assert.equal(db.prepare('select count(*) n from members').get().n,1);
 assert.equal(db.prepare('select count(*) n from mix_requests').get().n,0);
 assert.equal(db.prepare('select count(*) n from member_invites').get().n,0);
});
import {onRequestPost as login} from '../functions/api/members/login.js';
import {onRequest as memberGuard} from '../functions/api/members/_middleware.js';
import {onRequestPost as submit} from '../functions/api/members/submit.js';
import {onRequest as notifications} from '../functions/api/members/notifications.js';
function dbAdapter(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../.github/CLUB-PRODUCTION-SCHEMA.sql',import.meta.url),'utf8'));
 const db={prepare(sql){let args=[];return {bind(...values){args=values;return this},async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}}}},async batch(stmts){sqlite.exec('BEGIN');try{const results=[];for(const stmt of stmts)results.push(await stmt.run());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 return db;
}
test('member sign-in, isolated request, notification and suspension (mock email only)',async()=>{
 const email='member@example.test',db=dbAdapter(),tracks=Array.from({length:15},(_,i)=>({id:String(i+1),artist:'Artist',title:'Track '+i,categories:[]}));
 const e={...env,CLUB_DB:db,RESEND_API_KEY:'test',ASSETS:{fetch:async()=>Response.json(tracks)}};
 await db.prepare("INSERT INTO members(email,display_name,status) VALUES(?,?,'Active')").bind(email,'Member').run();
 const post=(p,data,cookie='')=>new Request(production+p,{method:'POST',headers:{Origin:production,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(data)});
 let pin,emails=0;const fetchOriginal=globalThis.fetch;globalThis.fetch=async(url,opts)=>{emails++;const body=JSON.parse(opts.body);assert.deepEqual(body.to,[email]);pin=body.text.match(/\b\d{6}\b/)[0];assert.ok(body.html.includes('https://www.djbrysi.co.uk/brysi-logo.png'));assert.ok(body.html.includes('https://www.djbrysi.co.uk/brysi-graffiti-v4.png'));assert.ok(body.html.includes('>'+pin+'</div>'));assert.ok(body.html.includes('Expires in 10 minutes.'));return Response.json({id:'mock'})};
 try{
 const send=await login({request:post('/api/members/login',{action:'send',email}),env:e});assert.equal(send.status,200);const {nonce}=await send.json();
 const verify=await login({request:post('/api/members/login',{action:'verify',email,nonce,code:pin}),env:e});assert.equal(verify.status,200);const token=verify.headers.get('set-cookie').split(';')[0];assert.match(verify.headers.get('set-cookie'),/Secure; HttpOnly/);
 const data={};const response=await memberGuard({request:post('/api/members/submit',{listener_name:'Member',email:'ignored@example.test',mix_name:'Test mix',dedication:'',additional_tracks:'',mixing_order:'brysi',tracks},token),env:e,data,next:()=>submit({request:post('/api/members/submit',{listener_name:'Member',email:'ignored@example.test',mix_name:'Test mix',dedication:'',additional_tracks:'',mixing_order:'brysi',tracks},token),env:e,data})});assert.equal(response.status,201);assert.equal((await response.json()).mode,'in-app');assert.equal(emails,1);
 const entry=await db.prepare('SELECT email FROM mix_requests').first();assert.equal(entry.email,email);
 const inbox=await notifications({request:req(production,'/api/members/notifications'),env:e,data:{clubEmail:email}});assert.equal(inbox.status,200);const d=await inbox.json();assert.equal(d.notifications[0].title,'Mix request received');assert.equal(d.unavailable.length,0);
 const anon=await memberGuard({request:req(production,'/api/members'),env:e,data:{},next:()=>new Response('private')});assert.equal(anon.status,401);
 await db.prepare("UPDATE members SET status='Suspended' WHERE email=?").bind(email).run();
 assert.equal((await memberGuard({request:new Request(production+'/api/members',{headers:{Cookie:token}}),env:e,data:{},next:()=>new Response('private')})).status,401);
 }finally{globalThis.fetch=fetchOriginal}
});
