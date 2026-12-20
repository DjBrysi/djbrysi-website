const issuer='https://djbrysi-website-pages.cloudflareaccess.com';
const audience='7d9980056836d29edc3a8ab9dcea9cc386e668567b3e9074befa96510f27ba06';
const host='v2-2-live-experience.djbrysi-website.pages.dev';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
export async function authorized(request){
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

let token, expires=0, pending;
export async function getToken(env){
 if(token&&Date.now()<expires)return token;
 if(!pending)pending=(async()=>{
 const r=await fetch('https://secure.soundcloud.com/oauth/token',{method:'POST',headers:{Authorization:'Basic '+btoa(env.SC_CLIENT_ID+':'+env.SC_CLIENT_SECRET),'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:'grant_type=client_credentials'});
 if(!r.ok)throw Error('SoundCloud authentication HTTP '+r.status);
 const d=await r.json();if(!d.access_token)throw Error('Missing access token');token=d.access_token;expires=Date.now()+Math.max(0,(d.expires_in||3600)-120)*1000;return token;
 })().finally(()=>{pending=null});
 return pending;
}
export async function onRequestGet({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 if(!await authorized(request).catch(()=>false))return reply(403,{error:'Preview authentication required'});
 if(!env.SC_CLIENT_ID||!env.SC_CLIENT_SECRET)return reply(503,{error:'SoundCloud secrets missing',client_id_configured:!!env.SC_CLIENT_ID,client_secret_configured:!!env.SC_CLIENT_SECRET});
 try{
 const t=await getToken(env);
 const r=await fetch('https://api.soundcloud.com/resolve?url='+encodeURIComponent('https://soundcloud.com/brysi1'),{headers:{Authorization:'OAuth '+t,Accept:'application/json'}});
 if(!r.ok)return reply(502,{authenticated:true,error:'Profile lookup HTTP '+r.status});
 const p=await r.json();
 return reply(200,{authenticated:true,profile:{username:p.username,urn:p.urn,followers:p.followers_count??null,tracks:p.track_count??null,permalink:p.permalink_url}});
 }catch(e){return reply(502,{error:/^SoundCloud authentication HTTP \d+$/.test(e.message)?e.message:'SoundCloud connection failed'});}
}
