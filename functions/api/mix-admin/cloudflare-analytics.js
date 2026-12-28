import {authorized} from '../../_shared/admin-auth.js';
import {deployment} from '../../_shared/deployment.js';

const API='https://api.cloudflare.com/client/v4/graphql';
const LIMIT=5000, DAY=86400000, TTL=15*60*1000;
const idPattern=/^[a-f0-9]{32}$/i;
const hosts=['www.djbrysi.co.uk','djbrysi.co.uk'];
const cache=new Map();
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
// IDs are validated hex and timestamps are locally generated; JSON quoting avoids
// differences in the provider's GraphQL variable scalar names.
const query=(account,site,start,end)=>`query BrysiWebAnalytics {
 viewer { accounts(filter:{accountTag:${JSON.stringify(account)}}) {
  rows:rumPageloadEventsAdaptiveGroups(limit:5000,orderBy:[count_DESC],filter:{AND:[
   {siteTag:${JSON.stringify(site)}},{datetime_geq:${JSON.stringify(start)}},{datetime_lt:${JSON.stringify(end)}},{bot:0},
   {OR:[{requestHost:"www.djbrysi.co.uk"},{requestHost:"djbrysi.co.uk"}]}
  ]}) {
   count sum { visits } avg { sampleInterval }
   dimensions { date requestHost requestPath countryName deviceType refererHost }
  }
 } }
}`;
class ReportError extends Error {
  constructor(code){super(code);this.code=code;}
}
const fail=code=>{throw new ReportError(code)};
const allowedCodes=new Set(['upstream_auth','upstream_rate_limit','upstream_http','upstream_redirect','upstream_request','upstream_timeout','upstream_network','upstream_json','query_permission','query_limit','query_schema','query_rejected','account_missing','data_incomplete','data_invalid','internal_error']);
export function errorCode(error){return error instanceof ReportError&&allowedCodes.has(error.code)?error.code:'internal_error';}
export function graphqlErrorCode(errors){
  const message=(Array.isArray(errors)?errors:[]).map(e=>typeof e?.message==='string'?e.message:'').join(' ').toLowerCase();
  if(/permission|not authori[sz]ed|unauthori[sz]ed|not have access|access denied|forbidden|authentication/.test(message))return 'query_permission';
  if(/older than|duration|time range|time interval|limit|too many|maximum|maxpage|maxnumber|quota/.test(message))return 'query_limit';
  if(/unknown (?:field|argument|type)|cannot query field|not defined|invalid (?:field|argument|type)|syntax|expected type|validation|variable|does not exist/.test(message))return 'query_schema';
  return 'query_rejected';
}
export function unavailableReport(error){return {status:'unavailable',code:errorCode(error)};}
const safeNumber=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER;
const add=(map,key,n)=>map.set(key,(map.get(key)||0)+n);
const breakdown=(map,max=10)=>[...map].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,max).map(([label,value])=>({label,value:Math.round(value)}));
export function excludedPath(path){
  if(typeof path!=='string'||!path.startsWith('/'))return true;
  let p;
  try{p=decodeURIComponent(path).toLowerCase();}catch{return true;}
  return /^\/(mix-admin|soundcloud-analytics|live-listeners|analytics-review|api(?:\/|$)|control-centre|pier-admin)/.test(p);
}
function pageLabel(p){
  // Keep arbitrary path values (including possible identifying URL components) out of the response.
  const clean=p.toLowerCase().split(/[?#]/)[0].replace(/\.html$/,'').replace(/\/$/,'')||'/';
  const known=['/','/members','/pier-archive','/build-your-mix','/join','/live','/mixes','/about','/connect','/track-finder','/brysi-player','/events','/tracks','/friends','/unrestricted-bounce'];
  return known.includes(clean)?clean:'Other public pages';
}
function sourceLabel(value){
  if(value==='')return 'Direct / no referrer';
  if(typeof value!=='string'||!/^[a-z0-9.-]{1,253}$/i.test(value))return 'Other / unknown';
  return hosts.includes(value.toLowerCase())?'Internal navigation':value.toLowerCase();
}
export function aggregate(rows,start,end){
  if(!Array.isArray(rows))fail('data_invalid');
  if(rows.length>=LIMIT)fail('data_incomplete');
  let views=0,visits=0,sampled=false;
  const days=new Map(),pages=new Map(),countries=new Map(),devices=new Map(),sources=new Map();
  for(const row of rows){
    const d=row?.dimensions;
    if(!d||!hosts.includes(d.requestHost)||excludedPath(d.requestPath))continue;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||d.date<start.slice(0,10)||d.date>end.slice(0,10)||!safeNumber(row.count)||!safeNumber(row.sum?.visits)||!Number.isFinite(row.avg?.sampleInterval))fail('data_invalid');
    views+=row.count;visits+=row.sum.visits;sampled||=row.avg.sampleInterval>1;
    add(days,d.date,row.count);add(pages,pageLabel(d.requestPath),row.count);
    add(countries,/^[A-Z]{2}$/i.test(d.countryName||'')?d.countryName.toUpperCase():'Unknown',row.count);
    add(devices,typeof d.deviceType==='string'&&/^[a-z0-9 -]{1,40}$/i.test(d.deviceType)?d.deviceType:'Unknown',row.count);
    add(sources,sourceLabel(d.refererHost),row.count);
  }
  if(!safeNumber(views)||!safeNumber(visits))fail('data_invalid');
  return {visits:Math.round(visits),pageViews:Math.round(views),sampled,daily:[...days].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,value])=>({date,value:Math.round(value)})),pages:breakdown(pages),countries:breakdown(countries),devices:breakdown(devices),sources:breakdown(sources)};
}
// Invoke fetch on the Workers global scope; passing the native function detached
// can fail with Illegal invocation even though Node's fetch accepts that call.
const workerFetch=(url,options)=>globalThis.fetch(url,options);
export async function cloudflareReport(env,period,now=new Date(),fetcher=workerFetch){
  const token=env.CF_WEB_ANALYTICS_TOKEN,account=env.CF_WEB_ANALYTICS_ACCOUNT_ID,site=env.CF_WEB_ANALYTICS_SITE_TAG;
  if(!token||!idPattern.test(account||'')||!idPattern.test(site||''))return {status:'not_configured'};
  if(![7,30].includes(period))throw Error('invalid period');
  const end=now.toISOString().replace(/\.\d{3}Z$/,'Z'),start=new Date(now.valueOf()-period*DAY).toISOString().replace(/\.\d{3}Z$/,'Z');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  let payload;
  try{
    let response;
    try{
      response=await fetcher(API,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({query:query(account,site,start,end)}),redirect:'manual',signal:controller.signal});
    }catch(error){
      if(controller.signal.aborted)fail('upstream_timeout');
      // Classify only fixed patterns, never expose the raw exception or headers.
      if(/illegal invocation|incorrect this|invalid.{0,30}(?:header|redirect)|header.{0,30}invalid|bytestring|not a valid.*redirect/i.test(String(error?.message||'')))fail('upstream_request');
      fail('upstream_network');
    }
    // manual mode also works on older Workers compatibility dates. Never follow
    // a redirect or send the Authorization header to a redirect destination.
    if(response.status>=300&&response.status<400)fail('upstream_redirect');
    if(!response.ok){
      if(response.status===401||response.status===403)fail('upstream_auth');
      if(response.status===429)fail('upstream_rate_limit');
      fail('upstream_http');
    }
    try{payload=await response.json();}catch{fail(controller.signal.aborted?'upstream_timeout':'upstream_json');}
  }finally{clearTimeout(timer);}
  if(payload?.errors?.length)fail(graphqlErrorCode(payload.errors));
  const accounts=payload?.data?.viewer?.accounts;
  if(!Array.isArray(accounts)||accounts.length!==1)fail('account_missing');
  return {status:'ok',period,start,end,updated:now.toISOString(),...aggregate(accounts[0].rows,start,end)};
}
export async function onRequestGet({request,env}){
  // Always check owner authentication before any cache lookup or API request.
  if(!await authorized(request,env))return reply(403,{error:'Admin only'});
  if(deployment(request,env)!=='production')return reply(200,{status:'not_configured'});
  const period=Number(new URL(request.url).searchParams.get('period')||'7');
  if(![7,30].includes(period))return reply(400,{error:'Invalid reporting period'});
  const now=new Date();
  const key=period+':'+env.CF_WEB_ANALYTICS_ACCOUNT_ID+':'+env.CF_WEB_ANALYTICS_SITE_TAG;
  try{
    if(!env.CF_WEB_ANALYTICS_TOKEN)return reply(200,{status:'not_configured'});
    const existing=cache.get(key);
    if(existing&&now.valueOf()-Date.parse(existing.updated)<TTL)return reply(200,existing);
    const data=await cloudflareReport(env,period,now);
    if(data.status!=='ok')return reply(200,data);
    // Isolate-local, best-effort cache; never persisted or placed in a shared HTTP cache.
    if(cache.size>=4)cache.clear();
    cache.set(key,data);
    return reply(200,data);
  }catch(error){
    // Report retrieval succeeded, but upstream data is unavailable. Do not use a 5xx
    // response that the edge may replace with an HTML gateway page. Never return raw errors.
    return reply(200,unavailableReport(error));
  }
}
