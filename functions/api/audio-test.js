export async function onRequest({request,env}) {
 const headers=new Headers({'Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'});
 if(new URL(request.url).hostname!=='v2-2-live-experience.djbrysi-website.pages.dev')return new Response('Not found',{status:404,headers});
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers});
 if(!env.AUDIO_PREVIEWS)return new Response('Storage unavailable',{status:503,headers});
 const key='test/authorised-test.mp3';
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
