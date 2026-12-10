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

export async function onRequestPost({request,env}){
 const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 try{
 if(request.headers.get('Origin')!==new URL(request.url).origin||!await authorized(request))return reply(403,{error:'Preview authentication required'});
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))return reply(415,{error:'JSON required'});
 const reader=request.body.getReader();let size=0,chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024){await reader.cancel();return reply(413,{error:'Too large'});}chunks.push(value);}
 const {reference}=JSON.parse(await new Blob(chunks).text());
 if(typeof reference!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(reference))return reply(404,{error:'Request not found'});
 const row=await env.DB.prepare('SELECT mix_name,status,track_count,scheduled_at,mix_type,mix_url FROM mix_requests WHERE id=?').bind(reference.toLowerCase()).first();
 if(!row)return reply(404,{error:'Request not found'});
 return reply(200,{mix_name:row.mix_name,status:row.status,track_count:row.track_count,scheduled_at:['Scheduled','Mixing'].includes(row.status)?row.scheduled_at:null,mix_type:row.mix_type,mix_url:row.status==='Completed'?row.mix_url:null});
 }catch{return reply(500,{error:'Unable to retrieve request'});}
}
