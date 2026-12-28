import {authorized} from '../../_shared/admin-auth.js';

const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
const dayMs=86400000;
export function reportingWindow(period,now=new Date()){
 const end=new Date(now);end.setUTCHours(0,0,0,0);
 const start=new Date(end.valueOf()-(Number(period)-1)*dayMs);
 const next=new Date(end.valueOf()+dayMs);
 return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10),next:next.toISOString().slice(0,10),startEpoch:start.valueOf()/1000,nextEpoch:next.valueOf()/1000};
}
export async function websiteReport(db,period,now=new Date()){
 const {start,end,next,startEpoch,nextEpoch}=reportingWindow(period,now);
 const queries={
  daily:["SELECT day,n FROM brysi_views WHERE day>=? AND day<? ORDER BY day",[start,next]],
  members:["SELECT count(*) n FROM members WHERE status='Active'",[]],
  joined:["SELECT count(*) n FROM members WHERE datetime(created_at)>=datetime(?) AND datetime(created_at)<datetime(?)",[start,next]],
  mixes:["SELECT count(*) n FROM mix_requests WHERE datetime(created_at)>=datetime(?) AND datetime(created_at)<datetime(?)",[start,next]],
  sessions:["SELECT count(*) n FROM club_sessions WHERE created>=? AND created<?",[startEpoch,nextEpoch]],
  listeners:["SELECT count(DISTINCT email) n FROM club_sessions WHERE created>=? AND created<?",[startEpoch,nextEpoch]]
 };
 const data={};
 await Promise.all(Object.entries(queries).map(async([key,[sql,params]])=>{
  try{
   const statement=db.prepare(sql);const q=params.length?statement.bind(...params):statement;
   data[key]=key==='daily'?(await q.all()).results:(await q.first()).n;
  }catch{data[key]=null;}
 }));
 const days=Array.isArray(data.daily)?data.daily.filter(d=>typeof d.day==='string'&&Number.isSafeInteger(d.n)&&d.n>=0):null;
 return {period:Number(period),start,end,updated:now.toISOString(),...data,daily:days,homepageLoads:days?.length?days.reduce((sum,d)=>sum+d.n,0):null};
}
export async function onRequestGet({request,env}){
 try{if(!await authorized(request,env))return reply(403,{error:'Admin only'});}catch{return reply(403,{error:'Admin only'});}
 const period=new URL(request.url).searchParams.get('period')||'7';
 if(!['7','30','90'].includes(period))return reply(400,{error:'Invalid reporting period'});
 if(!env.CLUB_DB)return reply(503,{error:'Website analytics unavailable'});
 return reply(200,await websiteReport(env.CLUB_DB,period));
}
