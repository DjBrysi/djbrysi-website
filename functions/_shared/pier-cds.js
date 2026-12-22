export const MAX_BYTES=90000000;
export const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
export const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export const storageKey=id=>'pier-cds/'+id+'.mp3';
export const setup=env=>env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS pier_cd_audio (
id TEXT PRIMARY KEY, dj TEXT NOT NULL, volume TEXT NOT NULL, disc TEXT NOT NULL,
bytes INTEGER NOT NULL, timestamps TEXT NOT NULL DEFAULT '{}', evidence TEXT NOT NULL DEFAULT '',
approved INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL DEFAULT (unixepoch()))`).run();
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
export async function stream(request,env,row){
 const h=new Headers({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Disposition':'inline'});
 const key=storageKey(row.id),meta=await env.PIER_CD_AUDIO.head(key);
 if(!meta||meta.size!==row.bytes||meta.size<1||meta.size>MAX_BYTES)return json({error:'Audio unavailable'},404);
 const r=parseRange(request.method==='HEAD'||request.headers.has('If-Range')?null:request.headers.get('Range'),meta.size);
 if(!r){h.set('Content-Range','bytes */'+meta.size);return new Response(null,{status:416,headers:h});}
 h.set('Content-Length',String(r.length));if(r.status===206)h.set('Content-Range','bytes '+r.offset+'-'+(r.offset+r.length-1)+'/'+meta.size);
 if(request.method==='HEAD')return new Response(null,{headers:h});
 const obj=await env.PIER_CD_AUDIO.get(key,{range:{offset:r.offset,length:r.length},onlyIf:{etagMatches:meta.etag}});
 if(!obj?.body)return json({error:'Audio changed; retry'},409);
 return new Response(obj.body,{status:r.status,headers:h});
}
