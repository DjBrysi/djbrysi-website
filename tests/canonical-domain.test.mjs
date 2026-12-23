import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/_middleware.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const run=(url,init)=>onRequest({request:new Request(url,init),env:{},next:async()=>new Response('page')});

test('bare domain redirects to www and keeps path and query',async()=>{
 for(const path of ['/','/members','/api/brysi-player?id=1&waveform=1','/join?v=2','/live-listeners','/brysi-logo.png']){
  const r=await run('https://djbrysi.co.uk'+path);
  assert.equal(r.status,301);assert.equal(r.headers.get('Location'),'https://www.djbrysi.co.uk'+path);
 }
 assert.equal((await run('http://djbrysi.co.uk/members')).headers.get('Location'),'https://www.djbrysi.co.uk/members');
});
test('non-GET requests keep their method',async()=>assert.equal((await run('https://djbrysi.co.uk/join',{method:'POST',body:'{}'})).status,308));
test('crafted paths cannot leave the site',async()=>{
 for(const path of ['//evil.example/x','/@evil.example','/%2F%2Fevil.example','/\\evil.example'])
  assert.equal(new URL((await run('https://djbrysi.co.uk'+path)).headers.get('Location')).origin,'https://www.djbrysi.co.uk');
});
test('www, previews and lookalike hosts are not redirected',async()=>{
 for(const host of ['www.djbrysi.co.uk','djbrysi-website.pages.dev','release-club-brysi.djbrysi-website.pages.dev','djbrysi.co.uk.evil.example']){
  const r=await run('https://'+host+'/');assert.equal(r.status,200);assert.equal(await r.text(),'page');
 }
});
test('search and sharing tags use www',()=>{
 for(const file of ['index.html','robots.txt','sitemap.xml']){const text=read(file);assert.doesNotMatch(text,/https?:\/\/djbrysi\.co\.uk/);assert.match(text,/https:\/\/www\.djbrysi\.co\.uk\//);}
});
test('Leaflet stylesheet uses the published 1.9.4 integrity value',()=>assert.match(read('index.html'),/leaflet\.css" integrity="sha256-p4NxAoJBhIIN\+hmNHrzRCf9tD\/miZyoHS5obTRR9BMY="/));