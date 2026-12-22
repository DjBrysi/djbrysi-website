import {stream,MAX_BYTES,json,validId} from './pier-cds.js';
export {MAX_BYTES,json,validId};
export const artworks=['logo','pier-1','favourites'];
export const genres=['Trance','Bounce','Classics','Other'];
export const key=id=>'brysi-mixes/'+id+'.mp3';
export const setup=env=>env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS brysi_mixes (id TEXT PRIMARY KEY,title TEXT NOT NULL,genre TEXT NOT NULL,artwork TEXT NOT NULL,bytes INTEGER NOT NULL,approved INTEGER NOT NULL DEFAULT 0,evidence TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL DEFAULT (unixepoch()))`).run();
export function metadata(url){const title=(url.searchParams.get('title')||'').trim(),genre=url.searchParams.get('genre'),artwork=url.searchParams.get('artwork');return title&&title.length<=140&&genres.includes(genre)&&artworks.includes(artwork)?{title,genre,artwork}:null;}
export const play=(request,env,row)=>stream(request,env,{id:row.id,bytes:row.bytes,key:key(row.id)});
