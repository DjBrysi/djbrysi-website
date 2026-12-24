import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const read=async p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const strip=s=>s.replace(/^import .*;\n/gm,'').replace(/^export \{.*\};\n/gm,'').replace(/export (const|async function|function)/g,'$1');
const awaitSource=await read('functions/_shared/brysi-player.js');
const internals=new Function('stream','SINGLE_MAX_BYTES','json','validId',strip(await read('functions/_shared/brysi-player.js'))+';return {metadata,key,setup,play,setupUploads,setupRecordingTypes,setupBackCovers,artworkKey,imageType,getArtwork,getWaveform,storeWaveform,artworks,genres,expectedPart,validParts,MAX_BYTES,CHUNK_BYTES,SINGLE_MAX_BYTES}')(()=>{},90000000,()=>{},()=>true);
const json=(data,status=200)=>Response.json(data,{status});
const trackHelpers=new Function(strip(await read('functions/_shared/brysi-tracklists.js'))+';return {setupTracklists,validateTracks,tracksFor,withTracks}')();
const shared={...internals,...trackHelpers,json,validId:id=>/^[a-f0-9-]{36}$/.test(id)};
function handler(source,extras){const parameters={...shared,...extras};return new Function(...Object.keys(parameters),strip(source)+'; return onRequest')(...Object.values(parameters));}
const pub=await read('functions/api/brysi-player.js'),adm=await read('functions/api/mix-admin/brysi-player.js');
const request=new Request('https://www.djbrysi.co.uk/api/brysi-player?id=12345678-1234-1234-1234-123456789012');
test('metadata whitelist',()=>{assert.deepEqual(internals.metadata(new URL('https://example.com?title=Test&genre=Trance&artwork=logo')),{title:'Test',genre:'Trance',artwork:'logo'});assert.equal(internals.metadata(new URL('https://example.com?title=Test&genre=Trance&artwork=../x')),null);});
test('separate storage namespace',()=>assert.equal(internals.key('abc'),'brysi-mixes/abc.mp3'));
test('public streaming restricted to production and approved row',async()=>{const mock={CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE'))return{run:async()=>{}};assert.match(sql,/approved=1 AND evidence<>''/);return{bind:()=>({first:async()=>null})}}},PIER_CD_AUDIO:{}};assert.equal((await handler(pub,{deployment:()=>null})({request,env:mock})).status,404);assert.equal((await handler(pub,{deployment:()=> 'production'})({request,env:mock})).status,404);});
test('admin fails closed without authentication or storage',async()=>{assert.equal((await handler(adm,{authorized:async()=>false})({request,env:{}})).status,403);assert.equal((await handler(adm,{authorized:async()=>true})({request,env:{}})).status,503);});
test('cross-origin upload denied',async()=>{const post=new Request(request.url,{method:'POST',headers:{Origin:'https://evil.example'}});assert.equal((await handler(adm,{authorized:async()=>true})({request:post,env:{CLUB_DB:{},PIER_CD_AUDIO:{}}})).status,403);});
test('publish requires explicit confirmation and evidence',async()=>{const put=new Request(request.url,{method:'PUT',headers:{Origin:'https://www.djbrysi.co.uk'},body:JSON.stringify({id:'12345678-1234-1234-1234-123456789012',action:'publish'})});const env={CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE'))return{run:async()=>{}};return{bind:()=>({first:async()=>({id:'12345678-1234-1234-1234-123456789012',bytes:10})})}}},PIER_CD_AUDIO:{}};assert.equal((await handler(adm,{authorized:async()=>true})({request:put,env})).status,400);});

test('large file chunk length and manifest validation',()=>{const n=200000005,k=internals.CHUNK_BYTES,count=Math.ceil(n/k);assert.equal(internals.MAX_BYTES,500000000);assert.equal(internals.expectedPart(n,1),k);assert.equal(internals.expectedPart(n,count),n-(count-1)*k);assert.equal(internals.expectedPart(n,count+1),0);const parts=Array.from({length:count},(_,i)=>({partNumber:i+1,etag:'etag-'+i}));assert.equal(internals.validParts(parts,n),true);assert.equal(internals.validParts(parts.slice(0,-1),n),false);assert.equal(internals.validParts([...parts].reverse(),n),false);});
test('large mix stream passes separate limit without altering Pier limit',()=>{let received;const helpers=new Function('stream','SINGLE_MAX_BYTES','json','validId',strip(awaitSource)+';return {play}')((req,env,row,limit)=>{received={row,limit}},90000000,()=>{},()=>true);helpers.play({}, {}, {id:'abc',bytes:200000000});assert.equal(received.limit,500000000);assert.equal(received.row.bytes,200000000);});

test('Pier sleeve seed is specific to the uploaded recording and has no invented timestamps',()=>{const tracks=trackHelpers.tracksFor({id:'65fbe2db-65d4-46a8-9d12-3f7b79afcde8'});assert.equal(tracks.length,15);assert.ok(tracks.every(t=>t.start===null));assert.deepEqual(trackHelpers.tracksFor({id:'other',artwork:'pier-1'}),[]);});
test('tracklist timestamp validation rejects duplicate, reversed and nonnumeric starts',()=>{const t=(start)=>({artist:'DJ',title:'Track',start});assert.ok(trackHelpers.validateTracks([t(0),t(null),t(60)]));for(const tracks of [[t(0),t(0)],[t(60),t(0)],[t('60')],[t(-1)],[t(Infinity)]])assert.equal(trackHelpers.validateTracks(tracks),null);});
test('public list retains permission requirement and only exposes safe track metadata',async()=>{const env={CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE'))return{run:async()=>{}};assert.match(sql,/m.approved=1 AND m.evidence<>''/);return{all:async()=>({results:[{id:'65fbe2db-65d4-46a8-9d12-3f7b79afcde8',title:'Pier Mixes #1',track_json:null}]})}}},PIER_CD_AUDIO:{}};const r=await handler(pub,{deployment:()=> 'production'})({request:new Request('https://www.djbrysi.co.uk/api/brysi-player'),env});assert.equal(r.status,200);const {rows}=await r.json();assert.equal(rows[0].tracks.length,15);assert.equal('track_json' in rows[0],false);});
test('admin tracklist write requires valid starts and uses per-recording storage',async()=>{let saved;const env={CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE'))return{run:async()=>{}};if(sql.startsWith('INSERT INTO brysi_mix_tracklists'))return{bind:(...args)=>({run:async()=>{saved=args}})};return{bind:()=>({first:async()=>({id:'12345678-1234-1234-1234-123456789012',bytes:10})})}}},PIER_CD_AUDIO:{}};const body={id:'12345678-1234-1234-1234-123456789012',action:'tracklist',tracks:[{artist:'A',title:'B',start:0}]};const req=()=>new Request(request.url,{method:'PUT',headers:{Origin:'https://www.djbrysi.co.uk'},body:JSON.stringify(body)});assert.equal((await handler(adm,{authorized:async()=>true})({request:req(),env})).status,200);assert.equal(saved[0],body.id);assert.deepEqual(JSON.parse(saved[1]),body.tracks);body.tracks[0].start=-1;assert.equal((await handler(adm,{authorized:async()=>true})({request:req(),env})).status,400);});

test('publish needs both confirmation and evidence before anything is approved',async()=>{
 const id='12345678-1234-1234-1234-123456789012';let approvals=0;
 const env={CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE'))return{run:async()=>{}};if(sql.startsWith('UPDATE brysi_mixes SET approved=1'))return{bind:()=>({run:async()=>{approvals++}})};return{bind:()=>({first:async()=>({id,bytes:10})})}}},PIER_CD_AUDIO:{head:async()=>({size:10})}};
 const publish=async fields=>(await handler(adm,{authorized:async()=>true})({request:new Request(request.url,{method:'PUT',headers:{Origin:'https://www.djbrysi.co.uk'},body:JSON.stringify({id,action:'publish',...fields})}),env})).status;
 for(const fields of [{evidence:'Own recording'},{confirm:'true',evidence:'Own recording'},{confirm:true},{confirm:true,evidence:'   '}])assert.equal(await publish(fields),400);
 assert.equal(approvals,0);
 assert.equal(await publish({confirm:true,evidence:'Own recording'}),200);assert.equal(approvals,1);
});

test('Trance Classics CD Pack has its own library section',async()=>{
 const source=await read('brysi-player.js'),order=source.match(/^const seriesOrder=.*$/m)[0],body=source.match(/^function seriesFor\(row\)\{[\s\S]*?^\}/m)[0];
 const {seriesOrder,seriesFor}=new Function(order+body+';return {seriesOrder,seriesFor}')();
 const series=title=>seriesFor({title,genre:'Trance'});
 for(const title of ['Trance Classics CD Pack CD1','Trance Classics CD Pack CD10','Trance Classics CD3'])assert.equal(series(title),'Trance Classics CD Pack');
 for(const title of ['Trance Classics Vol 1','Trance Classics Vol 5','Trance Classics Live Stream'])assert.equal(series(title),'Trance Classics');
 assert.equal(series('Put Me In A Trance Vol 5'),'Put Me In A Trance');
 assert.equal(seriesOrder.indexOf('Trance Classics CD Pack'),seriesOrder.indexOf('Trance Classics')+1);
});
