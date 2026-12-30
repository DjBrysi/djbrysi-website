import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const context=vm.createContext({});
vm.runInContext(await readFile(new URL('pier-library.js',root),'utf8'),context);
const lib=context.PierLibrary;
test('series separated without changing edition keys',()=>{
 const rows=[{dj:'Ben T',volume:'56'},{dj:'Future Anthems / DJ Welly',volume:'7'},{dj:'Klub Klassics / Ben T',volume:'3'},{dj:'DJ Welly (Live)',volume:'3'},{dj:'Birthday / DJ Welly & Ben T',volume:'15'}];
 const result=lib.group(rows);
 assert.equal(result[0].name,'Future Anthems');
 assert.equal(result.find(g=>g.name==='Ben Trengove').items[0],rows[0]);
 assert.equal(result.find(g=>g.name==='Live & special events').items.length,2);
 assert.equal(result.flatMap(g=>Array.from(g.items)).length,rows.length);
});
test('numeric CD sorting and cumulative timestamp format',()=>{
 assert.equal(Array.from(lib.discs([{disc:2},{disc:'1'},{disc:'10'},{disc:'2'}])).join(','),'1,2,10');
 assert.equal(lib.time(3998.54),'66:38');
 assert.equal(lib.time(NaN),'—');
});
test('both pages preserve private/public endpoint boundaries and local-only covers',async()=>{
 const archive=await readFile(new URL('pier-archive.html',root),'utf8'),admin=await readFile(new URL('mix-admin/pier-cds.html',root),'utf8'),player=await readFile(new URL('pier-cd-player.js',root),'utf8');
 assert.ok(archive.includes('PierLibrary.group(found)'));assert.ok(archive.includes('Front cover'));assert.ok(archive.includes('Back cover'));assert.ok(archive.includes('aria-pressed'));
 assert.ok(admin.includes("api='/api/mix-admin/pier-cds'"));assert.ok(admin.includes('Artwork selections are previews on this device only'));assert.ok(admin.includes("action:'finalise'"));
 assert.ok(player.includes("api='/api/members/pier-cds'"));assert.ok(!player.includes('/api/mix-admin/'));
 for(const html of [archive,admin])for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
});
