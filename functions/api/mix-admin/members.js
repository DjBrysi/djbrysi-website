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
export async function onRequestGet({request,env}){
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
try{if(!await authorized(request))return reply(403,{error:'Authentication required'});}catch{return reply(403,{error:'Authentication required'});}
try{
await env.DB.prepare("CREATE TABLE IF NOT EXISTS members (email TEXT PRIMARY KEY, display_name TEXT, status TEXT NOT NULL DEFAULT 'Invited' CHECK(status IN ('Invited','Active','Suspended')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
await env.DB.prepare("INSERT OR IGNORE INTO members(email,display_name,status) VALUES(?,?,'Active')").bind('brysi84@gmail.com','Brysi').run();
const {results}=await env.DB.prepare("WITH history AS (SELECT lower(trim(email)) AS email, count(*) AS request_count, min(created_at) AS first_request, max(created_at) AS last_request FROM mix_requests WHERE email IS NOT NULL AND trim(email)<>'' GROUP BY lower(trim(email))), addresses AS (SELECT email FROM members UNION SELECT email FROM history) SELECT a.email,m.display_name,coalesce(m.status,'Unregistered') AS status,m.created_at AS joined_at,coalesce(h.request_count,0) AS request_count,h.first_request,h.last_request FROM addresses a LEFT JOIN members m ON m.email=a.email LEFT JOIN history h ON h.email=a.email ORDER BY a.email").all();
const email=new URL(request.url).searchParams.get('email');
if(email){const {results:requests}=await env.DB.prepare("SELECT id,mix_name,status,track_count,created_at,scheduled_at FROM mix_requests WHERE lower(trim(email))=? ORDER BY created_at DESC LIMIT 100").bind(email.trim().toLowerCase()).all();return reply(200,{requests});}
return reply(200,{members:results});
}catch{return reply(503,{error:'Member directory unavailable'});}
}
