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
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const key=t=>JSON.stringify([String(t.artist).trim().toLowerCase(),String(t.title).trim().toLowerCase()]);
async function table(env){await env.DB.prepare('CREATE TABLE IF NOT EXISTS pier_track_approvals (archive_key TEXT PRIMARY KEY, track_id TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)').run()}
export async function onRequestGet({request,env}){try{if(new URL(request.url).hostname!==host)return reply(403,{error:'Preview only'});await table(env);const {results}=await env.DB.prepare('SELECT archive_key,track_id FROM pier_track_approvals').all();return reply(200,{approved:Object.fromEntries(results.map(r=>[r.archive_key,r.track_id]))})}catch{return reply(500,{error:'Database unavailable'})}}
export async function onRequestPost({request,env}){try{if(request.headers.get('Origin')!==new URL(request.url).origin||!await authorized(request))return reply(403,{error:'Administrator authentication required'})}catch{return reply(403,{error:'Authentication failed'})}try{const raw=await request.text();if(raw.length>100000)return reply(413,{error:'Too large'});const d=JSON.parse(raw);if(!Array.isArray(d.changes)||!d.changes.length||d.changes.length>100)return reply(400,{error:'Invalid batch'});const [ar,cr]=await Promise.all([env.ASSETS.fetch(new URL('/pier-archive.json',request.url)),env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url))]);if(!ar.ok||!cr.ok)throw Error();const archive=await ar.json(),catalogue=await cr.json();const keys=new Set(archive.tracks.map(key)),ids=new Set(catalogue.map(t=>String(t.id)));for(const x of d.changes){if(!x||typeof x.key!=='string'||!keys.has(x.key)||!(x.id===null||typeof x.id==='string'&&ids.has(x.id)))return reply(400,{error:'Invalid archive track or catalogue ID'})}await table(env);await env.DB.batch(d.changes.map(x=>x.id===null?env.DB.prepare('DELETE FROM pier_track_approvals WHERE archive_key=?').bind(x.key):env.DB.prepare('INSERT INTO pier_track_approvals (archive_key,track_id) VALUES (?,?) ON CONFLICT(archive_key) DO UPDATE SET track_id=excluded.track_id,updated_at=CURRENT_TIMESTAMP').bind(x.key,x.id)));return reply(200,{saved:true})}catch{return reply(500,{error:'Unable to save mappings'})}}
