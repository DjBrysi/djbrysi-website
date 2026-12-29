import {authorized} from '../../_shared/admin-auth.js';
import {deployment} from '../../_shared/deployment.js';

const CHANNEL='brysi84', HELIX='https://api.twitch.tv/helix/', TOKEN='https://id.twitch.tv/oauth2/token';
const workerFetch=(url,options)=>globalThis.fetch(url,options);
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}});
const number=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const label=v=>typeof v==='string'?v.slice(0,300):'Untitled';
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const id=v=>typeof v==='string'&&/^\d{1,30}$/.test(v);
const clipId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,150}$/.test(v);
let tokenCache=null;
const cache=new Map();

class ReportError extends Error {
 constructor(code){super(code);this.code=code;}
}
const fail=code=>{throw new ReportError(code)};
const codeOf=e=>e instanceof ReportError?e.code:'unavailable';
async function requestJson(fetcher,url,options){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{
  let r;
  try{r=await fetcher(url,{...options,redirect:'manual',signal:controller.signal});}
  catch{fail(controller.signal.aborted?'timeout':'network');}
  if(r.status>=300&&r.status<400)fail('redirect');
  if(r.status===401||r.status===403)fail('auth');
  if(r.status===429)fail('rate_limit');
  if(!r.ok)fail('upstream');
  try{const data=await r.json();if(!data||typeof data!=='object')fail('response');return data;}catch{fail('response');}
 }finally{clearTimeout(timer);}
}
async function accessToken(env,fetcher,now){
 if(tokenCache&&tokenCache.client===env.TWITCH_CLIENT_ID&&tokenCache.expires>now)return tokenCache.token;
 const data=await requestJson(fetcher,TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.TWITCH_CLIENT_ID,client_secret:env.TWITCH_CLIENT_SECRET,grant_type:'client_credentials'})});
 if(typeof data.access_token!=='string'||!data.access_token||!Number.isFinite(data.expires_in)||data.expires_in<=0)fail('response');
 tokenCache={client:env.TWITCH_CLIENT_ID,token:data.access_token,expires:now+Math.max(0,data.expires_in-300)*1000};
 return data.access_token;
}
function rows(payload){if(!Array.isArray(payload.data))fail('response');return payload.data;}
function videos(payload,broadcaster){
 return rows(payload).slice(0,20).map(v=>{
  if(!id(v.id)||v.user_id!==broadcaster||v.type!=='archive'||number(v.view_count)===null||!date(v.created_at))fail('response');
  return {id:v.id,title:label(v.title),created:date(v.created_at),views:v.view_count,duration:typeof v.duration==='string'&&/^(?:\d+h)?(?:\d+m)?(?:\d+s)?$/.test(v.duration)?v.duration:null};
 });
}
function clips(payload,broadcaster){
 return rows(payload).slice(0,5).map(v=>{
  if(!clipId(v.id)||v.broadcaster_id!==broadcaster||number(v.view_count)===null||!date(v.created_at))fail('response');
  return {id:v.id,title:label(v.title),created:date(v.created_at),views:v.view_count};
 });
}
export async function twitchReport(env,period,now=new Date(),fetcher=workerFetch){
 if(!env.TWITCH_CLIENT_ID||!env.TWITCH_CLIENT_SECRET)return {status:'not_configured'};
 if(![7,30].includes(period))fail('period');
 let token=await accessToken(env,fetcher,now.valueOf());
 const get=(path,params)=>requestJson(fetcher,HELIX+path+'?'+new URLSearchParams(params),{headers:{'Client-ID':env.TWITCH_CLIENT_ID,Authorization:'Bearer '+token,Accept:'application/json'}});
 let user;
 try{user=rows(await get('users',{login:CHANNEL}))[0];}
 catch(e){if(codeOf(e)!=='auth')throw e;tokenCache=null;token=await accessToken(env,fetcher,now.valueOf());user=rows(await get('users',{login:CHANNEL}))[0];}
 if(!user||user.login?.toLowerCase()!==CHANNEL||!id(user.id))fail('channel');
 const broadcaster=user.id,end=now.toISOString(),start=new Date(now.valueOf()-period*86400000).toISOString();
 const result={status:'ok',channel:CHANNEL,period,start,end,updated:end,live:null,followers:null,videos:null,clips:null,errors:{}};
 const jobs={
  live:async()=>{const list=rows(await get('streams',{user_id:broadcaster}));if(!list.length)return {online:false};const v=list[0];if(v.user_id!==broadcaster||number(v.viewer_count)===null||!date(v.started_at))fail('response');return {online:true,viewers:v.viewer_count,title:label(v.title),started:date(v.started_at)};},
  followers:async()=>{const p=await get('channels/followers',{broadcaster_id:broadcaster,first:'1'});if(number(p.total)===null)fail('response');return p.total;},
  videos:async()=>videos(await get('videos',{user_id:broadcaster,type:'archive',sort:'time',first:'20'}),broadcaster),
  clips:async()=>clips(await get('clips',{broadcaster_id:broadcaster,started_at:start,ended_at:end,first:'5'}),broadcaster)
 };
 await Promise.all(Object.entries(jobs).map(async([key,job])=>{try{result[key]=await job();}catch(e){result.errors[key]=codeOf(e);}}));
 if(Object.keys(result.errors).length===4)return {status:'unavailable',code:'sections_unavailable'};
 return result;
}
export function unavailable(e){return {status:'unavailable',code:codeOf(e)};}
export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return reply(403,{error:'Admin only'});
 if(deployment(request,env)!=='production')return reply(200,{status:'not_configured'});
 const period=Number(new URL(request.url).searchParams.get('period')||'30');
 if(![7,30].includes(period))return reply(400,{error:'Invalid reporting period'});
 const now=new Date(),key=period+':'+env.TWITCH_CLIENT_ID;
 try{
  const existing=cache.get(key);if(existing&&now.valueOf()-Date.parse(existing.updated)<60000)return reply(200,existing);
  const result=await twitchReport(env,period,now);
  if(result.status==='ok'){if(cache.size>=4)cache.clear();cache.set(key,result);}
  return reply(200,result);
 }catch(e){return reply(200,unavailable(e));}
}
