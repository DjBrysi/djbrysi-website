(()=>{
'use strict';
const $=id=>document.getElementById('cn-'+id),el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
const icons={mix:'🎛️',content:'🎧',poll:'🗳️',badge:'🏅'};
const targets=new Set(['#myrequests','#club-content','#club-polls','#achievements']);
let busy=false,started=false,lastLoad=0,queued=false;
const pendingReads=[];
const active=()=>!!$('list')&&!document.getElementById('private').hidden;
function date(v){const d=new Date(String(v).includes('T')?v:String(v).replace(' ','T')+'Z');return Number.isNaN(d.valueOf())?'':d.toLocaleString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
function render(data){
 const list=$('list');list.replaceChildren();const count=data.unread;
 $('count').textContent=count>99?'99+':String(count);$('count').hidden=!count;$('nav').setAttribute('aria-label','Notifications'+(count?' — '+count+' unread':''));$('readall').disabled=!count;
 $('status').textContent=count+' unread · '+data.notifications.length+' recent notifications'+(data.unavailable?.length?' · Some activity sources unavailable.':'');
 if(!data.notifications.length){list.append(el('p','No recent notifications.'));return}
 for(const n of data.notifications){
  const row=el('div');row.className='club-notification'+(n.read?'':' is-unread');const icon=el('span',icons[n.kind]||'🔔');icon.className='club-notification-icon';icon.setAttribute('aria-hidden','true');
  const body=el('div');body.className='club-notification-body';const title=el('strong',n.title);body.append(title,el('p',n.description),el('small',date(n.date)));
  const actions=el('div');actions.className='club-notification-row-actions';if(!n.read){const tag=el('span','Unread');tag.className='club-notification-tag';actions.append(tag)}
  if(targets.has(n.target)){const link=el('a','View ↗');link.href=n.target;if(!n.read)link.addEventListener('click',()=>read({action:'read',key:n.key}));actions.append(link)}
  if(!n.read){const b=el('button','Mark read');b.type='button';b.onclick=()=>read({action:'read',key:n.key});actions.append(b)}
  row.append(icon,body,actions);list.append(row);
 }
}
async function request(body){const r=await fetch('/api/members/notifications',{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json().catch(()=>null);if(!r.ok||!Array.isArray(d?.notifications))throw Error(d?.error||'Notifications unavailable.');return d}
async function refresh(body){
 if(!active())return;if(busy){if(body){if(!pendingReads.some(x=>x.action===body.action&&x.key===body.key))pendingReads.push(body)}else queued=true;return}busy=true;$('refresh').disabled=true;$('readall').disabled=true;
 try{render(await request(body));lastLoad=Date.now()}catch(e){$('status').textContent=e.message;$('readall').disabled=false}finally{busy=false;$('refresh').disabled=false;if(!active()){pendingReads.length=0;queued=false}else if(pendingReads.length){refresh(pendingReads.shift())}else if(queued){queued=false;refresh()}}
}
const read=body=>refresh(body);
window.loadClubNotifications=()=>{if(!active())return; $('refresh').onclick=()=>refresh();$('readall').onclick=()=>read({action:'read-all'});if(!started){started=true;setInterval(()=>{if(active()&&!document.hidden&&Date.now()-lastLoad>=90000)refresh()},90000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active()&&Date.now()-lastLoad>=30000)refresh()});document.addEventListener('brysi-notifications-update',()=>refresh())}return refresh()};
})();