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
export async function onRequest({request,env}){
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
try{if(!await authorized(request))return reply(403,{error:'Authentication required'});}catch{return reply(403,{error:'Authentication required'});}
if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
if(request.method==='POST'&&request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
try{
await env.DB.prepare('CREATE TABLE IF NOT EXISTS member_audio_catalogue (track_id TEXT PRIMARY KEY, sha256 TEXT NOT NULL, permission_evidence TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0)').run();
if(request.method==='POST'){
const raw=await request.text();if(raw.length>12000)return reply(413,{error:'Request too large'});const d=JSON.parse(raw);
if(!d||typeof d.id!=='string'||!/^\d{1,20}$/.test(d.id))return reply(400,{error:'Invalid ID'});
if(d.action==='disable'){await env.DB.prepare('UPDATE member_audio_catalogue SET enabled=0 WHERE track_id=?').bind(d.id).run();}
else if(d.action==='register'){
if(typeof d.sha256!=='string'||!/^[a-f0-9]{64}$/.test(d.sha256)||typeof d.evidence!=='string'||!d.evidence.trim()||d.evidence.length>2000)return reply(400,{error:'Hash and permission evidence required'});
const c=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));if(!c.ok)throw Error();const tracks=await c.json();if(!tracks.some(t=>String(t.id)===d.id))return reply(400,{error:'Unknown track'});
const o=await env.AUDIO_PREVIEWS.head('cleared/'+d.id+'/'+d.sha256+'.mp3');if(!o||o.size<1||o.size>1000000)return reply(400,{error:'Matching R2 object unavailable'});
await env.DB.prepare('INSERT INTO member_audio_catalogue(track_id,sha256,permission_evidence,enabled) VALUES(?,?,?,0) ON CONFLICT(track_id) DO UPDATE SET sha256=excluded.sha256,permission_evidence=excluded.permission_evidence,enabled=0').bind(d.id,d.sha256,d.evidence.trim()).run();if(d.compact===true)return reply(200,{registered:true});
}else if(d.action==='enable'){
if(d.confirm!==true)return reply(400,{error:'Permission confirmation required'});
const row=await env.DB.prepare('SELECT * FROM member_audio_catalogue WHERE track_id=?').bind(d.id).first();if(!row||!row.permission_evidence||row.sha256!==d.sha256)return reply(400,{error:'Registration changed or missing'});
const o=await env.AUDIO_PREVIEWS.head('cleared/'+d.id+'/'+row.sha256+'.mp3');if(!o||o.size<1||o.size>1000000)return reply(400,{error:'Matching R2 object unavailable'});
if(d.compact===true&&row.permission_evidence!==d.evidence)return reply(409,{error:'Evidence changed'});
const update=await env.DB.prepare('UPDATE member_audio_catalogue SET enabled=1 WHERE track_id=? AND sha256=? AND permission_evidence=?').bind(d.id,row.sha256,row.permission_evidence).run();
if(d.compact===true)return update.meta.changes===1?reply(200,{enabled:true}):reply(409,{error:'Registration changed'});
}else return reply(400,{error:'Invalid action'});
}
const {results}=await env.DB.prepare('SELECT * FROM member_audio_catalogue ORDER BY track_id').all();return reply(200,{rows:results});
}catch{return reply(503,{error:'Audio management unavailable'});}
}