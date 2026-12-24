import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const strip=s=>s.replace(/^import .*;\n/gm,'').replace(/^export \{.*\};\n/gm,'').replace(/export (const|async function|function)/g,'$1');
const json=(data,status=200)=>Response.json(data,{status}),validId=id=>/^[a-f0-9-]{36}$/.test(id);
const names=['setup','json','validId','play','setupRecordingTypes','setupBackCovers','getArtwork','getWaveform','artworkKey','smallArtworkKey','imageType','storeSmallArtwork','SMALL_MAX_BYTES'];
const shared=new Function('stream','SINGLE_MAX_BYTES','json','validId',strip(await read('functions/_shared/brysi-player.js'))+';return {'+names+'}')(()=>new Response('audio'),9e7,json,validId);
const load=async(path,extras)=>{const p={...shared,...extras};return new Function(...Object.keys(p),strip(await read(path))+';return onRequest')(...Object.values(p));};
const pub=await load('functions/api/brysi-player.js',{deployment:()=>'production'}),adm=await load('functions/api/mix-admin/brysi-player.js',{authorized:async()=>true});
const id='12345678-1234-1234-1234-123456789012',origin='https://www.djbrysi.co.uk';
const jpeg=(size,fill)=>{const b=new Uint8Array(size).fill(fill);b.set([255,216,255]);b.set([255,217],size-2);return b;};
function setup({approved=true,back=true}={}){
 let version=0;const store=new Map(),deleted=[];
 const env={CLUB_DB:{prepare:sql=>({run:async()=>{},bind:()=>({run:async()=>{},first:async()=>sql.includes('approved=1')&&!approved?null:sql.includes('brysi_back_covers')&&!back?null:{id,bytes:10,artwork:'custom'}})})},
 PIER_CD_AUDIO:{put:async(k,bytes,o)=>{const etag='v'+ ++version;store.set(k,{body:bytes,size:bytes.byteLength,etag,httpEtag:'"'+etag+'"',...o});},get:async k=>store.get(k)||null,head:async k=>store.get(k)||null,delete:async k=>{deleted.push(k);store.delete(k);}}};
 const upload=(bytes,query='')=>adm({env,request:new Request(origin+'/api/mix-admin/brysi-player?action=artwork&id='+id+query,{method:'POST',headers:{Origin:origin,'Content-Length':String(bytes.length)},body:bytes})});
 const get=(query,headers={},handler=pub)=>handler({env,request:new Request(origin+'/api/brysi-player?id='+id+query,{headers})});
 return {store,deleted,upload,get};
}
const size=async r=>(await r.arrayBuffer()).byteLength;
test('small copy is served for display and the original stays untouched',async()=>{
 for(const [side,name] of [['front','1'],['back','back']]){
  const s=setup(),original=jpeg(5000,1);assert.equal((await s.upload(original,'&side='+side)).status,200);assert.equal((await s.upload(jpeg(200,2),'&size=small&side='+side)).status,200);
  const small=await s.get('&artwork='+name+'&size=small');assert.equal(small.headers.get('X-Artwork-Size'),'small');assert.equal(await size(small),200);
  assert.deepEqual(new Uint8Array(await (await s.get('&artwork='+name)).arrayBuffer()),original);
 }
});
test('missing or outdated small copy falls back to the current original',async()=>{
 const s=setup();await s.upload(jpeg(5000,1));let r=await s.get('&artwork=1&size=small');assert.equal(await size(r),5000);assert.equal(r.headers.get('Cache-Control'),'private, no-cache');
 await s.upload(jpeg(200,2),'&size=small');await s.upload(jpeg(6000,3));r=await s.get('&artwork=1&size=small');assert.equal(await size(r),6000);assert.equal(r.headers.get('X-Artwork-Size'),'original');assert.deepEqual(s.deleted,[]);
});
test('unpublished recordings and unlisted back covers stay hidden at every size',async()=>{
 const s=setup({approved:false});await s.upload(jpeg(5000,1));await s.upload(jpeg(200,2),'&size=small');for(const q of ['&artwork=1','&artwork=1&size=small','&artwork=back&size=small'])assert.equal((await s.get(q,{'If-None-Match':'"v1", "v2"'})).status,404);
 const unlisted=setup({back:false});await unlisted.upload(jpeg(5000,1),'&side=back');assert.equal((await unlisted.get('&artwork=back&size=small')).status,404);
});
test('public artwork is cached only by the browser and revalidates; admin artwork is never cached',async()=>{
 const s=setup();await s.upload(jpeg(5000,1));await s.upload(jpeg(200,2),'&size=small');const r=await s.get('&artwork=1&size=small');assert.equal(r.headers.get('Cache-Control'),'private, max-age=3600');
 const again=await s.get('&artwork=1&size=small',{'If-None-Match':'W/'+r.headers.get('ETag')});assert.equal(again.status,304);assert.equal(await size(again),0);
 const admin=await s.get('&artwork=1&size=small',{},adm);assert.equal(admin.headers.get('Cache-Control'),'no-store');assert.equal(admin.headers.get('X-Artwork-Size'),'small');
});
test('small copies need an original, a real image and a modest size',async()=>{
 const s=setup();assert.equal((await s.upload(jpeg(200,1),'&size=small')).status,409);await s.upload(jpeg(5000,1));assert.equal((await s.upload(jpeg(600001,1),'&size=small')).status,413);assert.equal((await s.upload(new Uint8Array(200),'&size=small')).status,415);assert.equal(s.store.size,1);
});
test('a brief storage error is retried once, and tables are not recreated for every cover',async()=>{
 const s=setup();await s.upload(jpeg(200,2),'&side=back');let creates=0,failures=1;
 const env={PIER_CD_AUDIO:{get:async k=>s.store.get(k)||null},CLUB_DB:{prepare:sql=>({run:async()=>{creates++;},bind:()=>({first:async()=>{if(failures-->0)throw Error('busy');return {id,bytes:10,artwork:'custom'};}})})}};
 const get=()=>pub({env,request:new Request(origin+'/api/brysi-player?id='+id+'&artwork=back')});
 assert.equal((await get()).status,200);assert.equal((await get()).status,200);assert.equal(creates,3);
 failures=2;assert.equal((await get()).status,503);
});
