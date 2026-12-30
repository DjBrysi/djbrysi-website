import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const sharedSource=await readFile(new URL('../functions/_shared/pier-cds.js',import.meta.url),'utf8');
const shared=await import('data:text/javascript;base64,'+Buffer.from(sharedSource).toString('base64'));
const memberSource=(await readFile(new URL('../functions/api/members/pier-cds.js',import.meta.url),'utf8')).replace(/^import .*;\n/,'').replace('export async function','async function');
const member=new Function(...Object.keys(shared),memberSource+';return onRequest')(...Object.values(shared));
const adminSource=(await readFile(new URL('../functions/api/mix-admin/pier-cds.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replace('export async function','async function');
const admin=auth=>new Function('authorized',...Object.keys(shared),adminSource+';return onRequest')(async()=>auth,...Object.values(shared));
test('range handling',()=>{for(const [range,expected] of [[null,{offset:0,length:100,status:200}],['bytes=20-29',{offset:20,length:10,status:206}],['bytes=-10',{offset:90,length:10,status:206}],['bytes=99-',{offset:99,length:1,status:206}],['bytes=100-',null],['bytes=-0',null],['bytes=0-2,4-9',null]])assert.deepEqual(shared.parseRange(range,100),expected)});
test('timestamps must refer to known tracks',()=>{assert.equal(shared.validateTimes('{"1":20}',[{number:'1'}]),'{"1":20}');for(const s of ['{"2":20}','{"1":-1}','{"1":1.4}'])assert.throws(()=>shared.validateTimes(s,[{number:'1'}]));});
test('member gate fails closed',async()=>{const request=new Request('https://www.djbrysi.co.uk/api/members/pier-cds');assert.equal((await member({request,env:{},data:{}})).status,401);assert.equal((await member({request,env:{},data:{clubEmail:'test'}})).status,404);});
test('admin gate and storage fail closed',async()=>{const request=new Request('https://www.djbrysi.co.uk/api/mix-admin/pier-cds');assert.equal((await admin(false)({request,env:{}})).status,403);assert.equal((await admin(true)({request,env:{}})).status,503);const post=new Request(request.url,{method:'POST',headers:{Origin:'https://other.example'}});assert.equal((await admin(true)({request:post,env:{PIER_CD_AUDIO:{},CLUB_DB:{}}})).status,403);});
test('member streaming requires approved row',async()=>{const req=new Request('https://www.djbrysi.co.uk/api/members/pier-cds?id=12345678-1234-1234-1234-123456789012');const env={BRYSI_PIER_STREAMING_ENABLED:'1',PIER_CD_AUDIO:{},CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE TABLE'))return {run:async()=>{}};assert.match(sql,/approved=1/);return {bind:()=>({first:async()=>null})}}}};assert.equal((await member({request:req,env,data:{clubEmail:'test'}})).status,404)});

test('split manifest preserves ordering and computes timestamps',()=>{const t=[{number:'1'},{number:'2'}],p=[{bytes:100,duration:42.5,track_number:'2'},{bytes:100,duration:61,track_number:'1'}];const result=shared.validateManifest(p,t);assert.equal(result.bytes,200);assert.deepEqual(JSON.parse(result.timestamps),{'1':42,'2':0});assert.deepEqual(result.parts.map(x=>x.position),[1,2]);assert.throws(()=>shared.validateManifest([p[0],p[0]],t));assert.throws(()=>shared.validateManifest([{...p[0],duration:0}],t));assert.throws(()=>shared.validateManifest([{...p[0],track_number:'9'}],t));});
test('split part access cannot escape CD',async()=>{const row={id:'abc',bytes:200},env={CLUB_DB:{prepare:()=>({bind:()=>({all:async()=>({results:[{position:1,bytes:100}]})})})}};assert.deepEqual(await shared.audioRow(env,row,'1'),{id:'abc',bytes:100,key:'pier-cds/abc/track-1.mp3'});assert.equal(await shared.audioRow(env,row,'2'),null);assert.equal(await shared.audioRow(env,row,'../1'),null);});

const testId='12345678-1234-1234-1234-123456789012',png=new Uint8Array([137,80,78,71,13,10,26,10,1,2,3]),coverURL='https://www.djbrysi.co.uk/api/mix-admin/pier-cds?id='+testId+'&cover=front';
function coverEnv(){
 const objects=new Map();
 return {objects,BRYSI_PIER_STREAMING_ENABLED:'1',CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE TABLE'))return{run:async()=>{}};return{bind:id=>({first:async()=>id===testId?{id,dj:'Ben T',volume:'56'}:null})};}},
 PIER_CD_AUDIO:{async put(key,bytes,opts){if(objects.has(key)&&opts.onlyIf?.etagDoesNotMatch==='*')return null;const obj={size:bytes.length,httpMetadata:opts.httpMetadata,etag:'fixture',body:bytes};objects.set(key,obj);return obj;},async head(key){return objects.get(key)||null;},async get(key){return objects.get(key)||null;}}};
}
const postCover=(url=coverURL,body=png,type='image/png',origin='https://www.djbrysi.co.uk')=>new Request(url,{method:'POST',headers:{Origin:origin,'Content-Type':type,'Content-Length':String(body.length)},body});
test('release artwork keys shared across discs but isolated by edition and side',async()=>{
 const a={id:testId,dj:'Ben T',volume:'56',disc:'1'},b={...a,id:'other',disc:'2'};
 assert.equal(await shared.coverKey(a,'front'),await shared.coverKey(b,'front'));
 assert.notEqual(await shared.coverKey(a,'back'),await shared.coverKey(a,'front'));
 assert.notEqual(await shared.coverKey({...a,volume:'57'},'front'),await shared.coverKey(a,'front'));
 await assert.rejects(shared.coverKey(a,'../audio'));
});
test('owner-only cover upload, read, immutable original and side validation',async()=>{
 const env=coverEnv(),run=admin(true);assert.equal((await run({request:postCover(),env})).status,201);
 const read=await run({request:new Request(coverURL),env});assert.equal(read.status,200);assert.equal(read.headers.get('Cache-Control'),'private, no-store');assert.equal(read.headers.get('Content-Type'),'image/png');assert.deepEqual(new Uint8Array(await read.arrayBuffer()),png);
 assert.equal((await run({request:postCover(),env})).status,409);assert.equal(env.objects.size,1);
 assert.equal((await run({request:postCover(coverURL.replace('front','other')),env})).status,400);
 assert.equal((await run({request:postCover(coverURL.replace(testId,'00000000-0000-0000-0000-000000000000')),env})).status,404);
 assert.equal((await run({request:postCover(coverURL,png,'image/jpeg'),env})).status,415);
});
test('cover access rejects anonymous, foreign origin and members even with streaming enabled',async()=>{
 const env=coverEnv();assert.equal((await admin(false)({request:postCover(),env})).status,403);
 assert.equal((await admin(true)({request:postCover(coverURL,png,'image/png','https://other.example'),env})).status,403);
 assert.equal((await member({request:new Request(coverURL.replace('mix-admin','members')),env,data:{clubEmail:'test'}})).status,404);
 assert.equal(env.objects.size,0);
});
