import {deployment,RELEASE_PREVIEW_ORIGIN,CLUB_PREVIEW_ORIGIN} from './deployment.js';
const issuer="https://djbrysi-website-pages.cloudflareaccess.com";
const previewAudience="7d9980056836d29edc3a8ab9dcea9cc386e668567b3e9074befa96510f27ba06";
export const OWNER_EMAIL="brysi84@gmail.com";
export const ownerAccount=email=>typeof email==='string'&&email.toLowerCase()===OWNER_EMAIL;
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
export async function authorized(request,env){
 try{
 const mode=deployment(request,env);if(!mode)return false;
 const audience=mode==='preview'?([RELEASE_PREVIEW_ORIGIN,CLUB_PREVIEW_ORIGIN].includes(new URL(request.url).origin)?env?.BRYSI_LIVE_PREVIEW_AUDIENCE:previewAudience):env?.BRYSI_ACCESS_AUDIENCE;
 // Production must use a separately configured Access application, never the preview token audience.
 if(typeof audience!=='string'||!/^[a-f0-9]{64}$/.test(audience)||(mode==='production'&&audience===previewAudience))return false;
 const token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>16000)return false;
 const parts=token.split('.');if(parts.length!==3)return false;
 const [h,p,s]=parts;const header=json(h),claims=json(p);
 if(header.alg!=='RS256'||typeof header.kid!=='string')return false;
 const now=Date.now()/1000;
 if(claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(audience)||(mode==='production'&&claims.aud.includes(previewAudience))||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now))||!ownerAccount(claims.email))return false;
 const response=await fetch(issuer+'/cdn-cgi/access/certs');if(!response.ok)return false;
 const keys=await response.json();const jwk=keys.keys?.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return false;
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p));
 }catch{return false;}
}

