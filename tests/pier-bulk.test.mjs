import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),context=vm.createContext({URLSearchParams,setTimeout});
vm.runInContext(await readFile(new URL('mix-admin/pier-bulk.js',root),'utf8'),context);
const {plan,store,fileNumber}=context.PierBulk;
const edition=(volume,files,tracks,extra={})=>({dj:'DJ',volume,usbTitle:'Pier '+volume,usbDiscs:[{number:'1',files}],status:'',tracks:tracks.map(n=>({disc:'1',number:String(n),artist:'A',title:'T'+n})),...extra});
const files=(folder,names)=>names.map(n=>({path:'Series/'+folder+'/CD/'+n,size:100,file:n}));
const numbers=p=>Array.from(p.parts,x=>x.number).join(',');
test('file names give their track number without confusing the volume number',()=>{
 for(const [name,n] of [['WIGAN PIER FUTURE ANTHEMS 24 TRACK 7 DG.mp3','7'],['Track No12-Wigan Pier Future Anthems 18.mp3','12'],['14-Markos-Temptation.mp3','14'],['Track 002.mp3','2'],['01___ARTIST___TRACK_01.MP3','1'],['Untitled.mp3','']])assert.equal(fileNumber(name),n,name);
});
test('series plan orders files naturally and matches by position when counts agree',()=>{
 const [p]=plan(files('pier 1',['TRACK 10 J.mp3','TRACK 2 B.mp3','TRACK 1 A.mp3']),[edition('1',3,[1,2,3])],[]);
 assert.equal(p.state,'ready');assert.equal(Array.from(p.parts,x=>x.item.file).join('|'),'TRACK 1 A.mp3|TRACK 2 B.mp3|TRACK 10 J.mp3');assert.equal(numbers(p),'1,2,3');
});
test('missing first file and extra files keep their own track numbers',()=>{
 const [a,b]=plan([...files('Pier 4',['1-a.mp3','2-b.mp3','3-c.mp3']),...files('Pier 9',['Track02.mp3','Track03.mp3'])],[edition('4',3,[1,2]),edition('9',2,[1,2,3])],[]);
 assert.equal(numbers(a),'1,2,');assert.equal(numbers(b),'2,3');
});
test('stored, blocked, multi-disc, unknown and incomplete folders are never queued',()=>{
 const list=[edition('1',1,[1]),edition('2',1,[1],{status:'PUBLICATION BLOCKER: owner request'}),edition('3',1,[1],{usbDiscs:[{number:'1',files:1},{number:'2',files:1}]}),edition('5',2,[1,2])];
 const got=plan(['Pier 1','Pier 2','Pier 3','Other','Pier 5'].flatMap(f=>files(f,['1.mp3'])),list,[{dj:'DJ',volume:'1',disc:'1'}]);
 assert.equal(got.find(p=>p.name==='Pier 1').state,'stored');
 for(const n of ['Pier 2','Pier 3','Pier 5'])assert.equal(got.find(p=>p.name===n).state,'skip',n);
 assert.equal(got.filter(p=>p.state==='ready').length,0);
});
const reply=(status,data={})=>({ok:status<400,status,json:async()=>data});
const ready=()=>plan(files('Pier 1',['1.mp3','2.mp3']),[edition('1',2,[1,2])],[])[0];
const run=(handler,calls)=>store(ready(),{api:'/api',id:'batch',pause:1,duration:async()=>60,fetch:async(url,o)=>{const c={url,method:o.method,body:o.method==='PUT'?JSON.parse(o.body):null};calls.push(c);return handler(c);}});
test('store uploads parts, finalises once and never approves',async()=>{
 const calls=[];await run(()=>reply(201),calls);
 assert.equal(calls.filter(c=>c.method==='POST').length,2);
 const puts=calls.filter(c=>c.method==='PUT').map(c=>c.body);
 assert.deepEqual(puts.map(b=>b.action),['finalise']);
 assert.deepEqual(puts[0].parts,[{bytes:100,duration:60,track_number:'1'},{bytes:100,duration:60,track_number:'2'}]);
});
test('lost replies are retried; refusals stop and clean up the unfinished batch',async()=>{
 let calls=[],lost=true;
 await run(c=>{if(c.method==='POST'&&lost){lost=false;throw Error('offline');}return c.method==='POST'&&/part=1$/.test(c.url)?reply(409,{error:'exists'}):reply(201);},calls);
 assert.equal(calls.filter(c=>c.method==='POST').length,3);
 calls=[];
 await assert.rejects(run(c=>c.method==='POST'?reply(403,{error:'Administrator authentication required'}):reply(200),calls),e=>/Track 1: Administrator/.test(e.message));
 assert.equal(calls.filter(c=>c.method==='POST').length,1);assert.equal(calls.at(-1).body.action,'discard-parts');
});
test('upload centre wires bulk import to private storage only',async()=>{
 const html=await readFile(new URL('mix-admin/pier-cds.html',root),'utf8'),js=await readFile(new URL('mix-admin/pier-bulk.js',root),'utf8');
 assert.ok(html.includes('/mix-admin/pier-bulk.js'));assert.ok(html.includes('webkitdirectory'));
 assert.ok(!js.includes("action:'approve'"));
});
