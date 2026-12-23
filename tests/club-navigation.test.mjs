import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = name => readFileSync(new URL('../'+name, import.meta.url), 'utf8');
const members=read('members.html');
const home=read('index.html');

test('Club dashboard shortcuts target existing page sections',()=>{
 const tileLinks=[...members.matchAll(/<a class="tile" href="([^"]+)"/g)].map(m=>m[1]);
 for(const expected of ['/#mix-library','/#find-a-track','/#tracks','/#live','/build-your-mix.html','/pier-archive.html']) assert.ok(tileLinks.includes(expected),expected);
 for(const href of tileLinks.filter(s=>s.startsWith('/#'))) assert.ok(home.includes('id="'+href.slice(2)+'"'),href);
 assert.ok(!members.includes('/#pier-mixes'));
 for(const [,href] of members.matchAll(/<a[^>]* href="(#([^"]+))"/g)) assert.ok(members.includes('id="'+href.slice(1)+'"'),href);
});
test('signed-out header has visible return link and updated CSS version',()=>{
 assert.match(members,/class="club-site-link" href="\/"/);
 assert.match(members,/club-vip\.css\?v=3/);
 assert.match(read('club-vip.css'),/body:has\(main\.brysi-club #private\[hidden\]\) main\.brysi-club \.club-header \.club-site-link\{\s*display:inline-flex/);
});
function loginHarness(hash,action){
 const nodes=new Map();
 const el=id=>{if(!nodes.has(id))nodes.set(id,{value:'',checked:false,focus(){},textContent:'',addEventListener(){}});return nodes.get(id)};
 let dest;
 const ctx={document:{getElementById:el},location:{hash,replace(v){dest=v}},window:{addEventListener(){}},fetch:async(_path,opts)=>({ok:true,json:async()=>JSON.parse(opts.body).action==='send'?{nonce:'test'}:{ok:true}}),clearTimeout(){},setTimeout(){}};
 const script=[...members.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes("let nonce='',busy=false,timer"));
 assert.ok(script);
 vm.runInNewContext(script,ctx);
 const event={preventDefault(){}};
 return (async()=>{if(action==='logout'){el('signout').onclick();await new Promise(setImmediate)}else{el('signin').onsubmit(event);await new Promise(setImmediate);el('signin').onsubmit(event);await new Promise(setImmediate)}return dest})();
}
test('login returns to the original Club section, logout clears it',async()=>{
 assert.equal(await loginHarness('#notifications','verify'),'/members#notifications');
 assert.equal(await loginHarness('#playlists','verify'),'/members#playlists');
 assert.equal(await loginHarness('','verify'),'/members');
 assert.equal(await loginHarness('#notifications','logout'),'/members');
});
test('even a URL-like fragment cannot become an external redirect',async()=>{
 assert.equal(await loginHarness('#//example.com','verify'),'/members#//example.com');
});
