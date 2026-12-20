import {allowedOrigin} from '../../_shared/deployment.js';
export async function onRequest({request,env,data:auth}) {
 const headers=new Headers({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'});
 if(!allowedOrigin(request,env))return new Response('Not found',{status:404,headers});
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers});
 if(!env.AUDIO_PREVIEWS)return new Response('Storage unavailable',{status:503,headers});
 try {if(!auth?.clubEmail)return new Response('Authentication required',{status:403,headers});} catch {return new Response('Authentication required',{status:403,headers});}
 const id=new URL(request.url).searchParams.get('id');let key='test/authorised-test.mp3';if(id===null&&new URL(request.url).origin!=='https://v2-2-live-experience.djbrysi-website.pages.dev')return new Response('Not found',{status:404,headers});
 if(id!==null){if(!/^\d{1,20}$/.test(id))return new Response('Not found',{status:404,headers});const row=await env.DB.prepare('SELECT sha256 FROM member_audio_catalogue WHERE track_id=? AND enabled=1').bind(id).first().catch(()=>null);if(!row||!/^[a-f0-9]{64}$/.test(row.sha256))return new Response('Not found',{status:404,headers});key='cleared/'+id+'/'+row.sha256+'.mp3';}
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
 if(!obj||!obj.body)return new Response('Clip changed; retry',{status:409,headers:{'Cache-Control':'private, no-store'}});
 return new Response(obj.body,{status,headers});
}
