(()=>{
'use strict';
const $=id=>document.getElementById('sh-'+id);
if(!$('sets'))return;
const fmt=x=>Number(x??0).toLocaleString('en-GB'),el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
function date(v,short=false){if(!v)return '—';const d=new Date(v.includes('T')?v:v.replace(' ','T')+'Z');return Number.isNaN(d.valueOf())?v:d.toLocaleString('en-GB',{timeZone:'Europe/London',...(short?{hour:'2-digit',minute:'2-digit'}:{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})})}
const req=async p=>{const r=await fetch('/api/mix-admin/control?'+new URLSearchParams({view:'sets',...p}),{cache:'no-store'});if(!r.ok)throw Error(r.status===403?'Admin authentication required.':'Set history unavailable (HTTP '+r.status+').');return r.json()};
let sets=[],total=0,selected=null,detail=null,seq=0,listSeq=0;
function row(body,cells){const tr=el('tr');for(const v of cells){const td=el('td');if(v instanceof Node)td.append(v);else td.textContent=v;tr.append(td)}body.append(tr)}
function empty(body,cols,message){const tr=el('tr'),td=el('td',message);td.colSpan=cols;tr.append(td);body.append(tr)}
function rankings(){
 const body=$('sets');body.replaceChildren();const order=$('sort').value;
 const sorted=sets.slice().sort((a,b)=>(order==='recent'?0:b[order]-a[order])||b.session.localeCompare(a.session));
 for(const s of sorted){const btn=el('button',date(s.session));btn.type='button';btn.setAttribute('aria-pressed',String(s.session===selected));if(s.session===selected)btn.style.borderColor='#ff963f';btn.onclick=()=>open(s.session);row(body,[btn,...['listeners','twitch','website','plays','love','likes','not_for_me'].map(k=>fmt(s[k]))])}
 if(!sorted.length)empty(body,8,'No real sets recorded yet. Test mode does not appear here.');
 $('status').textContent=fmt(sorted.length)+' of '+fmt(total)+' recorded broadcasts. '+(total>100?'Rankings use the latest 100. ':'')+'Select a broadcast for its tracklist and attendees.';
}
function metric(parent,label,num,note){const c=el('div');c.className='card';c.append(el('span',label),el('strong',fmt(num)),el('small',note));parent.append(c)}
function renderDetail(){
 const d=detail;if(!d)return;
 $('summary').replaceChildren();$('tracks').replaceChildren();$('attendees').replaceChildren();
 for(const [label,num,note] of [['Check-ins',d.attendance.listeners,'Across both platforms, not unique people'],['Twitch',d.attendance.twitch,'Twitch accounts'],['Website',d.attendance.website,'Self-entered nicknames'],['Track plays',d.tracks.plays,'Recorded in this broadcast'],['Reactions',d.tracks.votes,'Latest vote per track play'],['🔥 Love',d.tracks.love,'Total love'],['👍 Like',d.tracks.likes,'Total like'],['💩 Not for me',d.tracks.not_for_me,'Total negative']])metric($('summary'),label,num,note);
 for(const [i,t] of d.tracklist.entries()){const label=el('span');label.append(el('strong',t.artist),el('br'),el('span',t.title));row($('tracks'),[i+1,label,date(t.started_at,true),fmt(t.love),fmt(t.likes),fmt(t.not_for_me)])}
 if(!d.tracklist.length)empty($('tracks'),6,'No track plays recorded.');
 for(const a of d.attendees)row($('attendees'),[a.nickname,a.platform,date(a.checked_at)]);
 if(!d.attendees.length)empty($('attendees'),3,'No check-ins recorded.');
 const notes=[];if(d.tracklist.length<d.tracks.plays)notes.push('First '+d.tracklist.length+' track plays shown.');if(d.attendees.length<d.attendance.listeners)notes.push('First '+d.attendees.length+' check-ins shown.');
 $('detail-status').textContent=notes.join(' ')||'Recorded broadcast activity.';
 $('copy').disabled=!d.tracklist.length;
}
async function open(session){
 selected=session;const id=++seq;detail=null;rankings();$('detail').hidden=false;$('name').textContent='Broadcast · '+date(session);$('detail-status').textContent='Loading broadcast…';$('copy').disabled=true;for(const k of ['summary','tracks','attendees'])$(k).replaceChildren();
 try{const d=await req({session});if(id!==seq)return;if(!d.attendance||!d.tracks||!Array.isArray(d.tracklist)||!Array.isArray(d.attendees))throw Error('Unexpected set response');detail=d;renderDetail()}
 catch(e){if(id===seq)$('detail-status').textContent=e.message}
}
async function load(){const id=++listSeq;seq++;$('refresh').disabled=true;$('copy').disabled=true;$('detail').hidden=true;$('status').textContent='Loading set history…';$('sets').replaceChildren();
 try{const d=await req({});if(id!==listSeq)return;if(!Array.isArray(d.sets))throw Error('Unexpected history response');sets=d.sets;total=d.total;window.brysiPerformance?.publish('sets',d);rankings();if(selected&&sets.some(s=>s.session===selected))await open(selected);else{selected=null;$('detail').hidden=true;rankings()}}
 catch(e){if(id===listSeq){sets=[];window.brysiPerformance?.publish('sets',null);$('status').textContent=e.message}}
 finally{if(id===listSeq)$('refresh').disabled=false}
}
$('copy').onclick=async()=>{if(!detail?.tracklist.length)return;const text=detail.tracklist.map((t,i)=>String(i+1).padStart(2,'0')+'. '+t.artist+' — '+t.title).join('\n');try{await navigator.clipboard.writeText(text);$('detail-status').textContent='Copied '+detail.tracklist.length+' displayed tracks.'}catch{$('detail-status').replaceChildren(el('span','Clipboard unavailable. Select and copy the tracklist below.'));const box=el('textarea');box.value=text;box.readOnly=true;box.rows=Math.min(15,detail.tracklist.length);box.style.width='100%';$('detail-status').append(box);box.select()}};
$('refresh').onclick=load;$('sort').onchange=rankings;load();
})();