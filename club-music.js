(()=>{
'use strict';
const $=id=>document.getElementById('cm-'+id);if(!$('tracks'))return;
const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n},fmt=x=>x==null?'—':Number(x).toLocaleString('en-GB');
let catalogue=new Map(),data=null,busy=false,seq=0,catalogueLoaded=false;
function track(id){const t=catalogue.get(String(id));if(!t)return{title:'Track '+id,artist:'',code:'',search:String(id),categories:[]};return {...brysiTrackDisplay(t),categories:Array.isArray(t.categories)?t.categories:[]}}
function rows(){if(!data)return[];const map=new Map();const ensure=id=>{id=String(id);if(!map.has(id))map.set(id,{id,starts:0,listeners:0,last_played:null,favourites:data.favourites===null?null:0,...track(id)});return map.get(id)};
 for(const p of data.plays)Object.assign(ensure(p.track_id),{starts:p.starts,listeners:p.listeners,last_played:p.last_played});
 for(const f of data.favourites||[])ensure(f.track_id).favourites=f.favourites;
 return [...map.values()];
}
function metric(label,value,note){const c=el('div',label);c.append(el('b',fmt(value)),el('small',note));$('summary').append(c)}
function summary(){const s=data.summary;$('summary').replaceChildren();metric('Preview starts',s.starts,'Selected playback period');metric('Distinct listeners',s.listeners,'Club accounts in period');metric('Different previews',s.tracks,'Tracks played in period');metric('Saved favourites',data.favourite_summary?.saves,'Current active-member saves');metric('Members with favourites',data.favourite_summary?.members,'Current active accounts')}
function genres(parent,all,key){parent.replaceChildren();if(key==='favourites'&&data.favourites===null){parent.append(el('p','Favourite data unavailable.'));return}const map=new Map();
 for(const t of all){if(!t[key])continue;for(const g of new Set(t.categories.length?t.categories:['Unclassified']))map.set(g,(map.get(g)||0)+t[key])}
 const top=[...map].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]))).slice(0,10),max=Math.max(1,...top.map(x=>x[1]));
 for(const [g,n] of top){const row=el('div');row.className='cm-genre';const bar=el('progress');bar.max=max;bar.value=n;bar.setAttribute('aria-label',g+' '+n);row.append(el('span',g),el('strong',fmt(n)),bar);parent.append(row)}if(!top.length)parent.append(el('p','No recorded activity yet.'));
}
function date(v){if(!v)return '—';const d=new Date(String(v).includes('T')?v:String(v).replace(' ','T')+'Z');return Number.isNaN(d.valueOf())?v:d.toLocaleDateString('en-GB',{timeZone:'Europe/London'})}
function render(){if(!data)return;const all=rows();summary();genres($('genres'),all,'starts');genres($('favgenres'),all,'favourites');const q=$('search').value.trim().toLowerCase(),sort=$('sort').value;
 const filtered=all.filter(t=>t.search.includes(q)).sort((a,b)=>(b[sort]??-1)-(a[sort]??-1)||b.starts-a.starts||a.title.localeCompare(b.title)),body=$('tracks');body.replaceChildren();
 for(const t of filtered.slice(0,200)){const tr=el('tr'),title=el('td');title.append(el('strong',t.title),el('small',[t.artist,t.code,t.categories.join(' · ')].filter(Boolean).join(' · ')));tr.append(title,el('td',fmt(t.starts)),el('td',fmt(t.listeners)),el('td',fmt(t.favourites)),el('td',date(t.last_played)));body.append(tr)}
 if(!filtered.length){const tr=el('tr'),td=el('td','No matching activity. Preview starts will appear as members listen.');td.colSpan=5;tr.append(td);body.append(tr)}
 $('status').textContent=filtered.length+' matching tracks'+(filtered.length>200?' · showing top 200':'')+(catalogueLoaded?'':' · Catalogue metadata unavailable')+(data.favourites===null?' · Favourites unavailable':'')+(data.summary.first_day?' · Playback data since '+data.summary.first_day+' UTC in this period.':' · No recorded playback yet.');
}
async function load(){const id=++seq;busy=true;$('refresh').disabled=true;$('status').textContent='Loading Club analytics…';try{if(!catalogueLoaded){try{const r=await fetch('/brysi-catalogue.json',{cache:'force-cache'});const d=await r.json();if(!r.ok||!Array.isArray(d))throw Error();catalogue=new Map(d.map(t=>[String(t.id),t]));catalogueLoaded=true}catch{}}
 const r=await fetch('/api/mix-admin/control?view=club-music&period='+encodeURIComponent($('period').value),{cache:'no-store'});const d=await r.json().catch(()=>null);if(id!==seq)return;if(!r.ok||!Array.isArray(d?.plays)||!d.summary)throw Error(d?.error||'Club music analytics unavailable.');data=d;render();
 }catch(e){if(id===seq){data=null;for(const k of ['summary','tracks','genres','favgenres'])$(k).replaceChildren();$('status').textContent=e.message}}finally{if(id===seq){busy=false;$('refresh').disabled=false}}}
$('refresh').onclick=load;$('period').onchange=load;$('search').oninput=render;$('sort').onchange=render;document.addEventListener('brysi-club-music-open',()=>{if(!busy)load()});if(!document.getElementById('cc-club-music').hidden)load();
})();