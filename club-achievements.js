(()=>{
'use strict';
const $=id=>document.getElementById('ba-'+id),el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
let busy=false,again=false,timer,lastEarned=null;
const fmt=x=>Number(x).toLocaleString('en-GB');
function date(v){if(!v)return '';const d=new Date(v.includes('T')?v:v.replace(' ','T')+'Z');return Number.isNaN(d.valueOf())?'':d.toLocaleDateString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',year:'numeric'})}
function render(data){
 const groups=$('groups');groups.replaceChildren();$('status').textContent=fmt(data.earned)+' of '+fmt(data.total)+' achievements unlocked';$('meter').max=Math.max(1,data.total);$('meter').value=data.earned;$('progress').hidden=false;
 const byGroup=new Map();
 for(const badge of data.achievements){if(!byGroup.has(badge.group))byGroup.set(badge.group,[]);byGroup.get(badge.group).push(badge)}
 for(const [name,items] of byGroup){
  const section=el('div');section.className='club-achievement-group';section.append(el('h3',name));const grid=el('div');grid.className='club-achievement-grid';
  for(const b of items){
   const earned=!!b.earned_at,c=el('div');c.className='club-achievement-card'+(earned?' is-earned':'');
   const top=el('div');top.className='club-achievement-top';const icon=el('span',b.icon);icon.className='club-achievement-icon';icon.setAttribute('aria-hidden','true');const tag=el('span',earned?'Unlocked':'Locked');tag.className='club-achievement-tag';top.append(icon,tag);
   c.append(top,el('strong',b.name),el('p',b.description));
   if(earned)c.append(el('small',date(b.earned_at)?'Unlocked '+date(b.earned_at):'Unlocked'));
   else if(b.progress==null)c.append(el('small','Progress unavailable'));
   else{const progress=el('progress');progress.max=b.target;progress.value=Math.min(b.target,b.progress);progress.setAttribute('aria-label',b.name+' progress');c.append(progress,el('small',fmt(Math.min(b.target,b.progress))+' / '+fmt(b.target)))}
   grid.append(c);
  }
  section.append(grid);groups.append(section);
 }
}
window.loadClubAchievements=async()=>{
 if(!$('groups')||document.getElementById('private').hidden)return;
 if(busy){again=true;return}busy=true;$('refresh').disabled=true;$('refresh').onclick=window.loadClubAchievements;$('status').textContent='Loading achievements…';
 try{const r=await fetch('/api/members/achievements',{cache:'no-store'});if(!r.ok)throw Error(r.status===401||r.status===403?'Sign in again to view achievements.':'Achievements unavailable.');const data=await r.json();if(!Array.isArray(data.achievements))throw Error('Achievements unavailable.');render(data);if(lastEarned!==null&&lastEarned!==data.earned)document.dispatchEvent(new Event('brysi-notifications-update'));lastEarned=data.earned}
 catch(e){$('groups').replaceChildren();$('progress').hidden=true;$('status').textContent=e.message}
 finally{busy=false;$('refresh').disabled=false;if(again){again=false;window.loadClubAchievements()}}
};
document.addEventListener('brysi-achievement-activity',()=>{clearTimeout(timer);timer=setTimeout(()=>window.loadClubAchievements(),350)});
})();