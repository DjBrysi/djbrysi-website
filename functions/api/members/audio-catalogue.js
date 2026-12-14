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

export async function onRequestGet({request,env}){const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'}});let email;try{email=await authorized(request,env)}catch{}if(!email)return reply(403,{error:'Authentication required'});try{await env.DB.prepare('CREATE TABLE IF NOT EXISTS member_audio_catalogue (track_id TEXT PRIMARY KEY, sha256 TEXT NOT NULL, permission_evidence TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0)').run();const {results}=await env.DB.prepare('SELECT track_id FROM member_audio_catalogue WHERE enabled=1').all();return reply(200,{ids:results.map(r=>r.track_id)});}catch{return reply(503,{error:'Audio catalogue unavailable'});}}