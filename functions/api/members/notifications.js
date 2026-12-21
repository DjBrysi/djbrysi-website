// Member-specific in-app inbox, derived from current published/owned records.
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
const achievementNames={'member':'Club Member','regular':'Club Regular','legend':'Club Legend','first-fav':'First Favourite','crate':'Crate Digger','collector':'Track Collector','vault':'Vinyl Vault','first-mix':'Mix Maker','mix-ready':'Mix Complete','mix-regular':'Mix Regular','first-vote':'Have Your Say','club-voice':'Club Voice'};
const mixTitles={Pending:'Mix request received',Accepted:'Your mix request was accepted',Scheduled:'Your mix is scheduled',Mixing:'Brysi is working on your mix',Completed:'Your mix is ready',Declined:'Your mix request was declined'};
const contentTitles={exclusive:'New exclusive mix',early:'New early-access release',announcement:'Club announcement',live:'Upcoming live show'};
export async function onRequest({request,env,data}){
 const email=data?.clubEmail;if(!email)return reply(401,{error:'Member sign-in required'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(request.method==='POST'&&(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('Content-Type')!=='application/json'))return reply(403,{error:'Invalid request'});
 try{
  const db=env.CLUB_DB;
  const member=await db.prepare("SELECT created_at FROM members WHERE email=? AND status='Active'").bind(email).first();
  if(!member)return reply(403,{error:'Active membership required'});
  await db.prepare("CREATE TABLE IF NOT EXISTS member_notification_reads(email TEXT NOT NULL,notification_key TEXT NOT NULL,read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(email,notification_key))").run();
  const cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,19).replace('T',' ');
  const joined=member.created_at&&String(member.created_at).replace('T',' ').slice(0,19);
  const sharedCutoff=joined&&joined>cutoff?joined:cutoff;
  let items=[],unavailable=[];
  async function source(key,q,args,mapper){
   try{const {results}=await db.prepare(q).bind(...args).all();for(const row of results){const item=mapper(row);if(item)items.push(item)}}catch{unavailable.push(key)}
  }
  await Promise.all([
   source('mixes',"SELECT id,mix_name,status,scheduled_at,COALESCE(updated_at,created_at) AS event_at FROM mix_requests WHERE lower(email)=? AND datetime(COALESCE(updated_at,created_at))>=datetime(?) ORDER BY event_at DESC LIMIT 100",[email,cutoff],r=>Object.hasOwn(mixTitles,r.status)?{key:'mix:'+r.id+':'+r.status+(r.status==='Scheduled'?':'+(r.scheduled_at||''):''),kind:'mix',title:mixTitles[r.status],description:r.mix_name+(r.status==='Scheduled'&&r.scheduled_at?' · '+r.scheduled_at.replace('T',' ')+' UK time':''),date:r.event_at,target:'#myrequests'}:null),
   source('content',"SELECT id,kind,title,revision,MAX(updated_at,CASE WHEN available_on<>'' THEN available_on||' 00:00:00' ELSE updated_at END) AS event_at FROM club_content WHERE published=1 AND (available_on='' OR available_on<=date('now')) AND datetime(MAX(updated_at,CASE WHEN available_on<>'' THEN available_on||' 00:00:00' ELSE updated_at END))>=datetime(?) ORDER BY event_at DESC LIMIT 100",[sharedCutoff],r=>Object.hasOwn(contentTitles,r.kind)?{key:'content:'+r.id+':'+r.revision,kind:'content',title:contentTitles[r.kind],description:r.title,date:r.event_at,target:'#club-content'}:null),
   source('polls',"SELECT id,question,status,updated_at AS event_at FROM club_polls WHERE status IN ('open','closed') AND datetime(updated_at)>=datetime(?) ORDER BY updated_at DESC LIMIT 100",[sharedCutoff],r=>({key:'poll:'+r.id+':'+r.status,kind:'poll',title:r.status==='open'?'New Club poll':'Club poll results available',description:r.question,date:r.event_at,target:'#club-polls'})),
   source('achievements',"SELECT badge_id,earned_at AS event_at FROM member_achievements WHERE email=? AND datetime(earned_at)>=datetime(?) ORDER BY earned_at DESC LIMIT 100",[email,cutoff],r=>Object.hasOwn(achievementNames,r.badge_id)?{key:'badge:'+r.badge_id,kind:'badge',title:'Achievement unlocked',description:achievementNames[r.badge_id],date:r.event_at,target:'#achievements'}:null)
  ]);
  items=items.sort((a,b)=>String(b.date).localeCompare(String(a.date))||a.key.localeCompare(b.key)).slice(0,100);
  if(request.method==='POST'){
   const raw=await request.text();if(raw.length>16000)return reply(413,{error:'Request too large'});
   let b;try{b=JSON.parse(raw)}catch{return reply(400,{error:'Invalid notification action'})}
   if(!b||!['read','read-all'].includes(b.action))return reply(400,{error:'Invalid notification action'});
   let keys;
   if(b.action==='read-all')keys=items.map(x=>x.key);
   else{if(typeof b.key!=='string'||!items.some(x=>x.key===b.key))return reply(404,{error:'Notification no longer available'});keys=[b.key]}
   if(keys.length)await db.prepare("INSERT OR IGNORE INTO member_notification_reads(email,notification_key) SELECT ?,value FROM json_each(?)").bind(email,JSON.stringify(keys)).run();
  }
  const reads=items.length?(await db.prepare("SELECT notification_key FROM member_notification_reads WHERE email=? AND notification_key IN (SELECT value FROM json_each(?))").bind(email,JSON.stringify(items.map(x=>x.key))).all()).results:[];
  const set=new Set(reads.map(x=>x.notification_key));
  const notifications=items.map(x=>({...x,read:set.has(x.key)}));
  return reply(200,{notifications,unread:notifications.filter(x=>!x.read).length,unavailable});
 }catch{return reply(503,{error:'Notifications unavailable'});}
}
