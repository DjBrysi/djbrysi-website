/* Recommendations use catalogue metadata, current favourites and personal preview starts. */
(()=>{
'use strict';
const key=s=>String(s||'').trim().normalize('NFKC').toLowerCase();
const attributes=t=>({artist:key(t.artist),genres:[...new Set((t.genres||[]).map(key).filter(Boolean))]});
window.brysiDiscover=function(catalogue,picks,saved,history){
 const byId=new Map(catalogue.map(t=>[String(t.id),t]));
 const listened=new Map(history.map(t=>[String(t.id),t]));
 const artists=new Map(),genres=new Map();
 const add=(map,k,w)=>{if(k)map.set(k,(map.get(k)||0)+w)};
 for(const id of new Set([...saved,...listened.keys()])){
  const track=byId.get(id);if(!track)continue;
  const a=attributes(track),h=listened.get(id);
  const weight=(saved.has(id)?5:0)+(h?Math.min(3,Math.max(1,Number(h.starts)||1)):0);
  add(artists,a.artist,weight);for(const g of a.genres)add(genres,g,weight/a.genres.length);
 }
 const result=[];
 for(const t of picks){
  if(saved.has(t.id)||listened.has(t.id))continue;
  const a=attributes(t),as=artists.get(a.artist)||0;
  const gs=a.genres.map(g=>({g,score:genres.get(g)||0})).sort((x,y)=>y.score-x.score);
  const best=gs[0];const score=as*3+(best?.score||0);
  if(!score)continue;
  result.push({...t,score,reason:as?'More from '+t.artist:'Matches your '+(t.genres.find(g=>key(g)===best.g)||'genre')+' taste'});
 }
 result.sort((a,b)=>b.score-a.score||a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
 // Diversify the first recommendations instead of flooding the list with one artist.
 const first=[],rest=[],counts=new Map();
 for(const t of result){const a=key(t.artist)||'track:'+t.id;const n=counts.get(a)||0;if(n<3){first.push(t);counts.set(a,n+1)}else rest.push(t)}
 return [...first,...rest].slice(0,60);
};
})();
