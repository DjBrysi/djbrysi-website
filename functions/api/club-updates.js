import {allowedOrigin} from '../_shared/deployment.js';
export async function onRequest({request,env}){
 if(!allowedOrigin(request,env))return new Response(null,{status:404});
 const db=env.CLUB_DB;
 if(request.method==='POST'){
   if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('X-Club-View')!=='home')return new Response(null,{status:403});
   await db.prepare('CREATE TABLE IF NOT EXISTS brysi_views(day TEXT PRIMARY KEY,n INTEGER)').run();
   await db.prepare("INSERT INTO brysi_views(day,n) VALUES(date('now'),1) ON CONFLICT(day) DO UPDATE SET n=n+1").run();
   return new Response(null,{status:204});
 }
 if(request.method!=='GET')return new Response(null,{status:405});
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const {results}=await db.prepare("SELECT title,details,kind,day,link FROM brysi_posts WHERE published=1 AND (kind='notice' OR day>=?) ORDER BY day,title").bind(today).all();
 return Response.json(results,{headers:{'Cache-Control':'no-store'}});
}
