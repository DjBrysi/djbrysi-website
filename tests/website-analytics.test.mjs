import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {reportingWindow,websiteReport,onRequestGet} from '../functions/api/mix-admin/website-analytics.js';
const now=new Date('2026-12-28T16:00:00Z');
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE brysi_views(day TEXT PRIMARY KEY,n INTEGER); CREATE TABLE members(status TEXT,created_at TEXT); CREATE TABLE mix_requests(created_at TEXT); CREATE TABLE club_sessions(email TEXT,created INTEGER);");
 sql.exec("INSERT INTO brysi_views VALUES('2026-12-21',9),('2026-12-22',3),('2026-12-28',5),('2026-12-29',100); INSERT INTO members VALUES('Active','2026-12-22T00:00:00Z'),('Active','2026-12-21T23:59:59Z'),('Invited','2026-12-28T08:00:00Z'); INSERT INTO mix_requests VALUES('2026-12-22T00:00:00Z'),('2026-12-29T00:00:00Z');");
 const put=sql.prepare('INSERT INTO club_sessions VALUES(?,?)');for(const [email,day] of [['a','2026-12-22'],['a','2026-12-28'],['b','2026-12-28'],['c','2026-12-21'],['d','2026-12-29']])put.run(email,Date.parse(day)/1000);
 const db={prepare(q){const stmt=sql.prepare(q);const ops=(params)=>({all:async()=>({results:stmt.all(...params)}),first:async()=>stmt.get(...params)});return {...ops([]),bind:(...args)=>ops(args)}}};
 return {db,sql};
}
test('UTC calendar range includes today and handles month boundaries',()=>{
 for(const [period,start] of [['7','2026-12-22'],['30','2026-11-29'],['90','2026-09-30']]){
  const w=reportingWindow(period,now);assert.equal(w.start,start);assert.equal(w.end,'2026-12-28');assert.equal(w.next,'2026-12-29');
 }
});
test('report uses existing recorded rows and bounded UTC filters; active members are a current total',async()=>{
 const {db,sql}=fixture();try{
 const d=await websiteReport(db,'7',now);
 assert.equal(d.homepageLoads,8);assert.deepEqual(d.daily.map(r=>r.day),['2026-12-22','2026-12-28']);assert.equal(d.members,2);assert.equal(d.joined,2);assert.equal(d.mixes,1);assert.equal(d.sessions,3);assert.equal(d.listeners,2);
 assert.equal((await websiteReport(db,'30',now)).homepageLoads,17);
 assert.equal((await websiteReport(db,'90',now)).homepageLoads,17);
 assert.equal((await websiteReport(db,'7',new Date('2027-02-01T12:00:00Z'))).homepageLoads,null);
 }finally{sql.close()}
});
test('isolates a missing data source and never invents counts',async()=>{
 const {db,sql}=fixture();try{sql.exec('DROP TABLE brysi_views');const d=await websiteReport(db,'7',now);assert.equal(d.daily,null);assert.equal(d.homepageLoads,null);assert.equal(d.members,2)}finally{sql.close()}
});
test('unauthenticated request cannot read any database records',async()=>{
 let read=false;const r=await onRequestGet({request:new Request('https://www.djbrysi.co.uk/api/mix-admin/website-analytics'),env:{CLUB_DB:{prepare(){read=true;throw Error('unexpected read')}}}});
 assert.equal(r.status,403);assert.equal(read,false);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
});
test('protected route and overview links are preserved; no public analytics endpoint',()=>{
 const html=readFileSync(new URL('../soundcloud-analytics.html',import.meta.url),'utf8');
 const script=readFileSync(new URL('../website-analytics.js',import.meta.url),'utf8');
 const middleware=readFileSync(new URL('../functions/_middleware.js',import.meta.url),'utf8');
 assert.match(middleware,/mix-admin\(\?:\\\/\|\$\)/);
 for(const id of ['performance-dashboard','pd-website-source','fan-dashboard','track-insights','set-history','mix-performance'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/noindex,nofollow/);assert.match(html,/https:\/\/dash\.cloudflare\.com\//);assert.match(script,/\/api\/mix-admin\/website-analytics\?period=/);
 assert.doesNotMatch(script,/innerHTML/);
});

test('website browser script renders actual fixture values and ignores stale responses',async()=>{
 const {runInNewContext}=await import('node:vm');
 class Node {
  constructor(tag){this.tag=tag;this.textContent='';this.children=[];this.style={};this.events={};this.classList={add(){}};}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
  addEventListener(name,fn){this.events[name]=fn}
 }
 const nodes=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Node(id));return nodes.get(id)};
 get('wa-period').value='7';
 const bridge={data:{},publish(k,v){this.data[k]=v}};
 const pending=[];
 const ctx={document:{getElementById:get,createElement:tag=>new Node(tag),dispatchEvent(){}},window:{brysiPerformance:bridge},Event:class{},fetch:url=>new Promise(resolve=>pending.push({url,resolve}))};
 runInNewContext(readFileSync(new URL('../website-analytics.js',import.meta.url),'utf8'),ctx);
 const result=(period,start)=>({period,start,end:'2026-12-28',updated:'2026-12-28T12:00:00Z',homepageLoads:5,daily:[{day:start,n:5}],members:2,joined:1,mixes:0,sessions:1,listeners:1});
 const respond=(i,data,status=200)=>pending[i].resolve({ok:status===200,json:async()=>data});
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 assert.match(pending[0].url,/period=7$/);
 get('wa-period').value='30';get('wa-period').events.change();assert.match(pending[1].url,/period=30$/);
 respond(1,result(30,'2026-11-29'));await tick();
 assert.equal(bridge.data.website.period,30);assert.equal(get('website').children.length,6);assert.equal(get('wa-rows').children.length,30);assert.match(get('wa-coverage').textContent,/1 of 30/);
 respond(0,result(7,'2026-12-22'));await tick();assert.equal(bridge.data.website.period,30);
 get('wa-refresh').events.click();respond(2,{},503);await tick();
 assert.equal(bridge.data.website,null);assert.equal(get('website').children.length,0);assert.match(get('website-status').textContent,/unavailable/);
 get('wa-period').value='90';get('wa-period').events.change();respond(3,result(90,'2026-09-30'));await tick();assert.equal(get('wa-rows').children.length,90);assert.equal(bridge.data.website.period,90);
});
