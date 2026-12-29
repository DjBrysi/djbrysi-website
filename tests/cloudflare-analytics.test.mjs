import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregate,cloudflareReport,onRequestGet,excludedPath,errorCode,unavailableReport,graphqlErrorCode} from '../functions/api/mix-admin/cloudflare-analytics.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const now=new Date('2026-12-28T23:00:00Z');
const env={CF_WEB_ANALYTICS_TOKEN:'fixture-secret-not-real',CF_WEB_ANALYTICS_ACCOUNT_ID:'a'.repeat(32),CF_WEB_ANALYTICS_SITE_TAG:'b'.repeat(32)};
function row(overrides={},count=4,visits=2,sampleInterval=1){
 return {count,sum:{visits},avg:{sampleInterval},dimensions:{date:'2026-12-28',requestHost:'www.djbrysi.co.uk',requestPath:'/',countryName:'GB',deviceType:'Desktop',refererHost:'',...overrides}};
}
const wrap=rows=>Response.json({data:{viewer:{accounts:[{rows}]}}});
test('uses fixed endpoint, private read token, exact site, bot/host filters and rolling time range',async()=>{
 const result=await cloudflareReport(env,7,now,async(url,options)=>{
  assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(options.method,'POST');assert.equal(options.redirect,'manual');
  assert.equal(options.headers.Authorization,'Bearer '+env.CF_WEB_ANALYTICS_TOKEN);
  const {query}=JSON.parse(options.body);
  assert.match(query,/\{bot:0\}/);assert.match(query,/requestHost:"www\.djbrysi\.co\.uk"/);assert.match(query,/requestHost:"djbrysi\.co\.uk"/);
  assert.ok(query.includes('accountTag:'+JSON.stringify(env.CF_WEB_ANALYTICS_ACCOUNT_ID)));
  assert.ok(query.includes('siteTag:'+JSON.stringify(env.CF_WEB_ANALYTICS_SITE_TAG)));
  assert.ok(query.includes('datetime_geq:"2026-12-21T23:00:00Z"'));
  assert.ok(query.includes('datetime_lt:"2026-12-28T23:00:00Z"'));
  return wrap([row()]);
 });
 assert.equal(result.pageViews,4);assert.equal(result.visits,2);assert.equal(result.period,7);
 assert.ok(!JSON.stringify(result).includes(env.CF_WEB_ANALYTICS_TOKEN));
});
test('filters development and private paths; groups arbitrary public paths without leaking identifiers',()=>{
 const result=aggregate([row(),row({requestHost:'djbrysi.co.uk',requestPath:'/members'},3,1,3),row({requestHost:'dev.pages.dev'},90),row({requestPath:'/mix-admin/brysi-player'},100),row({requestPath:'/soundcloud-analytics.html'},55),row({requestPath:'/live-listeners'},40),row({requestPath:'/some-personal-slug'},2,1)],'2026-12-21','2026-12-28');
 assert.equal(result.pageViews,9);assert.equal(result.visits,4);assert.equal(result.sampled,true);
 assert.deepEqual(result.pages,[{label:'/',value:4},{label:'/members',value:3},{label:'Other public pages',value:2}]);
 assert.deepEqual(result.countries,[{label:'GB',value:9}]);
 assert.equal(result.sources[0].label,'Direct / no referrer');
 assert.equal(excludedPath('/%6dix-admin.html'),true);
});
test('zero activity is different from malformed or truncated upstream data',()=>{
 assert.equal(aggregate([],'2026-12-21','2026-12-28').pageViews,0);
 assert.throws(()=>aggregate(Array(5000).fill(row()),'2026-12-21','2026-12-28'));
 assert.throws(()=>aggregate([row({},null)],'2026-12-21','2026-12-28'));
});
test('missing config does not call the network; upstream HTTP and GraphQL errors fail closed',async()=>{
 assert.deepEqual(await cloudflareReport({},7,now,()=>assert.fail('called')),{status:'not_configured'});
 await assert.rejects(cloudflareReport(env,7,now,async()=>new Response('',{status:403})));
 await assert.rejects(cloudflareReport(env,7,now,async()=>Response.json({errors:[{message:'fixture'}]})));
 await assert.rejects(cloudflareReport(env,90,now,()=>assert.fail('called')));
});
test('unauthenticated endpoint cannot retrieve data or even reveal connection configuration',async()=>{
 const res=await onRequestGet({request:new Request('https://www.djbrysi.co.uk/api/mix-admin/cloudflare-analytics?period=7'),env:{...env,BRYSI_DEPLOYMENT:'production',BRYSI_RELEASE_ENABLED:'1'}});
 assert.equal(res.status,403);assert.equal(res.headers.get('Cache-Control'),'private, no-store');assert.deepEqual(await res.json(),{error:'Admin only'});
});
test('dashboard shows genuine totals, loads on open and handles unavailable state; auto-refresh only while visible',async()=>{
 class El{
  constructor(){this.children=[];this.style={};this.listeners={};this.value='7';this.textContent='';}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  addEventListener(k,f){this.listeners[k]=f}
 }
 const elements=new Map();
 const doc={hidden:false,getElementById(id){if(!elements.has(id))elements.set(id,new El());return elements.get(id)},createElement(){return new El()}};
 let timer,delay,requests=0,good=true,diagnostic=false;
 let data=await cloudflareReport(env,7,now,async()=>wrap([row()]));
 const scope={document:doc,Intl,Date,Number,Map,Error,Math,fetch:async()=>{requests++;return good?Response.json(data):diagnostic?Response.json({status:'unavailable',code:'query_schema'}):Response.json({status:'not_configured'},{status:503})},setInterval(fn,ms){timer=fn;delay=ms}};
 vm.runInNewContext(readFileSync(new URL('../cloudflare-analytics.js',import.meta.url),'utf8'),scope);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(delay,900000);assert.equal(requests,1);
 assert.equal(elements.get('cf-metrics').children.length,2);assert.equal(elements.get('cf-metrics').children[0].children[1].textContent,'2');
 assert.equal(elements.get('cf-details').hidden,false);
 doc.hidden=true;timer();assert.equal(requests,1);
 doc.hidden=false;good=false;timer();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,2);assert.equal(elements.get('cf-details').hidden,true);assert.equal(elements.get('cf-metrics').children.length,0);assert.match(elements.get('cf-status').textContent,/not connected/);
 diagnostic=true;timer();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,3);assert.equal(elements.get('cf-details').hidden,true);assert.equal(elements.get('cf-metrics').children.length,0);assert.match(elements.get('cf-status').textContent,/query_schema/);
});
test('HTML includes private traffic panel and versioned script without replacing original website or SoundCloud sources',()=>{
 const h=readFileSync(new URL('../soundcloud-analytics.html',import.meta.url),'utf8');
 for(const id of ['cf-web-analytics','cf-period','cf-refresh','cf-metrics','cf-details','cf-chart','cf-days','cf-pages','cf-countries','cf-devices','cf-sources','website','wa-period','mix-performance','fan-dashboard'])assert.ok(h.includes('id="'+id+'"'),id);
 assert.match(h,/src="\/cloudflare-analytics\.js\?v=3"/);assert.match(h,/src="\/website-analytics\.js\?v=1"/);
});

