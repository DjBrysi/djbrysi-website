import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const read=async p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const strip=s=>s.replace(/^import .*;\n/gm,'').replace(/^export \{.*\};\n/gm,'').replace(/export (const|async function|function)/g,'$1');
const internals=new Function('stream','MAX_BYTES','json','validId',strip(await read('functions/_shared/brysi-player.js'))+';return {metadata,key,setup,play}')(()=>{},90000000,()=>{},()=>true);
const json=(data,status=200)=>Response.json(data,{status});
const shared={...internals,MAX_BYTES:90000000,json,validId:id=>/^[a-f0-9-]{36}$/.test(id)};
function handler(source,extras){const parameters={...shared,...extras};return new Function(...Object.keys(parameters),strip(source)+'; return onRequest')(...Object.values(parameters));}
const pub=await read('functions/api/brysi-player.js'),adm=await read('functions/api/mix-admin/brysi-player.js');
const request=new Request('https://www.djbrysi.co.uk/api/brysi-player?id=12345678-1234-1234-1234-123456789012');
test('metadata whitelist',()=>{assert.deepEqual(internals.metadata(new URL('https://example.com?title=Test&genre=Trance&artwork=logo')),{title:'Test',genre:'Trance',artwork:'logo'});assert.equal(internals.metadata(new URL('https://example.com?title=Test&genre=Trance&artwork=../x')),null);});
test('separate storage namespace',()=>assert.equal(internals.key('abc'),'brysi-mixes/abc.mp3'));
test('public streaming restricted to production and approved row',async()=>{const mock={CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE'))return{run:async()=>{}};assert.match(sql,/approved=1 AND evidence<>''/);return{bind:()=>({first:async()=>null})}}},PIER_CD_AUDIO:{}};assert.equal((await handler(pub,{deployment:()=>null})({request,env:mock})).status,404);assert.equal((await handler(pub,{deployment:()=> 'production'})({request,env:mock})).status,404);});
test('admin fails closed without authentication or storage',async()=>{assert.equal((await handler(adm,{authorized:async()=>false})({request,env:{}})).status,403);assert.equal((await handler(adm,{authorized:async()=>true})({request,env:{}})).status,503);});
test('cross-origin upload denied',async()=>{const post=new Request(request.url,{method:'POST',headers:{Origin:'https://evil.example'}});assert.equal((await handler(adm,{authorized:async()=>true})({request:post,env:{CLUB_DB:{},PIER_CD_AUDIO:{}}})).status,403);});
test('publish requires explicit confirmation and evidence',async()=>{const put=new Request(request.url,{method:'PUT',headers:{Origin:'https://www.djbrysi.co.uk'},body:JSON.stringify({id:'12345678-1234-1234-1234-123456789012',action:'publish'})});const env={CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE'))return{run:async()=>{}};return{bind:()=>({first:async()=>({id:'12345678-1234-1234-1234-123456789012',bytes:10})})}}},PIER_CD_AUDIO:{}};assert.equal((await handler(adm,{authorized:async()=>true})({request:put,env})).status,400);});
