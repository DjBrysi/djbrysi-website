// Owner-only: the live archive page and player, pointed at the owner test audio route. The public files stay unchanged.
import {authorized} from '../_shared/admin-auth.js';
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
const page=(status,html)=>new Response(html,{status,headers});
const main=/<main(?:\s[^>]*)?>/;
const tag=/<script src="\/pier-cd-player\.js[^"]*" defer><\/script>/,memberApi="const api='/api/members/pier-cds',";
const banner='<article id="owner-test"><b>Owner test</b><p>This is the real member player, but only you can open this page. It plays CDs that have a streaming permission recorded. Members cannot hear them while member playback is off.</p><a href="/mix-admin/pier-cds">← Pier CD Upload Centre</a></article>';
export async function onRequest({request,env}){
 if(!await authorized(request,env))return page(403,'Administrator authentication required');
 if(!['GET','HEAD'].includes(request.method))return page(405,'Method not allowed');
 const [archive,player]=await Promise.all(['/pier-archive','/pier-cd-player.js'].map(p=>env.ASSETS.fetch(new URL(p,request.url))));
 if(!archive.ok||!player.ok)return page(503,'Pier archive unavailable');
 const html=await archive.text(),js=await player.text();
 if(!tag.test(html)||!html.includes('<head>')||!main.test(html)||!js.includes(memberApi))return page(503,'The member player has changed, so this test page needs updating');
 const script='<script>'+js.replace(memberApi,()=>"const api='/api/mix-admin/pier-test',")+'</script>';
 return page(200,html.replace(tag,()=>script).replace('<head>',()=>'<head><base href="/pier-archive">').replace(main,m=>m+banner));
}
