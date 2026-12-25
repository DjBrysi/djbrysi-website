import {stream,MAX_BYTES as SINGLE_MAX_BYTES,json,validId} from './pier-cds.js';
export {SINGLE_MAX_BYTES,json,validId};
export const MAX_BYTES=500000000, CHUNK_BYTES=10*1024*1024;
export const artworks=['logo','pier-1','favourites'];
export const genres=['Trance','Bounce','Old Skool','House','Techno','Classics','Other'];
export const key=id=>'brysi-mixes/'+id+'.mp3';
export const setup=env=>env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS brysi_mixes (id TEXT PRIMARY KEY,title TEXT NOT NULL,genre TEXT NOT NULL,artwork TEXT NOT NULL,bytes INTEGER NOT NULL,approved INTEGER NOT NULL DEFAULT 0,evidence TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL DEFAULT (unixepoch()))`).run();
export function metadata(url){const title=(url.searchParams.get('title')||'').trim(),genre=url.searchParams.get('genre'),artwork=url.searchParams.get('artwork');return title&&title.length<=140&&genres.includes(genre)&&artworks.includes(artwork)?{title,genre,artwork}:null;}
export const play=(request,env,row)=>stream(request,env,{id:row.id,bytes:row.bytes,key:key(row.id)},MAX_BYTES);

export const setupUploads=env=>env.CLUB_DB.prepare(`CREATE TABLE IF NOT EXISTS brysi_mix_uploads (id TEXT PRIMARY KEY, upload_id TEXT NOT NULL,title TEXT NOT NULL,genre TEXT NOT NULL,artwork TEXT NOT NULL,bytes INTEGER NOT NULL,created_at INTEGER NOT NULL DEFAULT (unixepoch()))`).run();
export function expectedPart(size,n){if(!Number.isSafeInteger(size)||size<1||size>MAX_BYTES||!Number.isInteger(n)||n<1||n>Math.ceil(size/CHUNK_BYTES))return 0;return Math.min(CHUNK_BYTES,size-(n-1)*CHUNK_BYTES);}
export function validParts(parts,size){return Array.isArray(parts)&&size>0&&size<=MAX_BYTES&&parts.length===Math.ceil(size/CHUNK_BYTES)&&parts.every((p,i)=>p&&p.partNumber===i+1&&typeof p.etag==='string'&&p.etag.length>0&&p.etag.length<=128);}

export const setupRecordingTypes=env=>env.CLUB_DB.prepare("CREATE TABLE IF NOT EXISTS brysi_recording_types (id TEXT PRIMARY KEY,kind TEXT NOT NULL DEFAULT 'mix')").run();
export const setupBackCovers=env=>env.CLUB_DB.prepare('CREATE TABLE IF NOT EXISTS brysi_back_covers (id TEXT PRIMARY KEY)').run();
export const artworkKey=(id,side='front')=>'brysi-artwork/'+id+(side==='back'?'/back':'');
// Small display copies live beside the originals, which are only removed when the owner deletes the recording.
export const SMALL_MAX_BYTES=600000;
export const smallArtworkKey=(id,side='front')=>'brysi-artwork-small/'+id+(side==='back'?'/back':'');
export function imageType(bytes){
 const b=new Uint8Array(bytes),match=(offset,values)=>values.every((v,i)=>b[offset+i]===v);
 if(b.length<12)return null;
 if(match(0,[255,216,255])&&match(b.length-2,[255,217]))return 'image/jpeg';
 if(match(0,[137,80,78,71,13,10,26,10]))return 'image/png';
 if(match(0,[82,73,70,70])&&match(8,[87,69,66,80]))return 'image/webp';
 return null;
}
// A small copy is only used while it matches the current original, so replaced artwork never shows an old cover.
async function smallArtwork(env,id,side){
 const [small,original]=await Promise.all([env.PIER_CD_AUDIO.get(smallArtworkKey(id,side)),env.PIER_CD_AUDIO.head(artworkKey(id,side))]);
 return small&&original&&small.customMetadata?.source===original.etag?small:null;
}
export async function storeSmallArtwork(env,id,side,bytes,type){
 const original=await env.PIER_CD_AUDIO.head(artworkKey(id,side));if(!original)return false;
 await env.PIER_CD_AUDIO.put(smallArtworkKey(id,side),bytes,{httpMetadata:{contentType:type},customMetadata:{source:original.etag}});return true;
}
// cache is for approved, public artwork only: the visitor's own browser may reuse it for up to an hour.
export async function getArtwork(request,env,id,side='front',{small=false,cache=false}={}){
 const copy=small?await smallArtwork(env,id,side):null,obj=copy||await env.PIER_CD_AUDIO.get(artworkKey(id,side));if(!obj)return json({error:'Artwork not found'},404);
 const type=obj.httpMetadata?.contentType;if(!['image/jpeg','image/png','image/webp'].includes(type))return json({error:'Artwork not found'},404);
 const headers={'Content-Type':type,'Content-Length':String(obj.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'X-Artwork-Size':copy?'small':'original'};
 if(cache&&obj.httpEtag){
  headers['Cache-Control']=small&&!copy?'private, no-cache':'private, max-age=3600';headers.ETag=obj.httpEtag;
  const plain=tag=>tag.trim().replace(/^W\//,''),known=(request.headers.get('If-None-Match')||'').split(',').map(plain);
  if(known.includes(plain(obj.httpEtag))){delete headers['Content-Length'];return new Response(null,{status:304,headers});}
 }
 return new Response(request.method==='HEAD'?null:obj.body,{headers});
}
const waveKey=id=>'brysi-waveforms/'+id+'.json';
// Removes everything stored for one recording. Files go first and its row last, so a failure part-way can be tried again.
export async function deleteRecording(env,id){
 if(!validId(id))throw Error('Invalid recording');
 const files=[key(id),waveKey(id)];for(const side of ['front','back'])files.push(artworkKey(id,side),smallArtworkKey(id,side));
 for(;;){const {objects,truncated}=await env.PIER_CD_AUDIO.list({prefix:'brysi-artwork-previous/'+id+'/'});if(objects.length)await env.PIER_CD_AUDIO.delete(objects.map(o=>o.key));if(!truncated||!objects.length)break;}
 await env.PIER_CD_AUDIO.delete(files);
 await env.CLUB_DB.prepare('CREATE TABLE IF NOT EXISTS brysi_tracklist_history (id TEXT NOT NULL,tracks TEXT NOT NULL,replaced_at INTEGER NOT NULL DEFAULT (unixepoch()))').run();
 await env.CLUB_DB.batch(['brysi_mix_tracklists','brysi_tracklist_history','brysi_back_covers','brysi_recording_types','brysi_mixes'].map(table=>env.CLUB_DB.prepare('DELETE FROM '+table+' WHERE id=?').bind(id)));
}
// Small, non-audio visualisation only. The public route checks recording approval first.
export function validWaveform(w){
 if(!w||![1,2].includes(w.version)||!Number.isFinite(w.duration)||w.duration<=0||w.duration>86400||!Number.isInteger(w.bins)||w.bins<1||w.bins>(w.version===1?4096:100000))return false;
 const len=Math.ceil(w.bins/3)*4;
 for(const key of ['peak','low','high']){
  const value=w[key];if(typeof value!=='string'||value.length!==len||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))return false;
  try{if(atob(value).length!==w.bins)return false;}catch{return false;}
 }
 return true;
}
export async function storeWaveform(env,id,w){
 if(!validWaveform(w))return false;
 const {version,duration,bins,peak,low,high}=w;
 await env.PIER_CD_AUDIO.put(waveKey(id),JSON.stringify({version,duration,bins,peak,low,high}),{httpMetadata:{contentType:'application/json'}});return true;
}
export async function getWaveform(request,env,id){
 const obj=await env.PIER_CD_AUDIO.get(waveKey(id));if(!obj)return json({error:'Waveform not available'},404);
 return new Response(request.method==='HEAD'?null:obj.body,{headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
