// Exact origins only. Preview continues working with its existing Cloudflare settings.
export const PREVIEW_ORIGIN='https://v2-2-live-experience.djbrysi-website.pages.dev';
export const RELEASE_PREVIEW_ORIGIN='https://release-live-experience.djbrysi-website.pages.dev';
export const CLUB_PREVIEW_ORIGIN='https://release-club-brysi.djbrysi-website.pages.dev';
export const PRODUCTION_ORIGIN='https://www.djbrysi.co.uk';
// The bare domain serves the same project, but every production gate needs the exact www origin.
const BARE_HOST='djbrysi.co.uk';
export function canonicalRedirect(request){
 const url=new URL(request.url);if(url.hostname!==BARE_HOST)return null;
 // Built from the fixed production origin, so a crafted path cannot redirect to another site.
 // The one-hour cache keeps a rollback practical.
 return new Response(null,{status:['GET','HEAD'].includes(request.method)?301:308,headers:{Location:PRODUCTION_ORIGIN+url.pathname+url.search,'Cache-Control':'public, max-age=3600'}});
}
export function deployment(request,env={}){
 const origin=new URL(request.url).origin;
 if(origin===CLUB_PREVIEW_ORIGIN&&env.BRYSI_DEPLOYMENT!=='production'&&env.BRYSI_CLUB_PREVIEW_ENABLED==='1')return 'preview';
 if(origin===RELEASE_PREVIEW_ORIGIN&&env.BRYSI_DEPLOYMENT!=='production'&&env.BRYSI_LIVE_PREVIEW_ENABLED==='1')return 'preview';
 if(origin===PREVIEW_ORIGIN&&env.BRYSI_DEPLOYMENT!=='production')return 'preview';
 if(origin===PRODUCTION_ORIGIN&&env.BRYSI_DEPLOYMENT==='production'&&env.BRYSI_RELEASE_ENABLED==='1')return 'production';
 return null;
}
export const allowedOrigin=(request,env)=>deployment(request,env)?new URL(request.url).origin:null;
export const previewOnly=(request,env)=>deployment(request,env)==='preview';