test('sanitised diagnostics distinguish HTTP, GraphQL, invalid payload and network failure',async()=>{
 const cases=[
  [async()=>new Response('',{status:401}),'upstream_auth'],
  [async()=>new Response('',{status:429}),'upstream_rate_limit'],
  [async()=>new Response('',{status:500}),'upstream_http'],
  [async()=>new Response('<html>Gateway</html>'),'upstream_json'],
  [async()=>Response.json({data:null,errors:[{message:'does not have access to the path '+env.CF_WEB_ANALYTICS_TOKEN}]}),'query_permission'],
  [async()=>Response.json({errors:[{message:'cannot request data older than 2678400s'}]}),'query_limit'],
  [async()=>Response.json({errors:[{message:'Unknown field XYZ'}]}),'query_schema'],
  [async()=>Response.json({errors:[{message:env.CF_WEB_ANALYTICS_TOKEN}]}),'query_rejected'],
  [async()=>Response.json({data:{viewer:{accounts:[]}}}),'account_missing'],
  [async()=>wrap([row({},null)]),'data_invalid'],
  [async()=>{throw Error(env.CF_WEB_ANALYTICS_TOKEN)},'upstream_network']
 ];
 for(const [fetcher,code] of cases){
  await assert.rejects(cloudflareReport(env,7,now,fetcher),e=>{
   assert.equal(errorCode(e),code);
   assert.deepEqual(unavailableReport(e),{status:'unavailable',code});
   assert.ok(!JSON.stringify(unavailableReport(e)).includes(env.CF_WEB_ANALYTICS_TOKEN));
   return true;
  });
 }
 assert.equal(graphqlErrorCode([{message:'unknown field foo'}]),'query_schema');
 assert.deepEqual(unavailableReport(Error(env.CF_WEB_ANALYTICS_TOKEN)),{status:'unavailable',code:'internal_error'});
});
test('diagnostic endpoint returns structured failures rather than a 502 gateway response after auth',()=>{
 const h=readFileSync(new URL('../functions/api/mix-admin/cloudflare-analytics.js',import.meta.url),'utf8');
 assert.match(h,/return reply\(200,unavailableReport\(error\)\)/);
 assert.ok(h.indexOf('await authorized(request,env)')<h.indexOf('return reply(200,unavailableReport'));
 assert.ok(!h.includes('reply(502'));
});

// Model the Workers runtime's strict native fetch receiver and older redirect support.
test('default request retains global fetch receiver and uses legacy-compatible manual redirect policy',async()=>{
 const original=globalThis.fetch;
 let calls=0;
 try{
  globalThis.fetch=function(url,opts){
   assert.equal(this,globalThis,'Workers requires the global receiver');
   assert.equal(opts.redirect,'manual','older Workers do not support redirect:error');
   calls++;return Promise.resolve(wrap([row()]));
  };
  assert.equal((await cloudflareReport(env,7,now)).pageViews,4);
  assert.equal(calls,1);
 }finally{globalThis.fetch=original;}
});
test('redirects fail closed without following or leaking authorization',async()=>{
 let calls=0;
 await assert.rejects(cloudflareReport(env,7,now,async(url,opts)=>{
  calls++;assert.equal(opts.redirect,'manual');assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');
  return new Response(null,{status:302,headers:{Location:'https://example.invalid/'+env.CF_WEB_ANALYTICS_TOKEN}});
 }),e=>{assert.deepEqual(unavailableReport(e),{status:'unavailable',code:'upstream_redirect'});return true;});
 assert.equal(calls,1);
 await assert.rejects(cloudflareReport(env,7,now,async()=>{throw new TypeError('Illegal invocation: '+env.CF_WEB_ANALYTICS_TOKEN)}),e=>{assert.deepEqual(unavailableReport(e),{status:'unavailable',code:'upstream_request'});return true;});
});
