export async function onRequestGet({env}) {
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Robots-Tag':'noindex'};
 try {
 if (!env.DB) throw new Error('Missing binding');
 await env.DB.prepare('SELECT id FROM mix_requests LIMIT 0').all();
 return new Response(JSON.stringify({ready:true}),{headers});
 } catch {
 return new Response(JSON.stringify({ready:false}),{status:503,headers});
 }
}
