(()=>{
'use strict';
const $=id=>document.getElementById('exclusive-'+id);
if(!$('form'))return;
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text??'';return n};
const labels={exclusive:'Members-only mix',early:'Early access',announcement:'Announcement',live:'Live show'};
let items=[],editing=null,dirty=false,busy=false,loaded=false;
function edit(item){editing=item;dirty=false;$('heading').textContent=item?'Edit Club item':'New Club item';$('kind').value=item?.kind||'exclusive';$('title').value=item?.title||'';$('description').value=item?.description||'';$('link').value=item?.link||'';$('date').value=item?.available_on||'';$('published').checked=!!item?.published;$('feedback').textContent=''}
function canDiscard(){return !dirty||confirm('Discard unsaved Club content edits?')}
function state(item){return !item.published?'Draft':item.available_on&&item.available_on>new Date().toISOString().slice(0,10)?'Scheduled · '+item.available_on+' UTC':'Published'}
function render(){const parent=$('list');parent.replaceChildren();if(!items.length){parent.append(el('p','No Club content yet. Create your first item below.'));return}
 for(const i of items){const row=el('div');row.className='club-admin-item';const info=el('div');info.append(el('strong',i.title),el('small',labels[i.kind]+' · '+state(i)));const b=el('button','Edit');b.type='button';b.onclick=()=>{if(canDiscard())edit(i)};row.append(info,b);parent.append(row)}
}
async function api(body){const r=await fetch('/api/mix-admin/control?view=club-content',{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const d=await r.json().catch(()=>null);if(!r.ok||!d)throw Error(d?.error||'Club content unavailable.');return d}
async function load(){if(busy)return;busy=true;$('refresh').disabled=$('save').disabled=true;$('status').textContent='Loading Club content…';
 try{const d=await api();if(!Array.isArray(d.items))throw Error('Unexpected content response.');items=d.items;loaded=true;render();$('status').textContent=items.length+' items · drafts and published releases';if(editing){const item=items.find(i=>i.id===editing.id);edit(item||null)}}catch(e){$('status').textContent=e.message}finally{busy=false;$('refresh').disabled=$('save').disabled=false}
}
$('form').addEventListener('input',()=>dirty=true);$('new').onclick=()=>{if(canDiscard())edit(null)};$('refresh').onclick=()=>{if(canDiscard()){dirty=false;edit(null);load()}};
$('form').onsubmit=async e=>{e.preventDefault();if(busy)return;
 const body={id:editing?.id,revision:editing?.revision||0,kind:$('kind').value,title:$('title').value,description:$('description').value,link:$('link').value,available_on:$('date').value,published:$('published').checked};
 if(['exclusive','early'].includes(body.kind)&&!body.link.trim()){$('feedback').textContent='Enter a listening link for this release.';return}
 if(body.published&&!editing?.published&&!confirm('Publish this item to active Club members when available?'))return;
 busy=true;$('form').inert=true;$('refresh').disabled=$('new').disabled=true;$('feedback').textContent='Saving…';
 try{const result=await api(body);const data=await api();if(!Array.isArray(data.items))throw Error('Saved, but could not reload the list. Refresh before editing again.');items=data.items;loaded=true;render();edit(items.find(i=>i.id===result.id)||null);$('status').textContent=items.length+' items · drafts and published releases';$('feedback').textContent=body.published?'Saved. '+(body.available_on&&body.available_on>new Date().toISOString().slice(0,10)?'Scheduled for '+body.available_on+' UTC.':'Now available to active members.'):'Saved as a draft; hidden from members.';
 }catch(err){$('feedback').textContent=err.message}finally{busy=false;$('form').inert=false;$('refresh').disabled=$('new').disabled=false}
};
document.addEventListener('brysi-club-content-open',()=>{if(!loaded&&!dirty)load()});if(!document.getElementById('cc-content').hidden)load();
})();