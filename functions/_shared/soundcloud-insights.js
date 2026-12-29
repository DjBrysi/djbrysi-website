import {allowedOrigin} from './deployment.js';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const validCount=v=>Number.isSafeInteger(v)&&v>=0;
const keys=['plays','likes','comments','reposts','downloads'];
export async function handleInsights({request,env},{operator=false}={}){
 if(operator&&(!['GET','POST'].includes(request.method)||request.headers.has('Origin')))return reply(403,{error:'Invalid request'});
 try{
 const db=env.CLUB_DB;
 if(!operator)await db.prepare('CREATE TABLE IF NOT EXISTS brysi_sc_insights(start_day TEXT NOT NULL,end_day TEXT NOT NULL,imported_at TEXT NOT NULL,metrics_json TEXT NOT NULL,listeners_json TEXT NOT NULL,PRIMARY KEY(start_day,end_day))').run();
 if(request.method==='GET'){
  const {results}=await db.prepare('SELECT start_day,end_day,imported_at,metrics_json,listeners_json FROM brysi_sc_insights ORDER BY end_day DESC,imported_at DESC LIMIT 30').all();
  return reply(200,{imports:results.map(r=>({start:r.start_day,end:r.end_day,imported_at:r.imported_at,metrics:JSON.parse(r.metrics_json),listeners:JSON.parse(r.listeners_json)}))});
 }
 if(request.method!=='POST'||(!operator&&request.headers.get('Origin')!==allowedOrigin(request,env))||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply(403,{error:'Invalid request'});
 const raw=await request.text();if(raw.length>32000)return reply(413,{error:'Import is too large'});
 let b;try{b=JSON.parse(raw)}catch{return reply(400,{error:'Invalid import'})}
 if(!b||!validDate(b.start)||!validDate(b.end)||b.start>b.end||b.end>new Date().toISOString().slice(0,10)||!b.metrics||!Array.isArray(b.listeners)||b.listeners.length>50)return reply(400,{error:'Check the period and listener list (maximum 50).'});
 if(operator&&b.replace===true)return reply(403,{error:'Only the owner may replace an existing report'});
 const metrics={};for(const k of keys){const v=b.metrics[k];if(v!==null&&!validCount(v))return reply(400,{error:'Invalid '+k+' total'});metrics[k]=v}
 const listeners=[];for(const row of b.listeners){
  if(!row||typeof row.name!=='string'||!row.name.trim()||row.name.length>150||/[\x00-\x1f\x7f]/.test(row.name)||!validCount(row.plays)||row.plays===0)return reply(400,{error:'Each listener needs a name and positive play count.'});
  listeners.push({name:row.name.trim(),plays:row.plays});
 }
 if(!listeners.length&&keys.every(k=>metrics[k]===null))return reply(400,{error:'Enter period metrics or listener rows.'});
 listeners.sort((a,b)=>b.plays-a.plays);
 const time=new Date().toISOString();
 const result=await db.prepare(`INSERT INTO brysi_sc_insights(start_day,end_day,imported_at,metrics_json,listeners_json) VALUES(?,?,?,?,?) ON CONFLICT(start_day,end_day) DO UPDATE SET imported_at=excluded.imported_at,metrics_json=excluded.metrics_json,listeners_json=excluded.listeners_json WHERE ?=1`).bind(b.start,b.end,time,JSON.stringify(metrics),JSON.stringify(listeners),!operator&&b.replace===true?1:0).run();
 if(!result.meta.changes)return reply(409,{error:operator?'An import for this exact period already exists. Only the owner can replace it.':'An import for this exact period already exists. Confirm replacement to update it.'});
 return reply(200,{saved:true,count:listeners.length});
 }catch{return reply(503,{error:'Insights import unavailable'})}
}

