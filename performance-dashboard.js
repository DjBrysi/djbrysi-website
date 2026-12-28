(()=>{
'use strict';
const $=id=>document.getElementById('pd-'+id),bridge=window.brysiPerformance;
if(!$('metrics')||!bridge)return;
const fmt=x=>x==null?'—':Number(x).toLocaleString('en-GB'),signed=x=>x==null?'—':(x>0?'+':'')+fmt(x);
const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
const latest=(list,filter)=>Array.isArray(list)?list.filter(filter).slice().sort((a,b)=>b.end.localeCompare(a.end)||b.imported_at.localeCompare(a.imported_at))[0]:null;
function card(label,value,note){const c=el('div');c.className='card';c.append(el('span',label),el('strong',fmt(value)),el('small',note));$('metrics').append(c)}
function line(parent,label,value,note,delta){const c=el('div');c.className='pd-line';const left=el('span',label);if(note)left.append(el('small',note));const big=el('strong',value);if(delta>0)big.className='pd-up';if(delta<0)big.className='pd-down';c.append(left,big);parent.append(c)}
function empty(parent,msg){const p=el('p',msg);p.className='muted';parent.append(p)}
function date(v){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.valueOf())?v:d.toLocaleString('en-GB',{timeZone:'Europe/London',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}
const source=(key)=>Object.hasOwn(bridge.data,key)?(bridge.data[key]===null?'Unavailable':'Loaded'):'Loading…';
function render(){
 const {catalogue:c,website:w,insights:i,fans:f,tracks:t,sets:s}=bridge.data;
 const report=latest(i,r=>r.metrics?.downloads!=null),listeners=latest(i,r=>r.listeners?.length);
 $('metrics').replaceChildren();
 card('SoundCloud followers',c?.profile?.followers,source('catalogue'));
 card('Catalogue plays',c?.totals?.plays?.value,c?(c.complete?'Visible catalogue':'Partial catalogue')+' · '+fmt(c.totals?.plays?.coverage)+' tracks report plays':source('catalogue'));
 card('Imported downloads',report?.metrics?.downloads,report?report.start+' to '+report.end:source('insights'));
 card('Recorded broadcasts',s?.total,'Real sets with recorded activity · '+source('sets'));
 const tw=f?.totals?.find(a=>a.platform==='twitch'),web=f?.totals?.find(a=>a.platform==='website');
 card('Twitch supporters',f?tw?.supporters??0:null,'Distinct Twitch accounts · '+source('fans'));
 card('Website supporters',f?web?.supporters??0:null,'Distinct website nicknames · '+source('fans'));
 const growth=$('growth');growth.replaceChildren();const b=c?.history?.baseline?.previous;
 if(b){line(growth,'Followers',signed(b.followers),'Since '+b.day,b.followers);line(growth,'Matched track plays',signed(b.plays),fmt(b.compared)+' comparable tracks',b.plays);line(growth,'Matched track downloads',signed(b.downloads),fmt(b.downloadCompared)+' comparable tracks',b.downloads);$('growth-note').textContent='Compared with the previous saved catalogue snapshot. New or removed tracks excluded.'}
 else{empty(growth,'No comparable snapshot available yet.');$('growth-note').textContent='Catalogue snapshots are saved when the analytics page is opened on a new UTC day.'}
 const mixes=$('mixes');mixes.replaceChildren();if(c){const top=c.tracks.filter(a=>a.plays!=null).sort((a,b)=>b.plays-a.plays).slice(0,3);for(const a of top)line(mixes,a.title||'Untitled',fmt(a.plays)+' plays');if(!top.length)empty(mixes,'No reported playback counts.')}else empty(mixes,source('catalogue'));
 const fan=$('fans');fan.replaceChildren();if(listeners){const lead=listeners.listeners.slice().sort((a,b)=>b.plays-a.plays)[0];line(fan,lead.name,fmt(lead.plays)+' plays','SoundCloud · '+listeners.start+' to '+listeners.end)}else line(fan,'SoundCloud','—',Array.isArray(i)?'No listener report':source('insights'));
 for(const [key,label] of [['twitch','Twitch'],['website','Website']]){const lead=f?.leaders?.find(a=>a.platform===key);if(lead)line(fan,lead.nickname,fmt(lead.sessions)+' sets',label);else line(fan,label,'—',f?'No real check-ins':source('fans'))}
 const tracks=$('tracks');tracks.replaceChildren();if(t){const labels={love:'Most loved',votes:'Most reactions',positive:'Highest positive rating',poo:'Most not for me',plays:'Most played'};empty(tracks,(labels[t.sort]||'Current ranking')+' · '+(t.period==='all'?'All time':'Last '+t.period+' days'));for(const a of t.tracks.slice(0,3)){const value=t.sort==='votes'?fmt(a.votes)+' votes':t.sort==='positive'?(a.votes?Math.round(100*(a.love+a.likes)/a.votes)+'%':'—'):t.sort==='poo'?fmt(a.not_for_me)+' 💩':t.sort==='plays'?fmt(a.plays)+' plays':fmt(a.love)+' 🔥';line(tracks,a.artist+' — '+a.title,value)}if(!t.tracks.length)empty(tracks,'No real live tracks recorded.')}else empty(tracks,source('tracks'));
 const set=$('sets');set.replaceChildren();if(s){for(const a of s.sets.slice(0,3))line(set,date(a.session),fmt(a.listeners)+' check-ins',fmt(a.plays)+' tracks · '+fmt(a.votes)+' reactions');if(!s.sets.length)empty(set,'No real broadcasts recorded yet.')}else empty(set,source('sets'));
 const website=$('website');website.replaceChildren();if(w){line(website,'Homepage loads',fmt(w.homepageLoads),'Last '+w.period+' UTC days · includes reloads');line(website,'Active members',fmt(w.members),'Current total');line(website,'Member records created',fmt(w.joined),'Selected dates');line(website,'Mix requests',fmt(w.mixes),'Selected dates')}else empty(website,source('website'));
 const keys=['catalogue','website','insights','fans','tracks','sets'];const loaded=keys.filter(k=>Object.hasOwn(bridge.data,k)&&bridge.data[k]!==null).length,failed=keys.filter(k=>bridge.data[k]===null).length;
 $('status').textContent=loaded+' of '+keys.length+' data sources loaded'+(failed?' · '+failed+' unavailable':'')+'. Counts are kept separate by source and reporting period; no test sets are included.';
}
document.addEventListener('brysi-performance-update',render);render();
})();