const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
export async function onRequest({request,env,data}){
 const email=data?.clubEmail;if(!email)return reply(403,{error:'Member authentication required'});
 if(!['GET','POST'].includes(request.method))return reply(405,{error:'Method not allowed'});
 if(request.method==='POST'&&(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('Content-Type')?.split(';')[0].trim()!=='application/json'))return reply(403,{error:'Invalid request'});
 try{
  const db=env.CLUB_DB;
  await db.prepare("CREATE TABLE IF NOT EXISTS club_playlists(email TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,track_ids TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(email,id))").run();
  let changedId=null;
  if(request.method==='POST'){
   const raw=await request.text();if(raw.length>4096)return reply(413,{error:'Request too large'});
   let p;try{p=JSON.parse(raw)}catch{return reply(400,{error:'Invalid JSON'})}
   if(!p||!['create','update','delete'].includes(p.action))return reply(400,{error:'Invalid action'});
   if(p.action!=='create'&&(!validId(p.id)||!Number.isSafeInteger(p.version)||p.version<1))return reply(400,{error:'Invalid playlist version'});
   if(p.action==='delete'){
    const row=await db.prepare('DELETE FROM club_playlists WHERE email=? AND id=? AND version=?').bind(email,p.id,p.version).run();
    if(row.meta.changes!==1)return reply(409,{error:'Playlist changed or no longer exists. Refresh and try again.'});
   }else{
    const name=typeof p.name==='string'?p.name.trim():'',ids=p.track_ids;
    if(!name||name.length>100||!Array.isArray(ids)||ids.length<1||ids.length>30||ids.some(i=>typeof i!=='string'||!/^\d{1,20}$/.test(i))||new Set(ids).size!==ids.length)return reply(400,{error:'Enter a name and select 1–30 different catalogue tracks.'});
    const res=await env.ASSETS.fetch(new URL('/brysi-catalogue.json',request.url));if(!res.ok)throw Error('Catalogue unavailable');
    const json=await res.json(),tracks=Array.isArray(json)?json:json.tracks;if(!Array.isArray(tracks))throw Error('Catalogue unavailable');
    const known=new Set(tracks.map(t=>String(t.id)));if(ids.some(i=>!known.has(i)))return reply(400,{error:'One or more tracks are no longer in the catalogue.'});
    const encoded=JSON.stringify(ids);
    if(p.action==='create'){
     changedId=crypto.randomUUID();
     const row=await db.prepare('INSERT INTO club_playlists(email,id,name,track_ids) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM club_playlists WHERE email=?)<30').bind(email,changedId,name,encoded,email).run();
     if(row.meta.changes!==1)return reply(409,{error:'You can save up to 30 playlists.'});
    }else{
     changedId=p.id;
     const row=await db.prepare('UPDATE club_playlists SET name=?,track_ids=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE email=? AND id=? AND version=?').bind(name,encoded,email,p.id,p.version).run();
     if(row.meta.changes!==1)return reply(409,{error:'Playlist changed or no longer exists. Refresh and reopen it before saving.'});
    }
   }
  }
  const {results}=await db.prepare('SELECT id,name,track_ids,version,updated_at FROM club_playlists WHERE email=? ORDER BY updated_at DESC,id LIMIT 30').bind(email).all();
  return reply(200,{playlists:results.map(r=>({...r,track_ids:JSON.parse(r.track_ids)})),changed_id:changedId});
 }catch{return reply(503,{error:'Playlists unavailable. Please try again.'});}
}

