import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const server=JSON.parse((await read('functions/_shared/brysi-player.js')).match(/genres=(\[[^\]]*\])/)[1].replace(/'/g,'"'));
const page=(await read('mix-admin/brysi-player.html')).match(/<select id="genre">(.*?)<\/select>/)[1];
const player=await read('brysi-player.js'),part=player.slice(player.indexOf('const seriesOrder='),player.indexOf('const normaliseMix='));
const {seriesOrder,seriesFor}=new Function(part+';return {seriesOrder,seriesFor}')();
test('the upload page offers exactly the genres the server accepts',()=>assert.deepEqual([...page.matchAll(/<option>(.*?)<\/option>/g)].map(m=>m[1]),server));
test('every genre has a section that the library shows',()=>{
 for(const genre of server)assert.ok(seriesOrder.includes(seriesFor({title:'Test',genre})),genre);
 assert.deepEqual(['Old Skool','House','Techno','Classics','Unknown'].map(genre=>seriesFor({title:'Test',genre})),['Old Skool Mixes','House Mixes','Techno Mixes','Classic Mixes','Other Mixes']);
});
test('the edit form takes its genres from the upload form, not a list of its own',async()=>assert.match(await read('brysi-player-admin.js'),/for\(const value of \[\.\.\.\$\('genre'\)\.options\]/));
test('the upload centre groups recordings exactly as the website does',async()=>assert.ok((await read('brysi-player-admin.js')).includes(part)));
