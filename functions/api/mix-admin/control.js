const issuer='https://djbrysi-website-pages.cloudflareaccess.com';
const audience='7d9980056836d29edc3a8ab9dcea9cc386e668567b3e9074befa96510f27ba06';
const host='v2-2-live-experience.djbrysi-website.pages.dev';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
async function authorized(request){
 if(new URL(request.url).hostname!==host)return false;
 const token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>16000)return false;
 const parts=token.split('.');if(parts.length!==3)return false;
 const [h,p,s]=parts;const header=json(h),claims=json(p);
 if(header.alg!=='RS256'||typeof header.kid!=='string')return false;
 const now=Date.now()/1000;
 if(claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(audience)||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now))||claims.email?.toLowerCase()!=='brysi84@gmail.com')return false;
 const response=await fetch(issuer+'/cdn-cgi/access/certs');if(!response.ok)return false;
 const keys=await response.json();const jwk=keys.keys?.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return false;
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p));
}

const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequest({request,env}){
 try{if(!await authorized(request))return reply(403,{error:'Admin only'});}catch{return reply(403,{error:'Admin only'});}
 const db=env.DB;
 try{
  if(request.method==='GET'&&new URL(request.url).searchParams.get('view')==='fans'){
   // Private, read-only reporting. Twitch keys use a reserved control-character prefix.
   const platform="CASE WHEN substr(nickname_key,1,8)=char(31)||'twitch:' THEN 'twitch' ELSE 'website' END";
   const attendance="SELECT "+platform+" AS platform,nickname_key,MIN(nickname) AS nickname,COUNT(DISTINCT session) AS sessions,MAX(checked_at) AS last_checkin FROM live_checkins WHERE session NOT LIKE 'TEST-%' GROUP BY platform,nickname_key";
   const votes="SELECT v.nickname_key,COUNT(*) AS reactions,SUM(v.reaction='love') AS love,SUM(v.reaction='like') AS likes,SUM(v.reaction='not_for_me') AS not_for_me FROM live_track_votes v JOIN live_tracks t ON t.id=v.track_id WHERE t.session NOT LIKE 'TEST-%' GROUP BY v.nickname_key";
   const aggregate=await db.prepare("SELECT "+platform+" AS platform,COUNT(DISTINCT nickname_key) AS supporters,COUNT(*) AS checkins,COUNT(DISTINCT session) AS sets FROM live_checkins WHERE session NOT LIKE 'TEST-%' GROUP BY platform").all();
   let reactionData=true,leaders;
   try{
    leaders=await db.prepare("WITH attendance AS ("+attendance+"), votes AS ("+votes+"), ranked AS (SELECT a.platform,a.nickname,a.sessions,a.last_checkin,COALESCE(v.reactions,0) AS reactions,COALESCE(v.love,0) AS love,COALESCE(v.likes,0) AS likes,COALESCE(v.not_for_me,0) AS not_for_me,ROW_NUMBER() OVER(PARTITION BY a.platform ORDER BY a.sessions DESC,COALESCE(v.reactions,0) DESC,a.last_checkin DESC,a.nickname_key) AS rank FROM attendance a LEFT JOIN votes v ON v.nickname_key=a.nickname_key) SELECT * FROM ranked WHERE rank<=50 ORDER BY platform,rank").all();
   }catch{
    reactionData=false;
    leaders=await db.prepare("WITH attendance AS ("+attendance+"), ranked AS (SELECT platform,nickname,sessions,last_checkin,ROW_NUMBER() OVER(PARTITION BY platform ORDER BY sessions DESC,last_checkin DESC,nickname_key) AS rank FROM attendance) SELECT * FROM ranked WHERE rank<=50 ORDER BY platform,rank").all();
   }
   return reply(200,{totals:aggregate.results,leaders:leaders.results,reactionData});
  }
  if(request.method==='GET'&&new URL(request.url).searchParams.get('view')==='tracks'){
   const url=new URL(request.url),period=url.searchParams.get('period')||'all',sort=url.searchParams.get('sort')||'love';
   const windows={all:null,'30':'-30 days','90':'-90 days'};
   const orders={love:'love DESC,likes DESC,votes DESC',votes:'votes DESC,love DESC',positive:'CASE WHEN votes>0 THEN 1.0*(love+likes)/votes ELSE -1 END DESC,votes DESC',poo:'not_for_me DESC,votes DESC',plays:'plays DESC,votes DESC'};
   if(!Object.hasOwn(windows,period)||!Object.hasOwn(orders,sort))return reply(400,{error:'Invalid reporting filter'});
   const filter="t.session NOT LIKE 'TEST-%'"+(windows[period]?" AND datetime(t.started_at)>=datetime('now',?)":"");
   const prepare=q=>{const s=db.prepare(q);return windows[period]?s.bind(windows[period]):s};
   const summary=await prepare("SELECT COUNT(DISTINCT t.id) AS plays,COUNT(DISTINCT t.session) AS sets,COUNT(v.track_id) AS votes,COALESCE(SUM(v.reaction='love'),0) AS love,COALESCE(SUM(v.reaction='like'),0) AS likes,COALESCE(SUM(v.reaction='not_for_me'),0) AS not_for_me FROM live_tracks t LEFT JOIN live_track_votes v ON v.track_id=t.id WHERE "+filter).first();
   const total=await prepare("SELECT COUNT(*) AS tracks FROM (SELECT 1 FROM live_tracks t WHERE "+filter+" GROUP BY lower(trim(t.artist)),lower(trim(t.title)))").first();
   const rows=await prepare("SELECT MIN(t.artist) AS artist,MIN(t.title) AS title,COUNT(DISTINCT t.id) AS plays,COUNT(DISTINCT t.session) AS sets,COUNT(v.track_id) AS votes,COUNT(DISTINCT v.nickname_key) AS reacting_accounts,COALESCE(SUM(v.reaction='love'),0) AS love,COALESCE(SUM(v.reaction='like'),0) AS likes,COALESCE(SUM(v.reaction='not_for_me'),0) AS not_for_me,MAX(t.started_at) AS last_played FROM live_tracks t LEFT JOIN live_track_votes v ON v.track_id=t.id WHERE "+filter+" GROUP BY lower(trim(t.artist)),lower(trim(t.title)) ORDER BY "+orders[sort]+",lower(trim(t.artist)),lower(trim(t.title)) LIMIT 200").all();
   return reply(200,{period,sort,summary,total:total.tracks,tracks:rows.results});
  }
  if(request.method==='GET'&&new URL(request.url).searchParams.get('view')==='sets'){
   const url=new URL(request.url),session=url.searchParams.get('session');
   if(session!==null){
    if(!session||session.length>100||session.startsWith('TEST-'))return reply(400,{error:'Invalid live set'});
    const dbQueries=[
     db.prepare("SELECT COUNT(*) AS listeners,COALESCE(SUM(substr(nickname_key,1,8)=char(31)||'twitch:'),0) AS twitch,COALESCE(SUM(substr(nickname_key,1,8)<>char(31)||'twitch:'),0) AS website FROM live_checkins WHERE session=? AND session NOT LIKE 'TEST-%'").bind(session),
     db.prepare("SELECT COUNT(DISTINCT t.id) AS plays,COUNT(v.track_id) AS votes,COALESCE(SUM(v.reaction='love'),0) AS love,COALESCE(SUM(v.reaction='like'),0) AS likes,COALESCE(SUM(v.reaction='not_for_me'),0) AS not_for_me FROM live_tracks t LEFT JOIN live_track_votes v ON v.track_id=t.id WHERE t.session=? AND t.session NOT LIKE 'TEST-%'").bind(session),
     db.prepare("SELECT t.artist,t.title,t.started_at,COUNT(v.track_id) AS votes,COALESCE(SUM(v.reaction='love'),0) AS love,COALESCE(SUM(v.reaction='like'),0) AS likes,COALESCE(SUM(v.reaction='not_for_me'),0) AS not_for_me FROM live_tracks t LEFT JOIN live_track_votes v ON v.track_id=t.id WHERE t.session=? AND t.session NOT LIKE 'TEST-%' GROUP BY t.id ORDER BY t.started_at,t.rowid LIMIT 1000").bind(session),
     db.prepare("SELECT nickname,CASE WHEN substr(nickname_key,1,8)=char(31)||'twitch:' THEN 'Twitch' ELSE 'Website' END AS platform,checked_at FROM live_checkins WHERE session=? AND session NOT LIKE 'TEST-%' ORDER BY checked_at,nickname_key LIMIT 500").bind(session)
    ];
    const [attendance,tracks,tracklist,attendees]=await db.batch(dbQueries);
    if(!attendance.results[0].listeners&&!tracks.results[0].plays)return reply(404,{error:'No recorded activity for this set'});
    return reply(200,{session,attendance:attendance.results[0],tracks:tracks.results[0],tracklist:tracklist.results,attendees:attendees.results});
   }
   const sessions="SELECT session FROM live_checkins WHERE session NOT LIKE 'TEST-%' UNION SELECT session FROM live_tracks WHERE session NOT LIKE 'TEST-%'";
   const list=await db.prepare("WITH recent AS ("+sessions+" ORDER BY session DESC LIMIT 100), attendance AS (SELECT c.session,COUNT(*) AS listeners,COALESCE(SUM(substr(c.nickname_key,1,8)=char(31)||'twitch:'),0) AS twitch FROM live_checkins c JOIN recent r ON r.session=c.session GROUP BY c.session), reactions AS (SELECT t.session,COUNT(DISTINCT t.id) AS plays,COUNT(v.track_id) AS votes,COALESCE(SUM(v.reaction='love'),0) AS love,COALESCE(SUM(v.reaction='like'),0) AS likes,COALESCE(SUM(v.reaction='not_for_me'),0) AS not_for_me FROM live_tracks t JOIN recent r ON r.session=t.session LEFT JOIN live_track_votes v ON v.track_id=t.id GROUP BY t.session) SELECT r.session,COALESCE(a.listeners,0) AS listeners,COALESCE(a.twitch,0) AS twitch,COALESCE(a.listeners,0)-COALESCE(a.twitch,0) AS website,COALESCE(t.plays,0) AS plays,COALESCE(t.votes,0) AS votes,COALESCE(t.love,0) AS love,COALESCE(t.likes,0) AS likes,COALESCE(t.not_for_me,0) AS not_for_me FROM recent r LEFT JOIN attendance a ON a.session=r.session LEFT JOIN reactions t ON t.session=r.session ORDER BY r.session DESC").all();
   const total=await db.prepare("SELECT COUNT(*) AS n FROM ("+sessions+")").first();
   return reply(200,{sets:list.results,total:total.n});
  }
  if(new URL(request.url).searchParams.get('view')==='club-content'){
   await db.prepare("CREATE TABLE IF NOT EXISTS club_content(id TEXT PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,link TEXT NOT NULL,available_on TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
   if(request.method==='GET'){
    const {results}=await db.prepare("SELECT * FROM club_content ORDER BY updated_at DESC,id LIMIT 200").all();
    return reply(200,{items:results});
   }
   if(request.method!=='POST'||request.headers.get('Origin')!=='https://'+host||request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
   const raw=await request.text();if(raw.length>12000)return reply(413,{error:'Content too long'});
   let b;try{b=JSON.parse(raw)}catch{return reply(400,{error:'Invalid content'})}
   if(!b||!['exclusive','early','announcement','live'].includes(b.kind)||typeof b.published!=='boolean'||!Number.isSafeInteger(b.revision)||b.revision<0||
    ['title','description','link','available_on'].some(k=>typeof b[k]!=='string')||!b.title.trim()||b.title.length>120||b.description.length>1500||b.link.length>1000)return reply(400,{error:'Check title, type and description.'});
   if(b.available_on&&(!/^\d{4}-\d\d-\d\d$/.test(b.available_on)||!Number.isFinite(Date.parse(b.available_on))||new Date(b.available_on).toISOString().slice(0,10)!==b.available_on))return reply(400,{error:'Invalid availability date'});
   let link='';if(b.link.trim()){let u;try{u=new URL(b.link.trim())}catch{}if(!u||u.protocol!=='https:'||u.username||u.password||u.port)return reply(400,{error:'Use a valid HTTPS content link.'});link=u.href;}
   if(['exclusive','early'].includes(b.kind)&&!link)return reply(400,{error:'A release needs a listening link.'});
   const values=[b.kind,b.title.trim(),b.description.trim(),link,b.available_on,Number(b.published)];
   let result,id;
   if(b.revision===0){
    id=crypto.randomUUID();result=await db.prepare("INSERT INTO club_content(id,kind,title,description,link,available_on,published,revision) VALUES(?,?,?,?,?,?,?,1)").bind(id,...values).run();
   }else{
    id=b.id;if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return reply(400,{error:'Invalid content ID'});
    result=await db.prepare("UPDATE club_content SET kind=?,title=?,description=?,link=?,available_on=?,published=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?").bind(...values,id,b.revision).run();
   }
   return result.meta.changes?reply(200,{id,saved:true}):reply(409,{error:'This content changed. Refresh before saving.'});
  }
  if(new URL(request.url).searchParams.get('view')==='club-polls'){
   await db.batch([db.prepare("CREATE TABLE IF NOT EXISTS club_polls(id TEXT PRIMARY KEY,question TEXT NOT NULL,options_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('draft','open','closed')),revision INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),db.prepare("CREATE TABLE IF NOT EXISTS club_poll_votes(poll_id TEXT NOT NULL,email TEXT NOT NULL,choice INTEGER NOT NULL,voted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(poll_id,email))")]);
   if(request.method==='GET'){
    const [p,v]=await db.batch([db.prepare("SELECT * FROM club_polls ORDER BY updated_at DESC,id LIMIT 100"),db.prepare("SELECT poll_id,choice,COUNT(*) AS n FROM club_poll_votes WHERE poll_id IN (SELECT id FROM club_polls ORDER BY updated_at DESC,id LIMIT 100) GROUP BY poll_id,choice")]);
    return reply(200,{polls:p.results.map(x=>{const options=JSON.parse(x.options_json),counts=options.map((_,i)=>v.results.find(r=>r.poll_id===x.id&&r.choice===i)?.n||0);return {id:x.id,question:x.question,options,status:x.status,revision:x.revision,updated_at:x.updated_at,counts,total:counts.reduce((a,b)=>a+b,0)}})});
   }
   if(request.method!=='POST'||request.headers.get('Origin')!=='https://'+host||request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
   const raw=await request.text();if(raw.length>10000)return reply(413,{error:'Poll too long'});
   let b;try{b=JSON.parse(raw)}catch{return reply(400,{error:'Invalid poll'})}
   if(!b||!['save','publish','close'].includes(b.action)||!Number.isSafeInteger(b.revision)||b.revision<0)return reply(400,{error:'Invalid poll action'});
   let id=b.id,result;
   if(b.action==='save'){
    if(typeof b.question!=='string'||!b.question.trim()||b.question.length>200||!Array.isArray(b.options)||b.options.length<2||b.options.length>6||b.options.some(x=>typeof x!=='string'||!x.trim()||x.length>120))return reply(400,{error:'Enter a question and 2–6 non-empty options.'});
    const options=b.options.map(x=>x.trim()), keys=options.map(x=>x.normalize('NFKC').toLowerCase());
    if(new Set(keys).size!==options.length)return reply(400,{error:'Options must be different.'});
    if(b.revision===0){id=crypto.randomUUID();result=await db.prepare("INSERT INTO club_polls(id,question,options_json,status,revision) VALUES(?,?,?,'draft',1)").bind(id,b.question.trim(),JSON.stringify(options)).run();}
    else{if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return reply(400,{error:'Invalid poll ID'});result=await db.prepare("UPDATE club_polls SET question=?,options_json=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND status='draft'").bind(b.question.trim(),JSON.stringify(options),id,b.revision).run();}
   }else{
    if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||b.revision===0)return reply(400,{error:'Invalid poll ID'});
    result=await db.prepare("UPDATE club_polls SET status=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND status=?").bind(b.action==='publish'?'open':'closed',id,b.revision,b.action==='publish'?'draft':'open').run();
   }
   return result.meta.changes?reply(200,{id,saved:true}):reply(409,{error:'Poll changed or is no longer editable. Refresh the list.'});
  }
  if(request.method==='GET'&&new URL(request.url).searchParams.get('view')==='member-activity'){
   // Authenticated admin-only analytics. No sign-in tokens, vote choices or preview telemetry.
   const selection="SELECT email,display_name,status,created_at AS joined_at FROM members ORDER BY CASE status WHEN 'Active' THEN 0 WHEN 'Invited' THEN 1 ELSE 2 END,created_at DESC,email LIMIT 1000";
   const [list,total]=await db.batch([db.prepare(selection),db.prepare("SELECT status,COUNT(*) AS n FROM members GROUP BY status")]);
   const members=list.results, sources={};
   const byEmail=new Map(members.map(m=>[m.email,{...m,last_login:null,signins_30:null,favourites:null,requests:null,completed:null,polls:null,achievements:null}]));
   const queries=[
    ['sessions',"SELECT s.email,datetime(MAX(s.created),'unixepoch') AS last_login,COALESCE(SUM(s.created>=unixepoch()-2592000),0) AS signins_30 FROM club_sessions s JOIN ("+selection+") m ON m.email=s.email GROUP BY s.email",['last_login','signins_30']],
    ['favourites',"SELECT f.email,COUNT(*) AS favourites FROM member_favourites f JOIN ("+selection+") m ON m.email=f.email GROUP BY f.email",['favourites']],
    ['mixes',"SELECT m.email,COUNT(*) AS requests,COALESCE(SUM(r.status='Completed'),0) AS completed FROM mix_requests r JOIN ("+selection+") m ON m.email=lower(trim(r.email)) GROUP BY m.email",['requests','completed']],
    ['polls',"SELECT v.email,COUNT(DISTINCT v.poll_id) AS polls FROM club_poll_votes v JOIN ("+selection+") m ON m.email=v.email GROUP BY v.email",['polls']],
    ['achievements',"SELECT a.email,COUNT(*) AS achievements FROM member_achievements a JOIN ("+selection+") m ON m.email=a.email GROUP BY a.email",['achievements']]
   ];
   await Promise.all(queries.map(async([name,sql,fields])=>{
    try{const {results}=await db.prepare(sql).all();sources[name]=true;
     for(const m of byEmail.values())for(const f of fields)m[f]=f==='last_login'?null:0;
     for(const row of results){const m=byEmail.get(row.email);if(m)for(const f of fields)m[f]=row[f]}
    }catch{sources[name]=false}
   }));
   return reply(200,{members:[...byEmail.values()],status_counts:total.results,sources});
  }
  if(request.method==='GET'&&new URL(request.url).searchParams.get('view')==='club-music'){
   const period=new URL(request.url).searchParams.get('period')||'30';
   const offsets={'7':'-6 days','30':'-29 days','90':'-89 days'};
   if(!Object.hasOwn(offsets,period))return reply(400,{error:'Invalid period'});
   await db.batch([db.prepare("CREATE TABLE IF NOT EXISTS club_preview_activity(email TEXT NOT NULL,track_id TEXT NOT NULL,day TEXT NOT NULL,starts INTEGER NOT NULL DEFAULT 0,last_played INTEGER NOT NULL,last_event TEXT NOT NULL,PRIMARY KEY(email,track_id,day))"),db.prepare("CREATE INDEX IF NOT EXISTS club_preview_day ON club_preview_activity(day,track_id)")]);
   const [summary,plays]=await db.batch([
    db.prepare("SELECT COALESCE(SUM(starts),0) AS starts,COUNT(DISTINCT email) AS listeners,COUNT(DISTINCT track_id) AS tracks,MIN(day) AS first_day FROM club_preview_activity WHERE day>=date('now',?)").bind(offsets[period]),
    db.prepare("SELECT track_id,SUM(starts) AS starts,COUNT(DISTINCT email) AS listeners,datetime(MAX(last_played),'unixepoch') AS last_played FROM club_preview_activity WHERE day>=date('now',?) GROUP BY track_id ORDER BY starts DESC,track_id").bind(offsets[period])
   ]);
   let favs=null,favSummary=null;
   try{const [a,b]=await db.batch([db.prepare("SELECT f.track_id,COUNT(*) AS favourites FROM member_favourites f JOIN members m ON m.email=f.email WHERE m.status='Active' GROUP BY f.track_id ORDER BY favourites DESC,f.track_id"),db.prepare("SELECT COUNT(*) AS saves,COUNT(DISTINCT f.email) AS members FROM member_favourites f JOIN members m ON m.email=f.email WHERE m.status='Active'")]);favs=a.results;favSummary=b.results[0]}catch{}
   return reply(200,{period,summary:summary.results[0],plays:plays.results,favourites:favs,favourite_summary:favSummary});
  }
  await db.prepare(`CREATE TABLE IF NOT EXISTS brysi_posts(
   id TEXT PRIMARY KEY,kind TEXT,title TEXT,details TEXT,day TEXT,link TEXT,published INTEGER,revision INTEGER)`).run();
  if(request.method==='GET'){
   const {results:posts}=await db.prepare("SELECT * FROM brysi_posts ORDER BY day DESC,title").all();
   const queries={
    members:"SELECT count(*) n FROM members WHERE status='Active'",
    invited:"SELECT count(*) n FROM members WHERE status='Invited'",
    links:"SELECT count(*) n FROM member_invites WHERE accepted IS NULL AND revoked IS NULL AND expires>CURRENT_TIMESTAMP",
    audio:"SELECT count(*) n FROM member_audio_catalogue WHERE enabled=1",
    registered:"SELECT count(*) n FROM member_audio_catalogue",
    scheduled:"SELECT count(*) n FROM mix_requests WHERE status='Scheduled'",
    pending:"SELECT count(*) n FROM mix_requests WHERE status='Pending'",
    sessions:"SELECT count(*) n FROM club_sessions WHERE created>=unixepoch()-604800",
    listeners:"SELECT count(DISTINCT email) n FROM club_sessions WHERE created>=unixepoch()-604800",
    mixes:"SELECT count(*) n FROM mix_requests WHERE datetime(created_at)>=datetime('now','-7 days')",
    joined:"SELECT count(*) n FROM members WHERE datetime(created_at)>=datetime('now','-7 days')",
    daily:"SELECT day,n FROM brysi_views WHERE day>=date('now','-6 days') ORDER BY day"
   };
   const stats={};
   await Promise.all(Object.entries(queries).map(async([key,q])=>{
     try{stats[key]=key==='daily'?(await db.prepare(q).all()).results:(await db.prepare(q).first()).n;}
     catch{stats[key]=null;}
   }));
   return reply(200,{stats,posts});
  }
  if(request.method!=='POST'||request.headers.get('Origin')!=='https://'+host||request.headers.get('Content-Type')!=='application/json')return reply(403,{error:'Invalid request'});
  const b=await request.json().catch(()=>null);
  if(!b||!['event','notice'].includes(b.kind)||typeof b.published!=='boolean'||!Number.isSafeInteger(b.revision)||
    ['title','day','link','details'].some(k=>typeof b[k]!=='string')||!b.title.trim()||b.title.length>100||b.details.length>400||b.link.length>500)
    return reply(400,{error:'Check the title and details.'});
  if(b.link){let u;try{u=new URL(b.link)}catch{}if(u?.protocol!=='https:'||u.username||u.password)return reply(400,{error:'Use a valid HTTPS link.'});}
  if(b.kind==='event'&&(!/^\d{4}-\d\d-\d\d$/.test(b.day)||!Number.isFinite(Date.parse(b.day))||new Date(b.day).toISOString().slice(0,10)!==b.day))
    return reply(400,{error:'Enter a valid event date.'});
  const id=b.kind==='notice'?'notice':b.id||crypto.randomUUID();
  if(b.kind==='event'&&(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)))return reply(400,{error:'Invalid event.'});
  const values=[b.title.trim(),b.details.trim(),b.kind==='event'?b.day:'',b.link.trim(),Number(b.published)];
  const result=b.revision===0?
    await db.prepare("INSERT OR IGNORE INTO brysi_posts(title,details,day,link,published,id,kind,revision) VALUES(?,?,?,?,?,?,?,1)").bind(...values,id,b.kind).run():
    await db.prepare("UPDATE brysi_posts SET title=?,details=?,day=?,link=?,published=?,revision=revision+1 WHERE id=? AND kind=? AND revision=?").bind(...values,id,b.kind,b.revision).run();
  return result.meta.changes?reply(200,{id}):reply(409,{error:'This item changed. Refresh before editing again.'});
 }catch{return reply(503,{error:'Control Centre unavailable.'});}
}
