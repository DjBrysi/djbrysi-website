import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),text=p=>readFile(new URL(p,root),'utf8');
const shared=await import('data:text/javascript;base64,'+Buffer.from(await text('functions/_shared/pier-cds.js')).toString('base64'));
const load=async(path,deps)=>new Function(...Object.keys(deps),(await text(path)).replace(/^import .*;\r?\n/gm,'').replace('export async function','async function')+';return onRequest')(...Object.values(deps));
const member=await load('functions/api/members/pier-cds.js',shared);
const api=auth=>load('functions/api/mix-admin/pier-test.js',{authorized:async()=>auth,json:shared.json,member});
const view=auth=>load('functions/mix-admin/pier-test.js',{authorized:async()=>auth});
const id='12345678-1234-1234-1234-123456789012',url='https://www.djbrysi.co.uk/api/mix-admin/pier-test';
const queries=[];
const env={PIER_CD_AUDIO:{},CLUB_DB:{prepare(sql){if(sql.startsWith('CREATE TABLE'))return{run:async()=>{}};queries.push(sql);const rows=/FROM pier_cd_audio/.test(sql)?[{id,dj:'DJ',volume:'25',disc:'1',timestamps:'{}'}]:[];return{all:async()=>({results:rows}),bind:()=>({first:async()=>null})};}}};
test('owner test audio refuses everyone but the owner',async()=>{
 const run=await api(false);
 for(const u of [url,url+'?id='+id])assert.equal((await run({request:new Request(u),env,data:{clubEmail:'member'}})).status,403);
});
test('owner test uses the member rules and leaves member playback off',async()=>{
 const run=await api(true);queries.length=0;
 const list=await run({request:new Request(url),env});assert.equal(list.status,200);assert.equal((await list.json()).rows.length,1);
 assert.equal((await run({request:new Request(url+'?id='+id),env})).status,404);
 assert.equal((await run({request:new Request(url,{method:'POST'}),env})).status,405);
 const cds=queries.filter(q=>/FROM pier_cd_audio/.test(q));assert.equal(cds.length,2);for(const q of cds)assert.match(q,/approved=1 AND evidence<>''/);
 assert.equal(env.BRYSI_PIER_STREAMING_ENABLED,undefined);
 assert.equal((await member({request:new Request(url),env,data:{clubEmail:'member'}})).status,404);
});
const assets=(files={})=>({ASSETS:{fetch:async u=>{const p=new URL(u).pathname;return new Response(files[p]??await text(p==='/pier-archive'?'pier-archive.html':p.slice(1)));}}});
const pageRequest=new Request('https://www.djbrysi.co.uk/mix-admin/pier-test');
test('owner test page is the live archive with only the audio route changed',async()=>{
 assert.equal((await (await view(false))({request:pageRequest,env:assets()})).status,403);
 const r=await (await view(true))({request:pageRequest,env:assets()}),html=await r.text();
 assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);
 assert.ok(html.includes("const api='/api/mix-admin/pier-test',"));assert.ok(!html.includes('/api/members/pier-cds'));assert.ok(!html.includes('src="/pier-cd-player.js'));assert.ok(html.includes('id="owner-test"'));assert.ok(html.includes('<head><base href="/pier-archive">'));
 for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
});
test('owner test page stops if the member player changes shape',async()=>{
 assert.equal((await (await view(true))({request:pageRequest,env:assets({'/pier-cd-player.js':'changed'})})).status,503);
});
