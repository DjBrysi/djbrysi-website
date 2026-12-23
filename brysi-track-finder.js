(()=>{'use strict';
const $=id=>document.getElementById(id),field=$('catalog-search'),results=$('catalog-results'),status=$('catalog-status'),coverage=$('track-catalog-coverage');if(!field||!results||!status||!coverage)return;
const normalise=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('en-GB').replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const artwork={logo:'/brysi-logo.png','pier-1':'/brysi-pier-mixes-1-front.jpg',favourites:'/favourites.png'};
const knownUrls={'65fbe2db-65d4-46a8-9d12-3f7b79afcde8':'https://soundcloud.com/brysi1/pier-mixes-1-free-download','17ddd2ce-5ade-4a79-a547-c39b4f6b8fd8':'https://soundcloud.com/brysi1/put-me-in-a-trance-favourites'};
const tables=[...document.querySelectorAll('table[data-mix-title]')];
const legacy=tables.flatMap(table=>[...table.querySelectorAll('tbody tr')].map((row,i)=>{const c=row.querySelectorAll('td');return {source:'legacy',artist:c[1].textContent,title:c[2].textContent,time:c[3].textContent,mix:table.dataset.mixTitle,url:table.dataset.mixUrl,trackIndex:i,artwork:table.dataset.mixUrl.includes('put-me-in-a-trance-favourites')?artwork.favourites:artwork.logo};}));
const format=t=>{const s=Math.floor(t),h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+':'+String(m).padStart(2,'0'):Math.floor(s/60))+':'+String(s%60).padStart(2,'0');};
let catalog=legacy,source='all',publishedLoaded=false;
function buildCatalog(rows){
 const native=[],coveredUrls=new Set();for(const row of rows){if(!row||typeof row.id!=='string'||typeof row.title!=='string')continue;const cover=row.artwork==='custom'?'/api/brysi-player?id='+encodeURIComponent(row.id)+'&artwork=1&size=small':artwork[row.artwork]||artwork.logo;if(row.kind==='track'){native.push({source:'native',id:row.id,artist:'Brysi',title:row.title,mix:'Individual track',trackIndex:0,start:0,artwork:cover,individual:true});continue;}if(!Array.isArray(row.tracks)||!row.tracks.length)continue;
 if(knownUrls[row.id])coveredUrls.add(knownUrls[row.id]);for(const t of legacy)if(normalise(t.mix)===normalise(row.title))coveredUrls.add(t.url);
 row.tracks.forEach((t,i)=>{if(!t||typeof t.artist!=='string'||typeof t.title!=='string')return;native.push({source:'native',id:row.id,artist:t.artist,title:t.title,mix:row.title,trackIndex:i,start:Number.isFinite(t.start)&&t.start>=0?t.start:null,artwork:cover});});}
 const seen=new Set();return [...native,...legacy.filter(t=>!coveredUrls.has(t.url))].filter(t=>{const key=JSON.stringify([t.source,t.id||t.url,normalise(t.artist),normalise(t.title),t.trackIndex]);if(seen.has(key))return false;seen.add(key);return true;});
}
function element(tag,text,className){const node=document.createElement(tag);if(text!=null)node.textContent=text;if(className)node.className=className;return node;}
function search(){
 const words=normalise(field.value).split(' ').filter(Boolean);const nativeCount=catalog.filter(t=>t.source==='native').length,legacyCount=catalog.length-nativeCount;
 coverage.textContent=(publishedLoaded?nativeCount+' Brysi Player tracks · ':'Loading Brysi Player · ')+legacyCount+' SoundCloud tracks'+(publishedLoaded?' · Updated when recordings are published.':'');
 results.replaceChildren();if(!words.length){status.textContent='Enter an artist or track to find recordings.';return;}
 const matches=catalog.filter(t=>(source==='all'||t.source===source)&&words.every(w=>normalise(t.artist+' '+t.title+' '+t.mix).includes(w)));status.textContent=matches.length?matches.length+' matching track'+(matches.length===1?'':'s'):'No tracks match. Try another artist, title or remix.';
 matches.forEach(t=>{const card=element('article',null,'catalog-result'),img=element('img',null,'catalog-artwork'),content=element('div',null,'catalog-result-copy');img.src=t.artwork;img.alt=t.mix+' artwork';img.loading='lazy';
 const label=element('p',t.source==='native'?'BRYSI PLAYER':'SOUNDCLOUD','catalog-source '+t.source);
 content.append(label,element('h4',t.title),element('p',t.artist),element('p',t.mix,'catalog-mix'));
 const time=t.individual?'Individual production':t.source==='native'?(t.start===null?'Track '+(t.trackIndex+1)+' · Start time not listed':'Track '+(t.trackIndex+1)+' · '+format(t.start)):(t.time==='Not listed'?'Timestamp not listed':'Starts at '+t.time);content.append(element('p',time,'catalog-time'));
 if(t.source==='native'){const button=element('button',t.start===null?'▶ Play mix':'▶ Play track','catalog-play');button.type='button';button.onclick=()=>window.dispatchEvent(new CustomEvent('brysi:play-track',{detail:{id:t.id,trackIndex:t.trackIndex}}));content.append(button);}else{const link=element('a','Listen on SoundCloud ↗');link.href=t.url;link.target='_blank';link.rel='noopener noreferrer';link.addEventListener('click',e=>e.stopPropagation());content.append(link);}
 card.append(img,content);results.append(card);});
}
field.addEventListener('input',search);$('catalog-reset').addEventListener('click',()=>{field.value='';search();field.focus();});
const filters=[...document.querySelectorAll('[data-catalog-source]')];filters.forEach(button=>button.addEventListener('click',()=>{source=button.dataset.catalogSource;filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));search();}));
window.addEventListener('brysi:track-catalog',e=>{catalog=buildCatalog(Array.isArray(e.detail)?e.detail:[]);publishedLoaded=true;search();});search();
})();