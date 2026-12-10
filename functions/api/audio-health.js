export async function onRequestGet({request,env}) {
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'};
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(new URL(request.url).hostname!=='v2-2-live-experience.djbrysi-website.pages.dev')return reply({error:'Not found'},404);
 if(!env.AUDIO_PREVIEWS)return reply({connected:false,error:'Preview R2 binding missing'},503);
 try {await env.AUDIO_PREVIEWS.head('__brysi_connection_probe__');return reply({connected:true,storage:'R2'});}
 catch {return reply({connected:false,error:'R2 connection failed'},503);}
}
