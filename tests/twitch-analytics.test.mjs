import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {twitchReport,onRequestGet,unavailable} from '../functions/api/mix-admin/twitch-analytics.js';
const now=new Date('2026-12-29T00:00:00Z'),uid='12345',secret='fixture-secret-not-real',token='fixture-token-not-real';
let seq=0;
const env=()=>({TWITCH_CLIENT_ID:'fixture-client-'+(++seq),TWITCH_CLIENT_SECRET:secret});
function mock({live=true,followerStatus=200,empty=false,failAll=false,requests=[]}={}){
 return async(url,opts)=>{
  const u=new URL(url);requests.push({url,opts});
  assert.equal(opts.redirect,'manual');
  if(u.hostname==='id.twitch.tv'){
   assert.equal(u.pathname,'/oauth2/token');assert.equal(opts.method,'POST');assert.equal(opts.body.get('client_secret'),secret);assert.equal(opts.body.get('grant_type'),'client_credentials');
   return Response.json({access_token:token,expires_in:3600});
  }
  assert.equal(u.hostname,'api.twitch.tv');assert.equal(opts.headers.Authorization,'Bearer '+token);
  if(u.pathname==='/helix/users'){assert.equal(u.searchParams.get('login'),'brysi84');return Response.json({data:[{id:uid,login:'brysi84'}]});}
  if(failAll)return new Response('',{status:500});
  if(u.pathname==='/helix/streams'){assert.equal(u.searchParams.get('user_id'),uid);return Response.json({data:live?[{user_id:uid,viewer_count:12,title:'Live set',started_at:'2026-12-28T23:00:00Z'}]:[]});}
  if(u.pathname==='/helix/channels/followers'){assert.equal(u.searchParams.get('broadcaster_id'),uid);return followerStatus===200?Response.json({total:123,data:[{user_name:'PRIVATE_FIXTURE'}]}):new Response('',{status:followerStatus});}
  if(u.pathname==='/helix/videos'){assert.equal(u.searchParams.get('type'),'archive');assert.equal(u.searchParams.get('first'),'20');return Response.json({data:empty?[]:[{id:'987',user_id:uid,type:'archive',title:'Past set',created_at:'2026-12-22T00:00:00Z',view_count:18,duration:'2h3m'}]});}
  if(u.pathname==='/helix/clips'){assert.equal(u.searchParams.get('first'),'5');assert.equal(u.searchParams.get('broadcaster_id'),uid);assert.equal(u.searchParams.get('started_at'),'2026-12-22T00:00:00.000Z');return Response.json({data:empty?[]:[{id:'Clip-test',broadcaster_id:uid,title:'Clip',created_at:'2026-12-24T00:00:00Z',view_count:8,creator_name:'PRIVATE_FIXTURE'}]});}
  assert.fail('unexpected path');
 };
}
test('read-only scoped Twitch calls use fixed destinations, return only aggregates and bounded public content metadata',async()=>{
 const requests=[],data=await twitchReport(env(),7,now,mock({requests}));
 assert.equal(data.status,'ok');assert.equal(data.followers,123);assert.equal(data.live.viewers,12);assert.equal(data.videos[0].views,18);assert.equal(data.clips[0].views,8);assert.equal(requests.length,6);
 for(const value of [secret,token,'PRIVATE_FIXTURE'])assert.ok(!JSON.stringify(data).includes(value));
});
test('offline and empty are distinct from unavailable followers and unavailable requests',async()=>{
 const data=await twitchReport(env(),7,now,mock({live:false,empty:true,followerStatus:401}));
 assert.deepEqual(data.live,{online:false});assert.equal(data.followers,null);assert.equal(data.errors.followers,'auth');assert.deepEqual(data.videos,[]);assert.deepEqual(data.clips,[]);
 assert.deepEqual(await twitchReport(env(),7,now,mock({failAll:true})),{status:'unavailable',code:'sections_unavailable'});
});
test('missing configuration and unauthorised caller cannot contact Twitch',async()=>{
 assert.deepEqual(await twitchReport({},7,now,()=>assert.fail('network')),{status:'not_configured'});
 const r=await onRequestGet({request:new Request('https://www.djbrysi.co.uk/api/mix-admin/twitch-analytics?period=7'),env:{...env(),BRYSI_DEPLOYMENT:'production',BRYSI_RELEASE_ENABLED:'1'}});
 assert.equal(r.status,403);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(await r.json(),{error:'Admin only'});
});
test('default global fetch receiver and manual redirect policy are Workers-compatible; redirects fail closed',async()=>{
 const original=globalThis.fetch;
 try{
  const f=mock();globalThis.fetch=function(url,opts){assert.equal(this,globalThis);return f(url,opts);};
  assert.equal((await twitchReport(env(),7,now)).status,'ok');
 }finally{globalThis.fetch=original;}
 let calls=0;await assert.rejects(twitchReport(env(),7,now,async()=>{calls++;return new Response(null,{status:302,headers:{Location:'https://example.invalid/'+secret}});}),e=>{assert.deepEqual(unavailable(e),{status:'unavailable',code:'redirect'});return true;});
 assert.equal(calls,1);
});
test('dashboard script displays live/partial/offline states, never claims unavailable followers are zero',async()=>{
 class El{constructor(){this.children=[];this.listeners={};this.textContent='';this.value='7';}append(...e){this.children.push(...e)}replaceChildren(...e){this.children=e}addEventListener(k,f){this.listeners[k]=f}}
 const elements=new Map(),doc={hidden:false,getElementById(id){if(!elements.has(id))elements.set(id,new El());return elements.get(id)},createElement(){return new El()}};
 let data=await twitchReport(env(),7,now,mock({live:false,empty:true,followerStatus:401})),timer,ms,requests=0;
 vm.runInNewContext(readFileSync(new URL('../twitch-analytics.js',import.meta.url),'utf8'),{document:doc,Intl,Date,Number,Object,fetch:async()=>{requests++;return Response.json(data)},setInterval(f,n){timer=f;ms=n}});
 await new Promise(r=>setImmediate(r));const cards=elements.get('tw-metrics').children;
 assert.equal(ms,60000);assert.equal(cards.length,4);assert.equal(cards[0].children[1].textContent,'—');assert.equal(cards[1].children[1].textContent,'Offline');assert.equal(cards[2].children[1].textContent,'—');assert.equal(cards[3].children[1].textContent,'0');
 doc.hidden=true;timer();assert.equal(requests,1);doc.hidden=false;data={status:'not_configured'};timer();await new Promise(r=>setImmediate(r));assert.equal(elements.get('tw-metrics').children.length,0);assert.match(elements.get('tw-status').textContent,/not connected/);
});
test('analytics page contains Twitch jump, versioned script, retained existing panels and clear historical coverage',()=>{
 const h=readFileSync(new URL('../soundcloud-analytics.html',import.meta.url),'utf8');
 for(const value of ['id="twitch-analytics"','href="#twitch-analytics"','/twitch-analytics.js?v=1','id="cf-web-analytics"','id="mix-performance"','id="fan-dashboard"','Historical report import is not yet connected'])assert.ok(h.includes(value),value);
});
