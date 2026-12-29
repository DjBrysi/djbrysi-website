(()=>{
'use strict';
const $=id=>document.getElementById(id),section=$('cf-web-analytics');
if(!section)return;
const make=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value??'';if(cls)n.className=cls;return n};
const fmt=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString('en-GB'):'—';
const when=v=>new Date(v).toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'});
const region=new Intl.DisplayNames(['en-GB'],{type:'region'});
let serial=0,busy=false;
const diagnostics={
  upstream_auth:'Cloudflare rejected the API token or its permissions.',
  upstream_rate_limit:'Cloudflare is rate limiting requests.',
  upstream_redirect:'Cloudflare unexpectedly redirected the API request.',
  upstream_request:'The server could not construct the Cloudflare API request.',
  upstream_http:'Cloudflare returned an upstream HTTP error.',
  upstream_timeout:'Cloudflare did not respond in time.',
  upstream_network:'The server could not reach Cloudflare.',
  upstream_json:'Cloudflare returned an unexpected response format.',
  query_permission:'Cloudflare denied access to the analytics query.',
  query_limit:'Cloudflare rejected the reporting range or query limits.',
  query_schema:'Cloudflare rejected the query fields or syntax.',
  query_rejected:'Cloudflare rejected the analytics query.',
  account_missing:'Cloudflare did not return the requested account.',
  data_incomplete:'The report exceeded the safe result limit.',
  data_invalid:'Cloudflare returned incomplete or invalid analytics rows.',
  internal_error:'An unexpected server error occurred.'
};
function card(label,value,note){
  const c=make('div',null,'card');c.append(make('span',label),make('strong',fmt(value)),make('small',note));$('cf-metrics').append(c);
}
function ranking(id,rows,country=false){
  const parent=$(id);
  parent.replaceChildren();
  if(!rows.length){parent.append(make('p','No recorded page views.','muted'));return;}
  for(const row of rows){
    const line=make('div',null,'pd-line'),label=country&&/^[A-Z]{2}$/.test(row.label)?region.of(row.label):row.label;
    line.append(make('span',label),make('strong',fmt(row.value)));parent.append(line);
  }
}
function render(data){
  $('cf-metrics').replaceChildren();
  card('Website visits',data.visits,'Cloudflare visits, not unique people');
  card('Page views',data.pageViews,'Public-site page loads, including repeat views');
  $('cf-details').hidden=false;
  const chart=$('cf-chart'),rows=$('cf-days');chart.replaceChildren();rows.replaceChildren();
  const max=Math.max(1,...data.daily.map(x=>x.value));
  const values=new Map(data.daily.map(x=>[x.date,x.value]));
  const first=Date.parse(data.start.slice(0,10)+'T00:00:00Z'),last=Date.parse(data.end.slice(0,10)+'T00:00:00Z');
  for(let t=first;t<=last;t+=86400000){
    const date=new Date(t).toISOString().slice(0,10),n=values.get(date),bar=make('span',null,'wa-bar '+(n===undefined?'wa-missing':'wa-recorded'));
    if(n!==undefined)bar.style.height=Math.max(2,n/max*100)+'%';
    bar.title=date+': '+(n===undefined?'No recorded row':fmt(n));chart.append(bar);
    const tr=make('tr');tr.append(make('td',date),make('td',n===undefined?'No recorded row':fmt(n)));rows.append(tr);
  }
  $('cf-start').textContent=data.start.slice(0,10);$('cf-end').textContent=data.end.slice(0,10);
  ranking('cf-pages',data.pages);ranking('cf-countries',data.countries,true);ranking('cf-devices',data.devices);ranking('cf-sources',data.sources);
  $('cf-status').textContent=when(data.start)+' – '+when(data.end)+' UK · retrieved '+when(data.updated)+' UK'+(data.sampled?' · sampled estimates':'')+'.';
  $('cf-coverage').textContent='Rolling window; first and last UTC days may be partial. No recorded row is not necessarily zero. Top breakdowns show page views, not unique visitors.';
}
async function load(){
  const id=++serial,period=Number($('cf-period').value);busy=true;
  $('cf-status').textContent='Loading Cloudflare website traffic…';$('cf-metrics').replaceChildren();$('cf-details').hidden=true;
  try{
    const res=await fetch('/api/mix-admin/cloudflare-analytics?period='+period,{cache:'no-store'});
    let data;
    try{data=await res.json();}catch{
      if(id===serial)$('cf-status').textContent='Cloudflare reporting unavailable (HTTP '+res.status+'; unexpected response). Try refreshing or open Cloudflare.';
      return;
    }
    if(id!==serial)return;
    if(!res.ok||data.status!=='ok'){
      const code=Object.hasOwn(diagnostics,data?.code)?data.code:null;
      $('cf-status').textContent=data?.status==='not_configured'?'Cloudflare reporting is not connected in this environment.':code?diagnostics[code]+' ('+code+')':'Cloudflare reporting unavailable (HTTP '+res.status+'). Try refreshing or open Cloudflare.';
      return;
    }
    if(data.period!==period||!Array.isArray(data.daily)||!Number.isFinite(data.pageViews)||!Number.isFinite(data.visits)||!Number.isFinite(Date.parse(data.start))||!Number.isFinite(Date.parse(data.end))||Date.parse(data.end)-Date.parse(data.start)>31*86400000||Date.parse(data.end)<Date.parse(data.start))throw Error('Invalid data');
    render(data);
  }catch{if(id===serial){$('cf-details').hidden=true;$('cf-metrics').replaceChildren();$('cf-status').textContent='Cloudflare reporting unavailable. Try refreshing or open Cloudflare.';}}
  finally{if(id===serial)busy=false;}
}
$('cf-period').addEventListener('change',load);$('cf-refresh').addEventListener('click',load);$('refresh')?.addEventListener('click',load);
setInterval(()=>{if(!document.hidden&&!busy)load()},15*60*1000);
load();
})();
