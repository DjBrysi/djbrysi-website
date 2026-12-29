import {authorized} from './soundcloud-test.js';
import {handleInsights} from '../_shared/soundcloud-insights.js';
export async function onRequest(context){
 if(!await authorized(context.request,context.env).catch(()=>false))return Response.json({error:'Preview authentication required'},{status:403,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 return handleInsights(context);
}
