(()=>{
'use strict';
const el=id=>document.getElementById(id),node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b};
async function api(body){
 const r=await fetch('/api/members/playlists',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}:{cache:'no-store'});
 const d=await r.json().catch(()=>null);if(!r.ok||!Array.isArray(d?.playlists))throw Error(d?.error||'Playlists unavailable');return d;
}
function members(){
 let busy=false;const list=el('pl-list'),status=el('pl-status'),refresh=el('pl-refresh');
 function render(playlists){
  list.replaceChildren();
  if(!playlists.length){list.append(node('p','No saved playlists yet. Create your first one in the mix builder.'));return}
  for(const p of playlists){
   const row=document.createElement('div');row.className='playlist-row';
   const info=document.createElement('div');info.append(node('strong',p.name),node('small',p.track_ids.length+' tracks'));
   const actions=document.createElement('div');actions.className='playlist-actions';
   const a=node('a','Open in mix builder ↗');a.href='/build-your-mix.html?playlist='+encodeURIComponent(p.id);
   actions.append(a,button('Delete',async()=>{if(busy||!confirm('Delete playlist “'+p.name+'”? This will not affect submitted mix requests.'))return;await run({action:'delete',id:p.id,version:p.version})}));
   row.append(info,actions);list.append(row);
  }
 }
 async function run(body){if(busy)return;busy=true;refresh.disabled=true;list.inert=true;status.textContent=body?'Deleting…':'Loading playlists…';try{const d=await api(body);render(d.playlists);status.textContent=body?'Playlist deleted.':d.playlists.length+' of 30 playlists saved.'}catch(e){status.textContent=e.message}finally{busy=false;refresh.disabled=false;list.inert=false}}
 refresh.onclick=()=>run();run();
}
function builder({selection,apply,getMixName}){
 const panel=el('mix-playlists'),select=el('playlist-select'),name=el('playlist-name'),status=el('playlist-status'),save=el('playlist-new'),update=el('playlist-update'),load=el('playlist-load'),refresh=el('playlist-refresh');
 let lists=[],active=null,busy=false,ready=false;
 const find=id=>lists.find(p=>p.id===id);
 function sync(){
  const hasTracks=selection().length>0;save.disabled=busy||!ready||!hasTracks||!name.value.trim();update.disabled=save.disabled||!active;load.disabled=busy||!find(select.value);refresh.disabled=busy;select.disabled=busy;name.disabled=busy;
  el('playlist-current').textContent=active?'Editing saved playlist: '+active.name:'Save your current track selection as a new playlist.';
 }
 function options(preferred){
  const previous=preferred||select.value;select.replaceChildren(new Option('Choose a saved playlist',''));
  for(const p of lists)select.add(new Option(p.name+' ('+p.track_ids.length+' tracks)',p.id));
  if(find(previous))select.value=previous;
 }
 async function refreshLists(preferred){
  if(busy)return;busy=true;sync();status.textContent='Loading playlists…';
  try{const d=await api();lists=d.playlists;ready=true;options(preferred);status.textContent=preferred&&find(preferred)?'Choose Load playlist to open your saved tracks.':lists.length+' of 30 playlists saved.'}
  catch(e){ready=false;status.textContent=e.message}finally{busy=false;sync()}
 }
 load.onclick=()=>{
  if(busy)return;const p=find(select.value);if(!p)return;
  const current=selection();
  if(current.length&&JSON.stringify(current)!==JSON.stringify(p.track_ids)&&!confirm('Replace the current mix builder selection with “'+p.name+'”? Save it first if you want to keep it.'))return;
  const count=apply(p.track_ids,p.name);active=p;name.value=p.name;status.textContent=count+' tracks loaded.'+(count<p.track_ids.length?' Some tracks are no longer in the catalogue.':'');sync();
 };
 async function store(action){
  if(busy||!ready||!selection().length||!name.value.trim()||(action==='update'&&!active))return;
  if(action==='update'&&!confirm('Update saved playlist “'+active.name+'” with this track selection?'))return;
  const body={action,name:name.value.trim(),track_ids:selection(),...(action==='update'?{id:active.id,version:active.version}:{})};
  busy=true;sync();status.textContent='Saving playlist…';
  try{const d=await api(body);lists=d.playlists;active=find(d.changed_id)||null;options(d.changed_id);status.textContent='Playlist saved to your Club account. No mix request was submitted.'}
  catch(e){status.textContent=e.message}finally{busy=false;sync()}
 }
 name.oninput=sync;select.onchange=sync;save.onclick=()=>store('create');update.onclick=()=>store('update');refresh.onclick=()=>refreshLists();
 panel.hidden=false;name.value=getMixName()||'';sync();refreshLists(new URLSearchParams(location.search).get('playlist'));
 return {sync};
}
window.BrysiPlaylists={members,builder};
})();
