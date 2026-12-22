import {authorized,getToken} from './soundcloud-test.js';
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
async function history(db,profile,rows,totals,complete,updated){
 const today=updated.slice(0,10);
 await db.prepare('CREATE TABLE IF NOT EXISTS brysi_sc_snapshots(day TEXT PRIMARY KEY,captured_at TEXT NOT NULL,followers INTEGER,retrieved INTEGER NOT NULL,totals_json TEXT NOT NULL,tracks_json TEXT NOT NULL)').run();
 if(complete&&rows.length){
  const tracked=rows.map(({id,plays,likes,reposts,comments,downloads})=>({id,plays,likes,reposts,comments,downloads}));
  await db.prepare('INSERT OR IGNORE INTO brysi_sc_snapshots(day,captured_at,followers,retrieved,totals_json,tracks_json) VALUES(?,?,?,?,?,?)').bind(today,updated,profile.followers,rows.length,JSON.stringify(totals),JSON.stringify(tracked)).run();
 }
 const {results:snapshots}=await db.prepare('SELECT day,captured_at,followers,retrieved,totals_json FROM brysi_sc_snapshots ORDER BY day DESC LIMIT 90').all();
 const baselineDays={previous:snapshots.find(s=>s.day<today)?.day};
 for(const days of [7,30,90]){
  const cutoff=new Date(Date.parse(today+'T00:00:00Z')-days*86400000).toISOString().slice(0,10);
  const found=await db.prepare('SELECT day FROM brysi_sc_snapshots WHERE day<=? ORDER BY day DESC LIMIT 1').bind(cutoff).first();
  if(found)baselineDays[String(days)]=found.day;
 }
 const baseline={};
 for(const [key,day] of Object.entries(baselineDays)){
  if(!day)continue;
  const snap=await db.prepare('SELECT day,followers,tracks_json FROM brysi_sc_snapshots WHERE day=?').bind(day).first();
  if(!snap)continue;
  const before=new Map(JSON.parse(snap.tracks_json).map(t=>[t.id,t]));
  const deltas=Object.create(null);let plays=0,compared=0,downloads=0,downloadCompared=0;
  for(const t of rows){
   const prev=before.get(t.id);if(!prev)continue;
   const delta={};for(const k of ['plays','likes','reposts','comments','downloads'])delta[k]=t[k]==null||prev[k]==null?null:t[k]-prev[k];
   if(delta.plays!==null){plays+=delta.plays;compared++}
   if(delta.downloads!==null){downloads+=delta.downloads;downloadCompared++}
   deltas[t.id]=delta;
  }
  baseline[key]={day,followers:profile.followers===null||snap.followers===null?null:profile.followers-snap.followers,plays:compared?plays:null,compared,downloads:downloadCompared?downloads:null,downloadCompared,deltas};
 }
 return {saved:snapshots.some(s=>s.day===today),snapshots:snapshots.map(s=>({day:s.day,captured_at:s.captured_at,followers:s.followers,retrieved:s.retrieved,totals:JSON.parse(s.totals_json)})),baseline};
}
export async function onRequestGet({request,env}){
 if(!await authorized(request,env).catch(()=>false))return reply(403,{error:'Preview authentication required'});
 try{
 const token=await getToken(env);
 const get=async url=>{const u=new URL(url);if(u.origin!=='https://api.soundcloud.com')throw Error('Unexpected API host');const r=await fetch(u,{headers:{Authorization:'OAuth '+token,Accept:'application/json'}});if(!r.ok)throw Error('SoundCloud API HTTP '+r.status);return r.json();};
 const p=await get('https://api.soundcloud.com/resolve?url='+encodeURIComponent('https://soundcloud.com/brysi1'));
 let next='https://api.soundcloud.com/users/'+encodeURIComponent(p.urn||'soundcloud:users:9161441')+'/tracks?limit=50&linked_partitioning=true';
 const tracks=new Map();let pages=0;
 while(next&&pages<20){const d=await get(next);const rows=Array.isArray(d)?d:d.collection;if(!Array.isArray(rows))throw Error('Unexpected track response');for(const t of rows){const id=t.urn||t.id;if(id)tracks.set(String(id),{id:String(id),title:t.title,plays:count(t.playback_count),likes:count(t.likes_count??t.favoritings_count),reposts:count(t.reposts_count),comments:count(t.comment_count),downloads:count(t.download_count),url:t.permalink_url});}next=d.next_href||null;pages++;}
 const rows=[...tracks.values()];const totals={};for(const k of ['plays','likes','reposts','comments','downloads']){const known=rows.filter(t=>t[k]!==null);totals[k]={value:known.length?known.reduce((s,t)=>s+t[k],0):null,coverage:known.length};}
 const complete=!next;
 const profile={username:p.username,followers:count(p.followers_count),tracks:count(p.track_count)},updated=new Date().toISOString();
 let snapshots;try{snapshots=await history(env.CLUB_DB,profile,rows,totals,complete,updated)}catch{snapshots={error:'Historical tracking is unavailable. Current SoundCloud statistics are unaffected.',snapshots:[],baseline:{}}}
 return reply(200,{profile,retrieved:rows.length,complete,totals,tracks:rows.sort((a,b)=>(b.plays??-1)-(a.plays??-1)),updated,history:snapshots});
 }catch(e){return reply(502,{error:/^SoundCloud API HTTP \d+$/.test(e.message)?e.message:'Unable to retrieve SoundCloud analytics'});}
}

