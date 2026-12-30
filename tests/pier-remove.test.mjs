import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
const root=new URL('../',import.meta.url),text=p=>readFile(new URL(p,root),'utf8');
const shared=await import('data:text/javascript;base64,'+Buffer.from(await text('functions/_shared/pier-cds.js')).toString('base64'));
const source=(await text('functions/api/mix-admin/pier-cds.js')).replace(/^import .*;\r?\n/gm,'').replace('export async function','async function');
const admin=auth=>new Function('authorized',...Object.keys(shared),source+';return onRequest')(async()=>auth,...Object.values(shared));
const A='11111111-1111-1111-1111-111111111111',B='22222222-2222-2222-2222-222222222222',url='https://www.djbrysi.co.uk/api/mix-admin/pier-cds';
async function setup(){
 const db=new DatabaseSync(':memory:'),objects=new Set(['pier-covers/x/front']);
 const st=(sql,a=[])=>({bind:(...b)=>st(sql,b),run:async()=>db.prepare(sql).run(...a),first:async()=>db.prepare(sql).get(...a)??null,all:async()=>({results:db.prepare(sql).all(...a)})});
 const env={CLUB_DB:{prepare:sql=>st(sql),batch:async l=>{for(const x of l)await x.run();}},PIER_CD_AUDIO:{delete:async keys=>{if(env.fail)throw Error('offline');for(const k of [].concat(keys))objects.delete(k);}}};
 await shared.setup(env);
 for(const [id,parts] of [[A,2],[B,1]]){db.prepare('INSERT INTO pier_cd_audio(id,dj,volume,disc,bytes) VALUES(?,?,?,?,?)').run(id,'DJ','1','1',parts);for(let i=1;i<=parts;i++){db.prepare('INSERT INTO pier_cd_parts VALUES(?,?,1,1,?)').run(id,i,'');objects.add(shared.partKey(id,i));}}
 const put=(body,auth=true,origin='https://www.djbrysi.co.uk')=>admin(auth)({env,request:new Request(url,{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id:A,action:'remove',confirm:true,...body})})});
 return {db,objects,env,put,ids:()=>db.prepare('SELECT id FROM pier_cd_audio ORDER BY id').all().map(r=>r.id)};
}
test('removal deletes only the chosen copy and keeps artwork',async()=>{
 const s=await setup();assert.equal((await s.put({})).status,200);
 assert.deepEqual(s.ids(),[B]);assert.deepEqual([...s.objects].sort(),['pier-cds/'+B+'/track-1.mp3','pier-covers/x/front']);
 assert.equal(s.db.prepare('SELECT count(*) n FROM pier_cd_parts').get().n,1);assert.equal((await s.put({})).status,404);
});
test('removal needs the owner, the site itself, confirmation and playback disabled',async()=>{
 const s=await setup(),before=s.objects.size;
 assert.equal((await s.put({},false)).status,403);assert.equal((await s.put({},true,'https://other.example')).status,403);
 for(const confirm of [undefined,false,'true'])assert.equal((await s.put({confirm})).status,400);
 s.db.prepare('UPDATE pier_cd_audio SET approved=1 WHERE id=?').run(A);assert.equal((await s.put({})).status,409);
 assert.deepEqual(s.ids(),[A,B]);assert.equal(s.objects.size,before);
});
test('a storage failure leaves the CD listed so removal can be repeated',async()=>{
 const s=await setup();s.env.fail=true;assert.equal((await s.put({})).status,503);assert.deepEqual(s.ids(),[A,B]);
 s.env.fail=false;assert.equal((await s.put({})).status,200);assert.deepEqual(s.ids(),[B]);
});
test('stored series open and close, and a newly stored CD opens its series',async()=>{
 const html=await text('mix-admin/pier-cds.html'),start=html.indexOf("const seriesKey="),code=html.slice(start,html.indexOf('for(const [id,open]',start)),saved=new Map([['brysi-pier-open-series-v1','["Old"]']]);
 const localStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)},PierLibrary={group:rows=>[...new Set(rows.map(r=>r.dj))].map(name=>({name}))};
 const s=new Function('localStorage','PierLibrary',code+';return {openNewSeries,rememberSeries,open:()=>[...openSeries]}')(localStorage,PierLibrary);
 s.openNewSeries([{id:'1',dj:'A'}]);assert.deepEqual(s.open(),['Old']);
 s.openNewSeries([{id:'1',dj:'A'},{id:'2',dj:'B'}]);assert.deepEqual(s.open(),['Old','B']);
 s.rememberSeries('Old',false);s.openNewSeries([{id:'2',dj:'B'}]);assert.deepEqual(JSON.parse(saved.get('brysi-pier-open-series-v1')),['B']);
 assert.ok(html.includes('<button id="open-series">'));assert.ok(html.includes("series=node('details')"));
});
test('the page asks before removing',async()=>{
 const html=await text('mix-admin/pier-cds.html'),start=html.indexOf('async function removeStored('),ask=html.indexOf('if(!confirm(',start),send=html.indexOf("action:'remove'",start);
 assert.ok(start>0&&ask>start&&send>ask);
});
