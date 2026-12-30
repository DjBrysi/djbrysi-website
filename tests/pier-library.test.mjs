import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const context=vm.createContext({});
vm.runInContext(await readFile(new URL('pier-library.js',root),'utf8'),context);
const lib=context.PierLibrary;
test('series separated without changing edition keys',()=>{
 const rows=[{dj:'Ben T',volume:'56'},{dj:'Future Anthems / DJ Welly',volume:'7'},{dj:'Klub Klassics / Ben T',volume:'3'},{dj:'DJ Welly (Live)',volume:'3'},{dj:'Birthday / DJ Welly & Ben T',volume:'15'}];
 const result=lib.group(rows);
 assert.equal(result[0].name,'Future Anthems — DJ Welly');
 assert.equal(result.find(g=>g.name==='Ben Trengove').items[0],rows[0]);
 assert.equal(result.find(g=>g.name==='Klub Klassics — Ben Trengove').items[0],rows[2]);
 assert.equal(result.find(g=>g.name==='Live & special events').items.length,2);
 assert.equal(result.flatMap(g=>Array.from(g.items)).length,rows.length);
});
test('numeric CD sorting and cumulative timestamp format',()=>{
 assert.equal(Array.from(lib.discs([{disc:2},{disc:'1'},{disc:'10'},{disc:'2'}])).join(','),'1,2,10');
 assert.equal(lib.time(3998.54),'66:38');
 assert.equal(lib.time(NaN),'—');
});
test('both pages preserve private/public endpoint boundaries and owner-only stored covers',async()=>{
 const archive=await readFile(new URL('pier-archive.html',root),'utf8'),admin=await readFile(new URL('mix-admin/pier-cds.html',root),'utf8'),player=await readFile(new URL('pier-cd-player.js',root),'utf8');
 assert.ok(archive.includes('PierLibrary.group(found)'));assert.ok(archive.includes('Front cover'));assert.ok(archive.includes('Back cover'));assert.ok(archive.includes('aria-pressed'));
 assert.ok(admin.includes("api='/api/mix-admin/pier-cds'"));assert.ok(admin.includes('Save selected artwork privately'));assert.ok(admin.includes("action:'finalise'"));
 assert.ok(player.includes("api='/api/members/pier-cds'"));assert.ok(!player.includes('/api/mix-admin/'));
 for(const html of [archive,admin])for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
});

test('USB inventory includes all 195 releases and 264 disc groups without changing pilot keys',async()=>{
 const data=JSON.parse(await readFile(new URL('pier-archive.json',root),'utf8'));
 const rows=data.releases.filter(r=>r.usbId);
 assert.equal(rows.length,195);assert.equal(new Set(rows.map(r=>r.usbId)).size,195);
 const all=rows.flatMap(r=>r.usbDiscs);assert.equal(all.length,264);assert.equal(new Set(all.map(d=>d.id)).size,264);assert.equal(all.reduce((n,d)=>n+d.files,0),3811);
 const pilot=rows.find(r=>r.dj==='Ben T'&&r.volume==='56');assert.equal(pilot.usbId,'WP-M099');assert.equal(pilot.usbDiscs.find(d=>d.number==='1').id,'WP-D136');assert.equal(pilot.usbDiscs[0].files,14);
 assert.equal(rows.find(r=>r.usbId==='WP-M002').usbDiscs.length,4);
 for(const id of ['WP-M097','WP-M123','WP-M157']){const d=rows.find(r=>r.usbId===id).usbDiscs;assert.equal(d[0].number,'1');assert.equal(d[1].number,'2');assert.equal(d[1].numberInferred,true);}
 assert.equal(rows.filter(r=>r.dj==='Future Anthems / DJ Welly').length,25);
 assert.equal(rows.filter(r=>r.dj==='Mikey B'&&/^\d+$/.test(r.volume)).length,40);
 assert.equal(rows.filter(r=>r.dj==='Ben T').length,70);
 assert.equal(rows.filter(r=>r.usbId==='WP-M039')[0].status.includes('PUBLICATION BLOCKER'),true);
 assert.ok(!JSON.stringify(rows).includes('E:\\\\'));
});

test('covers are marked lazy before their address is set, so they load on scroll',async()=>{
 const html=await readFile(new URL('pier-archive.html',root),'utf8'),start=html.indexOf('function coverFrame('),body=html.slice(start,html.indexOf('function sleeveArtwork(',start));
 const lazy=body.indexOf("img.loading='lazy'"),src=body.indexOf('img.src=small||src');
 assert.ok(start>=0&&lazy>=0&&src>=0);assert.ok(lazy<src);
});

test('every archive grid cover has a small version no larger than the original',async()=>{
 const html=await readFile(new URL('pier-archive.html',root),'utf8'),data=JSON.parse(await readFile(new URL('pier-archive.json',root),'utf8'));
 const sleeves=JSON.parse(/const sleeveFiles=(\{.*?\})/.exec(html)[1]);let checked=0;
 for(const r of data.releases){const file=r.frontArtwork||r.backArtwork||sleeves[r.dj+'|'+r.volume];if(!file)continue;
 const small=await stat(new URL('pier-archive/small/'+file,root)),full=await stat(new URL('pier-archive/artwork/'+file,root));assert.ok(small.size>0&&small.size<=full.size,file);checked++;}
 assert.ok(checked>=155);assert.ok(html.includes("replace('/artwork/','/small/')"));
});
