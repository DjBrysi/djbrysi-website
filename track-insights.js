(()=>{
'use strict';
const $=id=>document.getElementById('ti-'+id);if(!$('rows'))return;
const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
const fmt=v=>v==null?'—':Number(v).toLocaleString('en-GB');
const date=v=>{if(!v)return '—';const d=new Date(v.includes('T')?v:v.replace(' ','T')+'Z');return Number.isNaN(d.valueOf())?'—':d.toLocaleDateString('en-GB',{timeZone:'Europe/London'})};
let data=null,seq=0;
function summary(){const c=$('summary');c.replaceChildren();if(!data)return;const s=data.summary;for(const [label,value,note] of [['Tracks played',s.plays,'Individual track plays'],['Different tracks',data.total,'Artist and title groups'],['Live sets',s.sets,'Sets with recorded tracks'],['Reactions',s.votes,'Latest vote per play'],['🔥 Love',s.love,'Total love reactions'],['👍 Like',s.likes,'Total like reactions'],['💩 Not for me',s.not_for_me,'Total negative reactions']]){const card=el('div');card.className='card';card.append(el('span',label),el('strong',fmt(value)),el('small',note));c.append(card)}}
function render(){
 const body=$('rows');body.replaceChildren();if(!data)return;
 const search=$('search').value.trim().toLowerCase();let count=0;
 for(const [i,t] of data.tracks.entries()){
  if(search&&!((t.artist+' '+t.title).toLowerCase().includes(search)))continue;
  const tr=el('tr'),title=el('td');title.append(el('strong',t.artist),el('br'),el('span',t.title));
  const pct=t.votes?Math.round((t.love+t.likes)*100/t.votes)+'%':'—';
  tr.append(el('td',i+1),title,...[t.plays,t.sets,t.love,t.likes,t.not_for_me].map(x=>el('td',fmt(x))),el('td',pct),el('td',date(t.last_played)));
  body.append(tr);count++;
 }
 if(!count){const tr=el('tr'),td=el('td',search?'No matches in the displayed rankings.':'No real live tracks recorded in this period.');td.colSpan=9;tr.append(td);body.append(tr)}
 $('status').textContent=count+' of '+fmt(data.total)+' ranked tracks'+(data.total>data.tracks.length?' · Top '+data.tracks.length+' returned for this ranking; search filters these rows.':'')+'.';
}
async function load(){const id=++seq;$('refresh').disabled=true;$('status').textContent='Loading live track history…';data=null;$('rows').replaceChildren();$('summary').replaceChildren();
 try{const params=new URLSearchParams({view:'tracks',period:$('period').value,sort:$('sort').value});const r=await fetch('/api/mix-admin/control?'+params,{cache:'no-store'});if(!r.ok)throw Error(r.status===403?'Admin sign-in required.':'Track insights unavailable (HTTP '+r.status+').');const d=await r.json();if(id!==seq)return;if(!Array.isArray(d.tracks)||!d.summary)throw Error('Unexpected response');data=d;window.brysiPerformance?.publish('tracks',d);summary();render()}
 catch(e){if(id===seq){window.brysiPerformance?.publish('tracks',null);$('status').textContent=e.message}}finally{if(id===seq)$('refresh').disabled=false}
}
$('period').onchange=load;$('sort').onchange=load;$('refresh').onclick=load;$('search').oninput=render;load();
})();