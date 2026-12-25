import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8'),strip=s=>s.replace(/^import .*;\n/gm,'').replace(/^export \{.*\};\n/gm,'').replace(/export (const|async function|function)/g,'$1');
const json=(d,status=200)=>Response.json(d,{status}),validId=id=>/^[a-f0-9-]{36}$/.test(id);
const src=strip(await read('functions/_shared/brysi-player.js')),names=[...src.matchAll(/^(?:const|async function|function) (\w+)/gm)].map(m=>m[1]).filter(n=>n!=='SINGLE_MAX_BYTES');
const shared=new Function('stream','SINGLE_MAX_BYTES','json','validId',src+';return {json,validId,'+names+'}')(()=>{},9e7,json,validId);
const load=allowed=>{const p={...shared,SINGLE_MAX_BYTES:9e7,authorized:async()=>allowed,setupTracklists:async()=>{},withTracks:x=>x,validateTracks:x=>x};return new Function(...Object.keys(p),strip(adminSource)+';return onRequest')(...Object.values(p));};
const adminSource=await read('functions/api/mix-admin/brysi-player.js'),A='12345678-1234-1234-1234-123456789012',B='12345678-1234-1234-1234-123456789013',origin='https://www.djbrysi.co.uk';
const tables=['brysi_mixes','brysi_mix_tracklists','brysi_tracklist_history','brysi_back_covers','brysi_recording_types'];
function site({approved=0,failFiles=false}={}){
 const files=new Set(),db=Object.fromEntries(tables.map(t=>[t,new Set([A,B])]));
 for(const id of [A,B])for(const k of ['brysi-mixes/'+id+'.mp3','brysi-waveforms/'+id+'.json','brysi-artwork/'+id,'brysi-artwork/'+id+'/back','brysi-artwork-small/'+id,'brysi-artwork-small/'+id+'/back','brysi-artwork-previous/'+id+'/front/1','brysi-artwork-previous/'+id+'/back/2','brysi-artwork-previous/'+id+'/back/3'])files.add(k);
 const env={CLUB_DB:{batch:async all=>{for(const s of all)await s.run();},prepare:sql=>({run:async()=>{},bind:id=>({first:async()=>db.brysi_mixes.has(id)?{id,bytes:1,title:'My Mix',approved}:null,run:async()=>{const t=/^DELETE FROM (\w+) WHERE id=\?$/.exec(sql)[1];db[t].delete(id);}})})},
 PIER_CD_AUDIO:{list:async({prefix})=>{const hit=[...files].filter(k=>k.startsWith(prefix));return {objects:hit.slice(0,2).map(key=>({key})),truncated:hit.length>2};},delete:async ks=>{if(failFiles)throw Error('storage');for(const k of [ks].flat())files.delete(k);}}};
 const send=(body,{allowed=true,from=origin}={})=>load(allowed)({env,request:new Request(origin+'/api/mix-admin/brysi-player',{method:'PUT',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify({id:A,action:'delete',title:'My Mix',confirm:true,...body})})});
 return {files,db,send,untouched:()=>files.size===18&&tables.every(t=>db[t].size===2)};
}
test('deleting removes everything for that recording and nothing for any other',async()=>{
 const s=site(),r=await s.send();assert.equal(r.status,200);assert.deepEqual([...s.files].filter(k=>k.includes(A)),[]);assert.equal(s.files.size,9);for(const t of tables)assert.deepEqual([...s.db[t]],[B],t);
});
test('a published, unconfirmed or mismatched delete changes nothing',async()=>{
 let s=site({approved:1});assert.equal((await s.send()).status,409);assert.ok(s.untouched());
 for(const body of [{confirm:false},{confirm:'yes'},{title:'Other'},{title:undefined}]){s=site();assert.equal((await s.send(body)).status,400);assert.ok(s.untouched());}
 s=site();assert.equal((await s.send({id:'12345678-1234-1234-1234-123456789099'})).status,404);assert.ok(s.untouched());
});
test('only the signed-in owner on this site can delete',async()=>{
 const s=site();assert.equal((await s.send({},{allowed:false})).status,403);assert.equal((await s.send({},{from:'https://evil.example'})).status,403);assert.ok(s.untouched());
});
test('if storage fails the recording stays listed so it can be tried again',async()=>{const s=site({failFiles:true});assert.equal((await s.send()).status,503);assert.ok(s.db.brysi_mixes.has(A));});
