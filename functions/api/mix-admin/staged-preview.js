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
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const reply=(status,error)=>Response.json({error},{status,headers});
try{if(!await authorized(request))return reply(403,'Authentication required');}catch{return reply(403,'Authentication required');}
if(request.method!=='GET')return reply(405,'Method not allowed');
const id=new URL(request.url).searchParams.get('id')||'';
if(!/^\d{1,20}$/.test(id))return reply(400,'Invalid track ID');
try{
const prefix='staging/'+id+'/';
const page=await env.AUDIO_PREVIEWS.list({prefix,limit:100,include:['customMetadata']});
const valid=page.objects.filter(o=>/^[a-f0-9]{64}\.mp3$/.test(o.key.slice(prefix.length))&&o.size>0&&o.size<=1000000&&o.customMetadata?.sha256===o.key.slice(prefix.length,-4));
if(page.truncated||valid.length>1)return reply(409,'Multiple staged versions; resolve before playback');
if(!valid.length)return reply(404,'No staged preview');
const o=await env.AUDIO_PREVIEWS.get(valid[0].key);if(!o||o.size>1000000)return reply(404,'Preview unavailable');
const bytes=await o.arrayBuffer();
const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
if(hash!==valid[0].customMetadata.sha256)return reply(409,'Audio integrity check failed');
return new Response(bytes,{headers:{...headers,'Content-Type':'audio/mpeg','Content-Length':String(bytes.byteLength)}});
}catch{return reply(503,'Preview unavailable');}
}
