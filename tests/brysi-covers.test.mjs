import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {DatabaseSync} from 'node:sqlite';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const strip=s=>s.replace(/^import .*;\n/gm,'').replace(/^export \{.*\};\n/gm,'').replace(/export (const|async function|function)/g,'$1');
const json=(data,status=200)=>Response.json(data,{status}),validId=id=>/^[a-f0-9-]{36}$/.test(id);
const make=async(path,names,given={})=>new Function(...Object.keys(given),strip(await read(path))+';return {'+names+'}')(...Object.values(given));
const {deployment}=await make('functions/_shared/deployment.js','deployment');
const shared=await make('functions/_shared/brysi-player.js','setup,setupBackCovers,artworkKey,smallArtworkKey,imageType,SMALL_MAX_BYTES,storeSmallArtwork,getArtwork',{stream(){},SINGLE_MAX_BYTES:9e7,json,validId});
const lists=await make('functions/_shared/brysi-tracklists.js','setupTracklists,withTracks,validateTracks');
const {onRequest}=await make('functions/api/brysi-covers.js','onRequest',{deployment,json,validId,...shared,...lists});
const id='12345678-1234-1234-1234-123456789012',key='k'.repeat(40),origin='https://www.djbrysi.co.uk';
const jpeg=(size,fill)=>{const b=new Uint8Array(size).fill(fill);b.set([255,216,255]);b.set([255,217],size-2);return b;};
function site(extra={}){
 const db=new DatabaseSync(':memory:'),store=new Map();let version=0,failCopies=false;
 const prepare=(sql,args=[])=>({bind:(...a)=>prepare(sql,a),run:async()=>db.prepare(sql).run(...args),first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),sql,args});
 const CLUB_DB={prepare,batch:async list=>{db.exec('BEGIN');try{for(const s of list)db.prepare(s.sql).run(...s.args);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}};
 const wrap=(k,o)=>o&&{...o,key:k,arrayBuffer:async()=>o.bytes.slice().buffer};
 const PIER_CD_AUDIO={get:async k=>wrap(k,store.get(k))||null,head:async k=>wrap(k,store.get(k))||null,put:async(k,b,o)=>{if(failCopies&&k.includes('previous'))throw Error('full');store.set(k,{bytes:new Uint8Array(b).slice(),size:b.byteLength,etag:'v'+ ++version,...o});},list:async({prefix})=>({objects:[...store.keys()].filter(k=>k.startsWith(prefix)).sort().map(k=>({key:k})),truncated:false}),delete(){assert.fail('nothing may be deleted');}};
 const env={CLUB_DB,PIER_CD_AUDIO,BRYSI_DEPLOYMENT:'production',BRYSI_RELEASE_ENABLED:'1',BRYSI_COVERS_KEY:key,...extra};
 db.exec("CREATE TABLE brysi_mixes (id TEXT PRIMARY KEY,title TEXT,genre TEXT,artwork TEXT,bytes INTEGER,approved INTEGER,evidence TEXT,created_at INTEGER)");db.prepare("INSERT INTO brysi_mixes VALUES(?,'Mix','Trance','custom',10,1,'x',1)").run(id);
 const call=(query='',{method='GET',body,auth='Bearer '+key,base=origin}={})=>onRequest({env,request:new Request(base+'/api/brysi-covers'+query,{method,body,headers:{...(auth?{Authorization:auth}:{}),...(body?.length?{'Content-Length':String(body.length)}:{})}})});
 return {db,store,call,failCopies:v=>failCopies=v,post:(query,body,o)=>call(query,{method:'POST',body,...o})};
}
const cover='?action=artwork&side=back&id='+id;
test('covers key: refused without the exact key, when not set up, when too short, and off the live site',async()=>{
 const s=site();for(const auth of [null,'Bearer '+'x'.repeat(40),'Bearer '+key+'k',key,'Basic '+key])assert.equal((await s.call('',{auth})).status,404);
 assert.equal((await s.call('',{base:'https://some-branch.djbrysi-website.pages.dev'})).status,404);
 for(const BRYSI_COVERS_KEY of [undefined,'','short'])assert.equal((await site({BRYSI_COVERS_KEY}).call('',{auth:'Bearer '+(BRYSI_COVERS_KEY||'undefined')})).status,404);
 assert.equal((await s.call()).status,200);assert.equal(s.store.size,0);
});
test('covers key: cannot publish, rename, upload, delete or touch an unknown recording',async()=>{
 const s=site(),before=JSON.stringify(s.db.prepare('SELECT * FROM brysi_mixes').all());
 for(const action of ['publish','details','start','part','complete','abort','delete','unpublish',''])assert.equal((await s.post('?action='+action+'&id='+id,'{}')).status,403);
 for(const method of ['PUT','DELETE','PATCH'])assert.equal((await s.call('?id='+id,{method})).status,405);
 assert.equal((await s.post(cover.replace('1234567','0000000'),jpeg(50,1))).status,404);assert.equal((await s.post(cover,new Uint8Array(50))).status,415);assert.equal((await s.post(cover.replace('back','../x'),jpeg(50,1))).status,400);
 assert.equal(JSON.stringify(s.db.prepare('SELECT * FROM brysi_mixes').all()),before);assert.equal(s.store.size,0);
});
test('covers key: a replaced cover is kept and can be put back',async()=>{
 const s=site(),current=()=>s.store.get(shared.artworkKey(id,'back')).bytes;
 assert.deepEqual(await (await s.post(cover,jpeg(50,1))).json(),{saved:true,keptPrevious:false});assert.equal((await s.post(cover+'&size=small',jpeg(20,9))).status,200);
 assert.equal((await (await s.post(cover,jpeg(60,2))).json()).keptPrevious,true);assert.deepEqual(current(),jpeg(60,2));
 s.failCopies(true);assert.equal((await s.post(cover,jpeg(70,3))).status,503);assert.deepEqual(current(),jpeg(60,2));s.failCopies(false);
 assert.equal((await s.post(cover.replace('artwork','restore'))).status,200);assert.deepEqual(current(),jpeg(50,1));
 assert.equal((await (await s.call()).json()).rows[0].has_back,1);
});
test('covers key: tracklists are checked, and the replaced one is kept',async()=>{
 const s=site(),q='?action=tracklist&id='+id,t=(title,start)=>({artist:'A',title,start}),save=tracks=>s.post(q,JSON.stringify({tracks}));
 assert.equal((await save([t('One',0),t('Two',60)])).status,200);assert.equal((await save([t('New',0)])).status,200);
 for(const bad of [[],null,[t('One',60),t('Two',5)]])assert.equal((await save(bad)).status,400);assert.equal((await s.post(q,'nope')).status,400);
 assert.equal((await (await s.call()).json()).rows[0].tracks[0].title,'New');assert.equal(JSON.parse(s.db.prepare('SELECT tracks FROM brysi_tracklist_history').get().tracks).length,2);
});
