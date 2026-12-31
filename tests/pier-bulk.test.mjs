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
 for(const [name,n] of [['WIGAN PIER FUTURE ANTHEMS 24 TRACK 7 DG.mp3','7'],['Track No12-Wigan Pier Future Anthems 18.mp3','12'],['14-Markos-Temptation.mp3','14'],['Track 002.mp3','2'],['01___ARTIST___TRACK_01.MP3','1'],['Danny Walsh B4 (12).mp3','12'],['Untitled.mp3','']])assert.equal(fileNumber(name),n,name);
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
 for(const n of ['Pier 2','Pier 3 · CD','Pier 5'])assert.equal(got.find(p=>p.name===n).state,'skip',n);
 assert.equal(got.filter(p=>p.state==='ready').length,0);
});
const set=(volume,discs,extra={})=>edition(volume,1,[],{usbDiscs:discs.map(([label,files],i)=>({number:String(i+1),label,files})),...extra});
const at=(folder,names)=>names.map(n=>({path:folder+'/'+n,size:100,file:n}));
test('each disc of a set becomes its own CD, matched by its folder name',()=>{
 const e=set('B5',[['cd1',2],['Bonus  Disc',2]]);e.tracks=[['1','1'],['1','2'],['2','1'],['2','2']].map(([disc,number])=>({disc,number}));
 const items=[...at('Series/Pier B5/bonus disc',['2.mp3','1.mp3']),...at('Series/Pier B5/CD1',['1.mp3','2.mp3'])],got=plan(items,[e],[]);
 assert.equal(got.map(p=>p.name+'='+p.state+p.disc+':'+numbers(p)).join(' | '),'Pier B5 · CD 1=ready1:1,2 | Pier B5 · CD 2=ready2:1,2');
 assert.equal(got[1].parts[0].item.path,'Series/Pier B5/bonus disc/1.mp3');
 assert.equal(plan(items,[e],[{dj:'DJ',volume:'B5',disc:'1'}]).map(p=>p.state).join(),'stored,ready');
});
test('unlisted disc folders and loose files of a set are skipped, never guessed',()=>{
 const got=plan([...at('Pier 7/cd9',['1.mp3']),...at('Pier 7',['1.mp3']),...at('Pier 7/cd2',['1.mp3'])],[set('7',[['cd1',1],['cd2',1]])],[]);
 assert.equal(got.map(p=>p.name+'='+p.state+p.disc).join(' | '),'Pier 7=skip | Pier 7 · CD 2=ready2 | Pier 7 · cd9=skip');
});
test('a release kept inside another release folder is matched to itself',()=>{
 const got=plan(at('Pier 40/Pier 38/cd1',['1.mp3']),[set('38',[['cd1',1],['cd2',1]]),set('40',[['cd1',1],['cd2',1]])],[]);
 assert.equal(got.length,1);assert.equal(got[0].edition.volume,'38');assert.equal(got[0].disc,'1');
});
test('discs that are not MP3 are explained, and blocked releases stay blocked on every disc',()=>{
 const [w]=plan(at('Pier 3/cd1',['1.wma']),[set('3',[['cd1',1],['cd2',1]])],[]);assert.equal(w.state,'skip');assert.match(w.note,/WMA/);
 const b=plan([...at('Pier 2/cd1',['1.mp3']),...at('Pier 2/cd2',['1.mp3'])],[set('2',[['cd1',1],['cd2',1]],{status:'PUBLICATION BLOCKER'})],[]);
 assert.equal(b.map(p=>p.state).join(),'skip,skip');
});
test('a single continuous-mix entry is not matched to the first of many files',()=>{
 const e=set('4',[['cd1',2]]);e.tracks=[{disc:'1',number:'1'}];const [p]=plan(at('Pier 4/cd1',['01.mp3','02.mp3']),[e],[]);
 assert.equal(p.state,'ready');assert.equal(numbers(p),',');
});
test('an unnumbered intro file stays unmatched and the numbered tracks keep their numbers',()=>{
 const go=names=>numbers(plan(files('Pier 5',names),[edition('5',names.length,[1,2])],[])[0]);
 assert.equal(go(['MIKEY B(01).mp3','MIKEY B (Start).mp3','MIKEY B(02).mp3']),',1,2');
 assert.equal(go(['MIKEY B(01).mp3','Mystery.mp3','MIKEY B(02).mp3']),',,');
 assert.equal(go(['Start.mp3','Intro.mp3','B(01).mp3','B(02).mp3']),',,,');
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
