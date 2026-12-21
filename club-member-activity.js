(()=>{
'use strict';
const $=id=>document.getElementById('ma-'+id);if(!$('rows'))return;
const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n},fmt=x=>x==null?'—':Number(x).toLocaleString('en-GB');
let data=null,busy=false;
function date(v){if(!v)return '—';const d=new Date(String(v).includes('T')?v:String(v).replace(' ','T')+'Z');return Number.isNaN(d.valueOf())?v:d.toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric'})}
function metric(label,value,note){const card=el('div',label);card.append(el('b',fmt(value)),el('small',note));$('summary').append(card)}
function summary(){
 $('summary').replaceChildren();if(!data)return;
 const statuses=data.status_counts;
 for(const status of ['Active','Invited','Suspended'])metric(status+' members',statuses.find(x=>x.status===status)?.n??0,'Current account status');
 const a=data.members.filter(x=>x.status==='Active');
 metric('Signed in recently',data.sources.sessions?a.filter(m=>m.signins_30>0).length:null,'Active accounts · last 30 days');
 metric('Saved favourites',data.sources.favourites?a.reduce((n,m)=>n+(m.favourites||0),0):null,'Active accounts · current saves');
 metric('Completed mixes',data.sources.mixes?a.reduce((n,m)=>n+(m.completed||0),0):null,'Active accounts · all recorded requests');
 metric('Poll participants',data.sources.polls?a.filter(m=>m.polls>0).length:null,'Active accounts · all polls');
 metric('Unlocked badges',data.sources.achievements?a.reduce((n,m)=>n+(m.achievements||0),0):null,'Active accounts · recorded unlocks');
}
function render(){
 const body=$('rows');body.replaceChildren();if(!data)return;const q=$('search').value.trim().toLowerCase(),status=$('status').value,sort=$('sort').value;
 const rows=data.members.filter(m=>(!status||m.status===status)&&((m.display_name||'')+' '+m.email).toLowerCase().includes(q));
 const dateSort=sort==='recent'?'last_login':sort==='joined'?'joined_at':null;
 rows.sort((a,b)=>(dateSort?String(b[dateSort]||'').localeCompare(String(a[dateSort]||'')):((b[sort]??-1)-(a[sort]??-1)))||String(a.display_name||a.email).localeCompare(String(b.display_name||b.email)));
 for(const m of rows){const tr=el('tr'),name=el('td');name.append(el('strong',m.display_name||'Unnamed member'),el('small',m.email));const status=el('td'),tag=el('span',m.status);tag.className='ma-status';tag.dataset.status=m.status;status.append(tag);
  tr.append(name,status,el('td',date(m.joined_at)),el('td',date(m.last_login)),...['signins_30','favourites','requests','completed','polls','achievements'].map(k=>el('td',fmt(m[k]))));body.append(tr)}
 if(!rows.length){const tr=el('tr'),td=el('td','No matching member accounts.');td.colSpan=10;tr.append(td);body.append(tr)}
 const total=data.status_counts.reduce((n,x)=>n+Number(x.n),0),missing=Object.keys(data.sources).filter(k=>!data.sources[k]);
 $('message').textContent=rows.length+' of '+total+' registered accounts'+(total>data.members.length?' · Showing up to '+data.members.length+' accounts; activity totals cover those accounts.':'')+(missing.length?' · Unavailable sources: '+missing.join(', '):'')+'.';
}
async function load(){if(busy)return;busy=true;$('refresh').disabled=true;$('message').textContent='Loading private member activity…';try{const r=await fetch('/api/mix-admin/control?view=member-activity',{cache:'no-store'});const d=await r.json().catch(()=>null);if(!r.ok||!Array.isArray(d?.members)||!Array.isArray(d.status_counts)||!d.sources)throw Error(d?.error||'Member activity unavailable.');data=d;summary();render()}catch(e){data=null;$('summary').replaceChildren();$('rows').replaceChildren();$('message').textContent=e.message}finally{busy=false;$('refresh').disabled=false}}
$('refresh').onclick=load;$('search').oninput=render;$('status').onchange=render;$('sort').onchange=render;document.addEventListener('brysi-member-activity-open',load);if(!document.getElementById('cc-member-activity').hidden)load();
})();