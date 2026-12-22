// Active membership is validated by the existing members middleware.
const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
const badges=[
 {id:'member',name:'Club Member',icon:'🎧',group:'Club',metric:'member',target:1,description:'Activate your Club Brysi membership.'},
 {id:'regular',name:'Club Regular',icon:'🥈',group:'Club',metric:'days',target:30,description:'Be a member for 30 days.'},
 {id:'legend',name:'Club Legend',icon:'🏆',group:'Club',metric:'days',target:365,description:'Be a member for one year.'},
 {id:'first-fav',name:'First Favourite',icon:'❤️',group:'Your crate',metric:'favourites',target:1,description:'Save your first favourite track.'},
 {id:'crate',name:'Crate Digger',icon:'💿',group:'Your crate',metric:'favourites',target:10,description:'Build a crate of 10 favourite tracks.'},
 {id:'collector',name:'Track Collector',icon:'📀',group:'Your crate',metric:'favourites',target:50,description:'Save 50 favourite tracks.'},
 {id:'vault',name:'Vinyl Vault',icon:'🔥',group:'Your crate',metric:'favourites',target:100,description:'Save 100 favourite tracks.'},
 {id:'first-mix',name:'Mix Maker',icon:'🎛️',group:'Your mixes',metric:'requests',target:1,description:'Submit your first personalised mix request.'},
 {id:'mix-ready',name:'Mix Complete',icon:'▶️',group:'Your mixes',metric:'completed',target:1,description:'Receive your first completed mix.'},
 {id:'mix-regular',name:'Mix Regular',icon:'💽',group:'Your mixes',metric:'completed',target:3,description:'Receive three completed mixes.'},
 {id:'first-vote',name:'Have Your Say',icon:'🗳️',group:'Club polls',metric:'votes',target:1,description:'Cast your first Club poll vote.'},
 {id:'club-voice',name:'Club Voice',icon:'🎤',group:'Club polls',metric:'votes',target:5,description:'Vote in five different Club polls.'}
];
export async function onRequestGet({env,data}){
 const email=data?.clubEmail;if(!email)return reply(401,{error:'Member sign-in required'});
 const db=env.CLUB_DB;
 try{
  const member=await db.prepare("SELECT CAST(julianday('now')-julianday(created_at) AS INTEGER) AS days FROM members WHERE email=? AND status='Active'").bind(email).first();
  if(!member)return reply(403,{error:'Active membership required'});
  await db.prepare("CREATE TABLE IF NOT EXISTS member_achievements(email TEXT NOT NULL,badge_id TEXT NOT NULL,earned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(email,badge_id))").run();
  const countQueries={
   favourites:"SELECT COUNT(*) AS n FROM member_favourites WHERE email=?",
   requests:"SELECT COUNT(*) AS n FROM mix_requests WHERE lower(email)=?",
   completed:"SELECT COUNT(*) AS n FROM mix_requests WHERE lower(email)=? AND status='Completed'",
   votes:"SELECT COUNT(DISTINCT poll_id) AS n FROM club_poll_votes WHERE email=?"
  };
  const stats={member:1,days:Number.isInteger(member.days)?Math.max(0,member.days):null};
  await Promise.all(Object.entries(countQueries).map(async([k,q])=>{try{const r=await db.prepare(q).bind(email).first();stats[k]=Number.isSafeInteger(r?.n)&&r.n>=0?r.n:null}catch{stats[k]=null}}));
  const earned=badges.filter(b=>stats[b.metric]!==null&&stats[b.metric]>=b.target);
  if(earned.length)await db.batch(earned.map(b=>db.prepare("INSERT OR IGNORE INTO member_achievements(email,badge_id) VALUES(?,?)").bind(email,b.id)));
  const {results}=await db.prepare("SELECT badge_id,earned_at FROM member_achievements WHERE email=?").bind(email).all();
  const existing=new Map(results.map(x=>[x.badge_id,x.earned_at]));
  const achievements=badges.map(b=>({...b,progress:stats[b.metric],earned_at:existing.get(b.id)||null}));
  return reply(200,{achievements,earned:achievements.filter(b=>b.earned_at).length,total:achievements.length});
 }catch{return reply(503,{error:'Achievements unavailable'});}
}
