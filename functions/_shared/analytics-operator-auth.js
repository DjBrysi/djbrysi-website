import {deployment} from './deployment.js';
const issuer='https://djbrysi-website-pages.cloudflareaccess.com';
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
export const OPERATOR_PATH='/api/analytics-operator/soundcloud-insights';
// Deliberately independent of owner auth. Only this exact route may use this identity.
export async function analyticsOperatorAuthorized(request,env={}){
 try{
  if(deployment(request,env)!=='production'||new URL(request.url).pathname!==OPERATOR_PATH||
    env.BRYSI_CLUB_RELEASE_ENABLED!=='1'||env.BRYSI_ANALYTICS_OPERATOR_ENABLED!=='1')return false;
  const audience=env.BRYSI_ANALYTICS_OPERATOR_AUDIENCE,client=env.BRYSI_ANALYTICS_OPERATOR_CLIENT_ID;
  if(typeof audience!=='string'||!/^[a-f0-9]{64}$/.test(audience)||audience===env.BRYSI_ACCESS_AUDIENCE||
    typeof client!=='string'||!/^[a-f0-9]{32}\.access$/.test(client))return false;
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!token||token.length>16000)return false;
  const parts=token.split('.');if(parts.length!==3)return false;
  const [h,p,s]=parts,header=json(h),claims=json(p),now=Math.floor(Date.now()/1000);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||claims.type!=='app'||claims.iss!==issuer||
    !Array.isArray(claims.aud)||claims.aud.length!==1||claims.aud[0]!==audience||
    claims.common_name!==client||claims.sub!==''||claims.email!==undefined||
    !Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||
    claims.exp<=claims.iat||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)))return false;
  // Older Workers compatibility dates reject redirect:'error'. Never follow redirects.
  const response=await globalThis.fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual'});
  if(response.status>=300&&response.status<400||!response.ok)return false;
  const keys=await response.json(),jwk=keys.keys?.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)return false;
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p));
 }catch{return false;}
}
