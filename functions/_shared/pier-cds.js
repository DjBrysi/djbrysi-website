export const MAX_BYTES=90000000;
export const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
export const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export const storageKey=id=>'pier-cds/'+id+'.mp3';
export const setup=async env=>{await env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS pier_cd_audio (
id TEXT PRIMARY KEY, dj TEXT NOT NULL, volume TEXT NOT NULL, disc TEXT NOT NULL,
bytes INTEGER NOT NULL, timestamps TEXT NOT NULL DEFAULT '{}', evidence TEXT NOT NULL DEFAULT '',
approved INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL DEFAULT (unixepoch()))`).run();
 await env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS pier_cd_parts (cd_id TEXT NOT NULL, position INTEGER NOT NULL, bytes INTEGER NOT NULL, duration REAL NOT NULL, track_number TEXT NOT NULL DEFAULT '', PRIMARY KEY(cd_id,position))`).run();};
export async function edition(request,env,dj,volume,disc){
 if(!dj||!volume||dj.length>120||volume.length>120||!/^([1-9]|[1-9][0-9])$/.test(disc))return null;
 const resp=await env.ASSETS.fetch(new URL('/pier-archive.json',request.url));if(!resp.ok)throw Error('archive unavailable');
 const data=await resp.json(),normalize=r=>r.dj==='A Series / Danny Walsh'&&/^[1-5]$/.test(r.volume)?'A'+r.volume:String(r.volume);
 const same=r=>r.dj===dj&&normalize(r)===volume;
 if(![...data.releases,...data.tracks].some(same))return null;
 return data.tracks.filter(r=>same(r)&&String(r.disc)===disc);
}
export function validateTimes(raw,tracks){
 if(typeof raw!=='string'||raw.length>5000)throw Error('Invalid timestamps');
 const obj=JSON.parse(raw);if(!obj||Array.isArray(obj)||typeof obj!=='object')throw Error('Invalid timestamps');
 const allowed=new Set(tracks.map(t=>String(t.number))),out=Object.create(null);
 for(const [n,s] of Object.entries(obj)){if(!allowed.has(n)||!Number.isInteger(s)||s<0||s>14400)throw Error('Invalid timestamp');out[n]=s;}
 return JSON.stringify(out);
}
export function parseRange(range,size){
 if(!range)return {offset:0,length:size,status:200};
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return null;
 const a=m[1]?Number(m[1]):null,b=m[2]?Number(m[2]):null;
 if((a!==null&&!Number.isSafeInteger(a))||(b!==null&&!Number.isSafeInteger(b))||(a===null&&b===0))return null;
 const offset=a===null?Math.max(0,size-b):a,end=a!==null&&b!==null?Math.min(b,size-1):size-1;
 if(offset>=size||offset>end)return null;
 return {offset,length:end-offset+1,status:206};
}
export async function stream(request,env,row,maxBytes=MAX_BYTES){
 const h=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Disposition':'inline'});
 const key=row.key||storageKey(row.id),meta=await env.PIER_CD_AUDIO.head(key);
 if(!meta||meta.size!==row.bytes||meta.size<1||meta.size>maxBytes)return json({error:'Audio unavailable'},404);
 const r=parseRange(request.method==='HEAD'||request.headers.has('If-Range')?null:request.headers.get('Range'),meta.size);
 if(!r){h.set('Content-Range','bytes */'+meta.size);return new Response(null,{status:416,headers:h});}
 h.set('Content-Length',String(r.length));if(r.status===206)h.set('Content-Range','bytes '+r.offset+'-'+(r.offset+r.length-1)+'/'+meta.size);
 if(request.method==='HEAD')return new Response(null,{headers:h});
 const obj=await env.PIER_CD_AUDIO.get(key,{range:{offset:r.offset,length:r.length},onlyIf:{etagMatches:meta.etag}});
 if(!obj?.body)return json({error:'Audio changed; retry'},409);
 return new Response(obj.body,{status:r.status,headers:h});
}

export const partKey=(id,position)=>'pier-cds/'+id+'/track-'+position+'.mp3';
export const validPart=value=>/^[1-9][0-9]?$/.test(String(value));
export async function partsFor(env,id){
 const {results}=await env.CLUB_DB.prepare('SELECT position,bytes,duration,track_number FROM pier_cd_parts WHERE cd_id=? ORDER BY position').bind(id).all();
 return results;
}
export async function audioRow(env,row,part){
 const parts=await partsFor(env,row.id);
 if(!parts.length)return part===null?row:null;
 const p=parts.find(p=>String(p.position)===(part??'1'));
 return p?{id:row.id,bytes:p.bytes,key:partKey(row.id,p.position)}:null;
}
export function validateManifest(input,tracks){
 if(!Array.isArray(input)||input.length<1||input.length>40)throw Error('Choose 1–40 tracks');
 const allowed=new Set(tracks.map(t=>String(t.number))),seen=new Set(),times=Object.create(null);
 let elapsed=0,bytes=0;
 const parts=input.map((p,i)=>{
  const number=String(p.track_number??'');
  if(!Number.isSafeInteger(p.bytes)||p.bytes<1||p.bytes>MAX_BYTES||!Number.isFinite(p.duration)||p.duration<=0||p.duration>14400||elapsed+p.duration>14400||number&&(!allowed.has(number)||seen.has(number)))throw Error('Invalid track manifest');
  if(number){seen.add(number);times[number]=Math.floor(elapsed);}
  elapsed+=p.duration;bytes+=p.bytes;
  return {position:i+1,bytes:p.bytes,duration:p.duration,track_number:number};
 });
 return {parts,bytes,timestamps:JSON.stringify(times)};
}
export async function withParts(env,rows){const {results}=await env.CLUB_DB.prepare('SELECT cd_id,position,bytes,duration,track_number FROM pier_cd_parts ORDER BY position').all();const map=new Map();for(const {cd_id,...part} of results){if(!map.has(cd_id))map.set(cd_id,[]);map.get(cd_id).push(part);}return rows.map(row=>({...row,parts:map.get(row.id)||[]}));}
