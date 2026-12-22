(()=>{
'use strict';
let busy=false;
const labels={exclusive:'Members-only mix',early:'Early access',announcement:'Announcement',live:'Live show'};
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text??'';return n};
function safeLink(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:null}catch{return null}}
window.loadClubContent=async function(){
 const status=document.getElementById('club-content-status'),list=document.getElementById('club-content-list'),refresh=document.getElementById('club-content-refresh');
 if(!status||busy||document.getElementById('private').hidden)return;
 refresh.onclick=window.loadClubContent;busy=true;refresh.disabled=true;status.textContent='Loading Club content…';list.replaceChildren();
 try{const r=await fetch('/api/members/content',{cache:'no-store'});if(!r.ok)throw Error(r.status===401?'Sign in again to view Club content.':'Club content unavailable.');const data=await r.json();if(!Array.isArray(data.items))throw Error('Club content unavailable.');
 for(const item of data.items){
  if(!Object.hasOwn(labels,item.kind))continue;
  const card=el('div');card.className='club-exclusive-card';const badge=el('span',labels[item.kind]);badge.className='club-exclusive-type';badge.dataset.kind=item.kind;
  card.append(badge,el('h3',item.title));
  if(item.description){const desc=el('p',item.description);desc.className='club-exclusive-description';card.append(desc)}
  if(item.available_on)card.append(el('small','Available from '+item.available_on+' UTC'));
  const link=safeLink(item.link);if(link){const a=el('a',item.kind==='exclusive'||item.kind==='early'?'Listen ↗':'Find out more ↗');a.href=link;a.rel='noopener noreferrer';a.target='_blank';a.className='club-exclusive-link';card.append(a)}
  list.append(card);
 }
 status.textContent=list.children.length?'':'No exclusive content has been published yet. Check back for new mixes and announcements.';
 }catch(e){status.textContent=e.message}finally{busy=false;refresh.disabled=false}
};
})();