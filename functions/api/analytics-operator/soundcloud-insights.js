import {analyticsOperatorAuthorized} from '../../_shared/analytics-operator-auth.js';
import {handleInsights} from '../../_shared/soundcloud-insights.js';
export async function onRequest(context){
 const {request,env}=context;
 if(!await analyticsOperatorAuthorized(request,env))return Response.json({error:'Analytics operator authentication required'},{status:403,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}});
 const response=await handleInsights(context,{operator:true});
 const headers=new Headers(response.headers);headers.set('X-Robots-Tag','noindex, nofollow');
 return new Response(response.body,{status:response.status,headers});
}
