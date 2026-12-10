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
export async function onRequest({request,env}) {
 const headers=new Headers({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'});
 if(new URL(request.url).hostname!=='v2-2-live-experience.djbrysi-website.pages.dev')return new Response('Not found',{status:404,headers});
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers});
 if(!env.AUDIO_PREVIEWS)return new Response('Storage unavailable',{status:503,headers});
 try {if(!await authorized(request))return new Response('Authentication required',{status:403,headers});} catch {return new Response('Authentication required',{status:403,headers});}
 const key='cleared/110028184/1b12d2fbf47da521c8956b0e4febdd7eec17192c0a35fa998bea55a261c23eb4.mp3';
 const meta=await env.AUDIO_PREVIEWS.head(key);
 if(!meta||meta.size>1000000||meta.size===0)return new Response('Test clip unavailable',{status:404,headers});
 headers.set('Content-Type','audio/mpeg');headers.set('Accept-Ranges','bytes');
 let offset=0,length=meta.size,status=200;
 const range=request.headers.get('Range');
 if(range&&request.method==='GET'){
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);
 if(!m||(!m[1]&&!m[2])){headers.set('Content-Range','bytes */'+meta.size);return new Response(null,{status:416,headers});}
 offset=m[1]?Number(m[1]):Math.max(0,meta.size-Number(m[2]));
 const end=m[1]&&m[2]?Math.min(Number(m[2]),meta.size-1):meta.size-1;
 if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(end)||offset>=meta.size||end<offset){headers.set('Content-Range','bytes */'+meta.size);return new Response(null,{status:416,headers});}
 length=end-offset+1;status=206;headers.set('Content-Range','bytes '+offset+'-'+end+'/'+meta.size);
 }
 headers.set('Content-Length',String(length));
 if(request.method==='HEAD')return new Response(null,{headers});
 const obj=await env.AUDIO_PREVIEWS.get(key,{range:{offset,length},onlyIf:{etagMatches:meta.etag}});
 if(!obj||!obj.body)return new Response('Clip changed; retry',{status:409});
 return new Response(obj.body,{status,headers});
}
