/* Display-only catalogue formatting. Original IDs, titles and artists remain untouched. */
(()=>{
'use strict';
const clean=s=>String(s??'').trim().replace(/\s+/g,' ');
const comparable=s=>clean(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const unknown=s=>!s||/^(unknown(?: artist)?|artist not specified)$/i.test(s);
const cache=new WeakMap();
window.brysiTrackDisplay=function(track){
 if(cache.has(track))return cache.get(track);
 const rawArtist=clean(track.artist),rawTitle=clean(track.title);let artist=unknown(rawArtist)?'':rawArtist,title=rawTitle,code='';
 // These two catalogue prefixes are unambiguous in the existing library.
 const prefix=title.match(/^((?:ACDIG|FREEDL)\d{2,})(?=\s|_|[-–—])/i);
 if(prefix){const rest=title.slice(prefix[0].length).replace(/^[\s_]+/,'').replace(/^[-–—]\s*/,'').trim();if(rest){code=prefix[1].toUpperCase();title=rest}}
 // Only decode underscore separators when the filename exposes an explicit artist/title delimiter.
 if(!artist&&/_+[-–—]_+/.test(title))title=clean(title.replace(/_+/g,' '));
 const divider=title.match(/\s+[-–—]\s+/);
 if(divider){
  const left=title.slice(0,divider.index).trim(),right=title.slice(divider.index+divider[0].length).trim();
  if(left&&right){
   if(artist&&comparable(left)===comparable(artist))title=right;
   else if(!artist&&!/[\[\]()]/.test(left)&&!/^https?:\/\//i.test(left)){artist=left;title=right}
  }
 }
 const display={artist,title:title||rawTitle||'Untitled',code};
 display.label=(artist?artist+' — ':'')+display.title;
 display.search=[rawArtist,rawTitle,display.artist,display.title,code].join(' ').toLowerCase();
 cache.set(track,display);return display;
};
})();