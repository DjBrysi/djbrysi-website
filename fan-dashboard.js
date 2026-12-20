(()=>{
'use strict';
const $=id=>document.getElementById('fd-'+id);
if(!$('summary'))return;
const fmt=v=>v==null?'—':Number(v).toLocaleString('en-GB');
const node=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
const nameKey=s=>String(s).normalize('NFKC').trim().toLowerCase();
const counts=rows=>{const m=new Map();for(const r of rows){const k=nameKey(r.name);m.set(k,m.has(k)?null:r.plays)}return m};
const request=async url=>{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error(r.status===403?'Admin authentication required.':'Data unavailable (HTTP '+r.status+').');return r.json()};
let reports=[],live=null,active='soundcloud',scError='',liveError='',busy=false,loaded=false;
const selectReport=()=>reports.find(r=>r.start+'|'+r.end===$('period').value);
function card(title,value,description,extra){
 const c=node('article');c.append(node('h3',title),node('strong',fmt(value)),node('small',description));if(extra)c.append(node('small',extra));$('summary').append(c);
}
function renderSummary(){
 $('summary').replaceChildren();const r=selectReport();
 card('SoundCloud',r?r.listeners.length:null,'Listeners in imported report',r?r.start+' – '+r.end+' · '+fmt(r.metrics?.downloads)+' downloads':scError||'No report selected');
 for(const [key,label] of [['twitch','Twitch'],['website','Website']]){
  const t=live?.totals?.find(x=>x.platform===key);
  card(label,live?t?.supporters??0:null,key==='twitch'?'Distinct Twitch accounts':'Distinct website nicknames',live?fmt(t?.checkins??0)+' check-ins · '+fmt(t?.sets??0)+' sets':liveError||'Loading attendance…');
 }
}
function tableHead(labels){const tr=node('tr');for(const s of labels){const th=node('th',s);th.scope='col';tr.append(th)}$('head').replaceChildren(tr);$('body').replaceChildren()}
function row(values){const tr=node('tr');for(const v of values){const td=node('td');if(v instanceof Node)td.append(v);else td.textContent=v;tr.append(td)}$('body').append(tr)}
function empty(message,cols){const tr=node('tr'),td=node('td',message);td.colSpan=cols;tr.append(td);$('body').append(tr)}
function renderSC(){
 tableHead(['Rank','Listener','Plays','Change']);const r=selectReport();
 if(!r){$('status').textContent=scError||(loaded?'No saved listener report selected.':'Loading reports…');empty('Import SoundCloud Insights to see your supporters.',4);$('note').textContent='';return}
 const previous=reports.filter(x=>x.start===r.start&&x.end<r.end&&x.listeners.length).sort((a,b)=>b.end.localeCompare(a.end))[0];
 const old=counts(previous?.listeners||[]),current=counts(r.listeners);
 const ranked=r.listeners.slice().sort((a,b)=>b.plays-a.plays).map((a,index)=>{
  const k=nameKey(a.name);const prior=old.get(k);const ambiguous=current.get(k)===null||prior===null;
  return {...a,rank:index+1,change:previous&&!ambiguous&&prior!==undefined?a.plays-prior:null,newToList:!!previous&&!ambiguous&&!old.has(k)};
 });
 $('sort').options[1].disabled=!previous;
 if(!previous&&$('sort').value==='growth')$('sort').value='plays';
 if($('sort').value==='growth')ranked.sort((a,b)=>(b.change??-Infinity)-(a.change??-Infinity)||a.rank-b.rank);
 $('status').textContent=r.start+' to '+r.end+' · '+r.listeners.length+' imported listeners · '+fmt(r.metrics?.plays)+' total plays · '+fmt(r.metrics?.downloads)+' total downloads.';
 for(const a of ranked){const change=node('span',a.change!=null?(a.change>0?'+':'')+fmt(a.change):a.newToList?'New to list':'—');if(a.change>0)change.className='up';if(a.change<0)change.className='down';row([a.rank,a.name,fmt(a.plays),change])}
 if(!ranked.length)empty('This report contains totals only.',4);
 $('note').textContent=previous?'Growth compared with '+previous.start+' to '+previous.end+' (same start date). Matched by unique display name only. New to list does not mean a new listener; renamed or duplicate names cannot be reliably compared.':'Growth will appear after importing a second report with the same start date and a later end date.';
}
function renderLive(){
 tableHead(['Rank','Listener','Sets','🔥','👍','💩']);const label=active==='twitch'?'Twitch':'Website';
 if(!live){$('status').textContent=liveError||(loaded?'Attendance unavailable.':'Loading attendance…');empty('No live data available.',6);$('note').textContent='';return}
 const rows=live.leaders.filter(a=>a.platform===active),t=live.totals.find(a=>a.platform===active);
 $('status').textContent=label+' · '+fmt(t?.supporters??0)+' supporters · '+fmt(t?.checkins??0)+' check-ins in real sets.';
 for(const a of rows)row([a.rank,a.nickname,fmt(a.sessions),fmt(a.love),fmt(a.likes),fmt(a.not_for_me)]);
 if(!rows.length)empty('No real check-ins recorded for this platform yet.',6);
 $('note').textContent='Top 50 by sets attended, then track reactions. Reactions reflect the latest saved vote per track. '+(live.reactionData?'':'Track reaction data unavailable. ')+(active==='website'?'Website nicknames are self-entered, not verified identities.':'Twitch identities are tracked by account ID.');
}
function render(){renderSummary();$('period-box').hidden=active!=='soundcloud';if(active==='soundcloud')renderSC();else renderLive()}
async function load(){if(busy)return;busy=true;$('refresh').disabled=true;const selected=$('period').value;
 await Promise.all([
  request('/api/soundcloud-insights-import').then(data=>{
   if(!Array.isArray(data.imports))throw Error('Insights unavailable.');
   reports=data.imports;scError='';$('period').replaceChildren();
   if(!reports.length)$('period').append(new Option('No saved reports',''));
   for(const r of reports)$('period').append(new Option(r.start+' to '+r.end,r.start+'|'+r.end));
   const chosen=reports.find(r=>r.start+'|'+r.end===selected)||reports.find(r=>r.listeners.length)||reports[0];
   if(chosen)$('period').value=chosen.start+'|'+chosen.end;
  }).catch(e=>{scError=e.message;reports=[];$('period').replaceChildren(new Option('Reports unavailable',''))}),
  request('/api/mix-admin/control?view=fans').then(data=>{if(!Array.isArray(data.leaders)||!Array.isArray(data.totals))throw Error('Attendance unavailable.');live=data;window.brysiPerformance?.publish('fans',data);liveError=''}).catch(e=>{live=null;window.brysiPerformance?.publish('fans',null);liveError=e.message})
 ]);loaded=true;busy=false;$('refresh').disabled=false;render();
}
document.querySelectorAll('[data-fd]').forEach(b=>b.addEventListener('click',()=>{active=b.dataset.fd;document.querySelectorAll('[data-fd]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));render()}));
$('period').addEventListener('change',render);$('sort').addEventListener('change',render);$('refresh').addEventListener('click',load);
document.addEventListener('brysi-insights-saved',()=>{if(!busy){$('period').value='';load()}});
load();
})();