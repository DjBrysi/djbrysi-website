(()=>{
'use strict';
const $=id=>document.getElementById(id),section=$('pd-website-source');
if(!section)return;
const fmt=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString('en-GB'):'—';
const el=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value??'';if(cls)n.className=cls;return n};
const bridge=window.brysiPerformance;
let revision=0;
function metric(parent,label,value,note){
 const card=el('div',null,'card');card.append(el('span',label),el('strong',fmt(value)),el('small',note));parent.append(card);
}
function dayRange(start,period){
 const base=Date.parse(start+'T00:00:00Z');return Array.from({length:period},(_,i)=>new Date(base+i*86400000).toISOString().slice(0,10));
}
function render(d){
 const cards=$('website'),chart=$('wa-chart'),rows=$('wa-rows');
 cards.replaceChildren();chart.replaceChildren();rows.replaceChildren();
 metric(cards,'Homepage loads',d.homepageLoads,'Recorded loads, not unique visitors');
 metric(cards,'Active members',d.members,'Current Club Brysi total');
 metric(cards,'Member records created',d.joined,'Within selected dates');
 metric(cards,'Mix requests',d.mixes,'Within selected dates');
 metric(cards,'Retained sign-in sessions',d.sessions,'Stored sessions, not historical sign-ins');
 metric(cards,'Distinct members in retained sessions',d.listeners,'Within selected dates; not total visitors');
 const daily=Array.isArray(d.daily)?d.daily:null,byDay=new Map((daily||[]).map(x=>[x.day,x.n]));
 const days=dayRange(d.start,d.period),max=Math.max(1,...byDay.values());
 for(const day of days){
   const n=byDay.get(day),bar=el('span',null,'wa-bar');
   bar.title=day+': '+(n===undefined?'No recorded row':fmt(n));
   if(n===undefined)bar.classList.add('wa-missing');else{bar.classList.add('wa-recorded');bar.style.height=Math.max(2,100*n/max)+'%'}
   chart.append(bar);
   const tr=el('tr');tr.append(el('td',day+(day===d.end?' (today)':'')),el('td',n===undefined?'No recorded row':fmt(n)));rows.append(tr);
 }
 $('wa-start').textContent=d.start;$('wa-end').textContent=d.end;
 $('wa-coverage').textContent=daily===null?'Daily counts unavailable.':byDay.size+' of '+d.period+' days have a recorded row. Gaps are not counted as zero.';
 $('wa-table').hidden=daily===null;
 $('website-status').textContent='UTC dates: '+d.start+' to '+d.end+' · includes today (partial) · updated '+new Date(d.updated).toLocaleString('en-GB',{timeZone:'Europe/London'})+' UK.';
 bridge?.publish('website',d);
}
async function load(){
 const id=++revision,period=$('wa-period').value;
 $('website-status').textContent='Loading '+period+' days of website and Club activity…';
 $('website').replaceChildren();$('wa-chart').replaceChildren();$('wa-rows').replaceChildren();
 $('wa-coverage').textContent='';$('wa-start').textContent='';$('wa-end').textContent='';$('wa-table').hidden=true;
 if(bridge){delete bridge.data.website;document.dispatchEvent(new Event('brysi-performance-update'))}
 try{
   const r=await fetch('/api/mix-admin/website-analytics?period='+encodeURIComponent(period),{cache:'no-store'}),d=await r.json();
   if(!r.ok||d.period!==Number(period)||!/^\d{4}-\d{2}-\d{2}$/.test(d.start)||!/^\d{4}-\d{2}-\d{2}$/.test(d.end))throw Error('Website reporting unavailable');
   if(id===revision)render(d);
 }catch{
   if(id!==revision)return;
   $('website-status').textContent='Website reporting unavailable for this environment. Try refreshing or open Cloudflare.';
   bridge?.publish('website',null);
 }
}
$('wa-period').addEventListener('change',load);$('wa-refresh').addEventListener('click',load);$('refresh').addEventListener('click',load);
load();
})();
