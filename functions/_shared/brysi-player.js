import {stream,MAX_BYTES as SINGLE_MAX_BYTES,json,validId} from './pier-cds.js';
export {SINGLE_MAX_BYTES,json,validId};
export const MAX_BYTES=500000000, CHUNK_BYTES=10*1024*1024;
export const artworks=['logo','pier-1','favourites'];
export const genres=['Trance','Bounce','Classics','Other'];
export const key=id=>'brysi-mixes/'+id+'.mp3';
export const setup=env=>env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS brysi_mixes (id TEXT PRIMARY KEY,title TEXT NOT NULL,genre TEXT NOT NULL,artwork TEXT NOT NULL,bytes INTEGER NOT NULL,approved INTEGER NOT NULL DEFAULT 0,evidence TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL DEFAULT (unixepoch()))`).run();
export function metadata(url){const title=(url.searchParams.get('title')||'').trim(),genre=url.searchParams.get('genre'),artwork=url.searchParams.get('artwork');return title&&title.length<=140&&genres.includes(genre)&&artworks.includes(artwork)?{title,genre,artwork}:null;}
export const play=(request,env,row)=>stream(request,env,{id:row.id,bytes:row.bytes,key:key(row.id)},MAX_BYTES);

export const setupUploads=env=>env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS brysi_mix_uploads (id TEXT PRIMARY KEY, upload_id TEXT NOT NULL,title TEXT NOT NULL,genre TEXT NOT NULL,artwork TEXT NOT NULL,bytes INTEGER NOT NULL,created_at INTEGER NOT NULL DEFAULT (unixepoch()))`).run();
export function expectedPart(size,n){if(!Number.isSafeInteger(size)||size<1||size>MAX_BYTES||!Number.isInteger(n)||n<1||n>Math.ceil(size/CHUNK_BYTES))return 0;return Math.min(CHUNK_BYTES,size-(n-1)*CHUNK_BYTES);}
export function validParts(parts,size){return Array.isArray(parts)&&size>0&&size<=MAX_BYTES&&parts.length===Math.ceil(size/CHUNK_BYTES)&&parts.every((p,i)=>p&&p.partNumber===i+1&&typeof p.etag==='string'&&p.etag.length>0&&p.etag.length<=128);}
