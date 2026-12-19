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

export async function onRequest(context){
const {request,env}=context;
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
try{
const email=await authorized(request,env);
if(!email)return new Response('Member authentication required',{status:403,headers});
await env.DB.prepare("CREATE TABLE IF NOT EXISTS members (email TEXT PRIMARY KEY, display_name TEXT, status TEXT NOT NULL DEFAULT 'Invited' CHECK(status IN ('Invited','Active','Suspended')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
if(email==='brysi84@gmail.com')await env.DB.prepare("INSERT OR IGNORE INTO members(email,display_name,status) VALUES(?,?,'Active')").bind(email,'Brysi').run();
if(new URL(request.url).pathname==='/api/members/invite'){
  context.data.inviteEmail=email;
  return context.next();
}
const member=await env.DB.prepare("SELECT status FROM members WHERE email=?").bind(email).first();
if(member?.status!=='Active')return new Response('Active membership required',{status:403,headers});
}catch{return new Response('Member access unavailable',{status:503,headers});}
return context.next();
}

