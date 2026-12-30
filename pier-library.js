/* Shared, presentation-only helpers for the Pier archive and private upload centre. */
(function(root){
 'use strict';
 const names={'Ben T':'Ben Trengove','Mikey B':'Mikey B','Future Anthems / DJ Welly':'Future Anthems — DJ Welly','Klub Klassics / Ben T':'Klub Klassics — Ben Trengove','A Series / Danny Walsh':'Danny Walsh — A Series','B Series / Danny Walsh':'Danny Walsh — B Series','Edition unconfirmed':'Unconfirmed editions'};
 const order=['Future Anthems — DJ Welly','Ben Trengove','Mikey B','Klub Klassics — Ben Trengove','Danny Walsh — A Series','Danny Walsh — B Series','Bonus Mixes','Live & special events','Other collections','Unconfirmed editions'];
 function collection(dj){return names[dj]||(/\(Live\)|Birthday/i.test(dj)?'Live & special events':dj||'Other collections');}
 const sort=(a,b)=>{const x=order.indexOf(a),y=order.indexOf(b);return (x<0?order.length:x)-(y<0?order.length:y)||a.localeCompare(b);};
 function group(rows){const map=new Map();for(const row of rows){const name=collection(row.dj);if(!map.has(name))map.set(name,[]);map.get(name).push(row);}return [...map].sort(([a],[b])=>sort(a,b)).map(([name,items])=>({name,items}));}
 function discs(tracks){return [...new Set(tracks.map(t=>String(t.disc||'1')))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));}
 function time(seconds){if(!Number.isFinite(seconds)||seconds<0)return '—';const n=Math.floor(seconds);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
 root.PierLibrary={collection,group,discs,time};
})(globalThis);
