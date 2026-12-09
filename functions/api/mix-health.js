export async function onRequestGet({env}) {
 const reply=(ready,stage)=>new Response(JSON.stringify({ready,stage}),{status:ready?200:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
 if (!env.DB || typeof env.DB.prepare !== 'function') return reply(false,'binding_missing');
 try { await env.DB.prepare('SELECT 1').first(); } catch { return reply(false,'database_query_failed'); }
 try { await env.DB.prepare('SELECT id FROM mix_requests LIMIT 0').all(); } catch { return reply(false,'schema_query_failed'); }
 return reply(true,'connected');
}
