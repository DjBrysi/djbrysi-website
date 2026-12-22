export async function onRequest({request,env,data:auth}){
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
const email=auth?.clubEmail;if(!email)return reply(403,{error:'Member authentication required'});
if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
if(request.method==='POST'&&request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
try{
await env.CLUB_DB.prepare('CREATE TABLE IF NOT EXISTS member_favourites (email TEXT NOT NULL, track_id TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(email,track_id))').run();
if(request.method==='POST'){
const raw=await request.text();if(raw.length>1024)return reply(413,{error:'Request too large'});
let d;try{d=JSON.parse(raw)}catch{return reply(400,{error:'Invalid JSON'})}
if(!d||typeof d.id!=='string'||!/^\d{1,20}$/.test(d.id)||!['add','remove'].includes(d.action))return reply(400,{error:'Invalid track'});
if(d.action==='add'){
const res=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));if(!res.ok)throw Error('Catalogue unavailable');const catalogue=await res.json();const tracks=Array.isArray(catalogue)?catalogue:catalogue.tracks;if(!Array.isArray(tracks)||!tracks.some(t=>String(t.id)===d.id))return reply(400,{error:'Unknown track'});
await env.CLUB_DB.prepare('INSERT OR IGNORE INTO member_favourites(email,track_id) SELECT ?,? WHERE (SELECT COUNT(*) FROM member_favourites WHERE email=?)<500').bind(email,d.id,email).run();
}else await env.CLUB_DB.prepare('DELETE FROM member_favourites WHERE email=? AND track_id=?').bind(email,d.id).run();
}
const {results}=await env.CLUB_DB.prepare('SELECT track_id FROM member_favourites WHERE email=? ORDER BY created_at DESC,track_id LIMIT 500').bind(email).all();return reply(200,{ids:results.map(x=>x.track_id)});
}catch{return reply(503,{error:'Favourites unavailable'});}
}
