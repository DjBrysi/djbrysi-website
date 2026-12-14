const issuer='https://djbrysi-website-pages.cloudflareaccess.com';
const host='v2-2-live-experience.djbrysi-website.pages.dev';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
async function authorized(request,env){
 const audience='b14c963a1b4c3fca36a86ab58d2edd9bc4832d988892403cb73c631cdf2ed735';if(!audience||new URL(request.url).hostname!==host)return false;
 const token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>16000)return false;
 const parts=token.split('.');if(parts.length!==3)return false;
 const [h,p,s]=parts;const header=json(h),claims=json(p);
 if(header.alg!=='RS256'||typeof header.kid!=='string')return false;
 const now=Date.now()/1000;
 if(claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(audience)||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now))||typeof claims.email!=='string'||!claims.email.includes('@'))return false;
 const response=await fetch(issuer+'/cdn-cgi/access/certs');if(!response.ok)return false;
 const keys=await response.json();const jwk=keys.keys?.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return false;
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p))?claims.email.toLowerCase():false;
}

export async function onRequest({request,env}){
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
let email;try{email=await authorized(request,env);}catch{}if(!email)return reply(403,{error:'Member authentication required'});
if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
if(request.method==='POST'&&request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{error:'Invalid origin'});
try{
await env.DB.prepare('CREATE TABLE IF NOT EXISTS member_favourites (email TEXT NOT NULL, track_id TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(email,track_id))').run();
if(request.method==='POST'){
const raw=await request.text();if(raw.length>1024)return reply(413,{error:'Request too large'});
let d;try{d=JSON.parse(raw)}catch{return reply(400,{error:'Invalid JSON'})}
if(!d||typeof d.id!=='string'||!/^\d{1,20}$/.test(d.id)||!['add','remove'].includes(d.action))return reply(400,{error:'Invalid track'});
if(d.action==='add'){
const res=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));if(!res.ok)throw Error('Catalogue unavailable');const catalogue=await res.json();const tracks=Array.isArray(catalogue)?catalogue:catalogue.tracks;if(!Array.isArray(tracks)||!tracks.some(t=>String(t.id)===d.id))return reply(400,{error:'Unknown track'});
await env.DB.prepare('INSERT OR IGNORE INTO member_favourites(email,track_id) SELECT ?,? WHERE (SELECT COUNT(*) FROM member_favourites WHERE email=?)<500').bind(email,d.id,email).run();
}else await env.DB.prepare('DELETE FROM member_favourites WHERE email=? AND track_id=?').bind(email,d.id).run();
}
const {results}=await env.DB.prepare('SELECT track_id FROM member_favourites WHERE email=? ORDER BY created_at DESC,track_id LIMIT 500').bind(email).all();return reply(200,{ids:results.map(x=>x.track_id)});
}catch{return reply(503,{error:'Favourites unavailable'});}
}