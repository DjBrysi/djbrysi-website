(()=>{
'use strict';
const $=id=>document.getElementById('stage-'+id);if(!$('importer'))return;
const el=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
let candidates=[],selected=new Set(),page=0,busy=false,stop=false;const pageSize=50;
function filtered(){const q=$('search').value.trim().toLowerCase();return candidates.filter(t=>(t.artist+' '+t.title+' '+(t.categories||[]).join(' ')).toLowerCase().includes(q))}
function controls(){const n=selected.size;$('register').disabled=busy||!n||!$('evidence').value.trim()||!$('confirm').checked;$('register').textContent='Register '+n+' selected previews (disabled)';for(const id of ['search','select','clear','evidence','confirm'])$(id).disabled=busy}
function render(){
 const rows=filtered(),pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,pages-1);
 const list=$('candidates');list.replaceChildren();const fragment=document.createDocumentFragment();
 for(const t of rows.slice(page*pageSize,(page+1)*pageSize)){
  const line=el('div');line.style.cssText='display:flex;align-items:center;gap:12px;border-bottom:1px solid #493453;padding:8px 2px;flex-wrap:wrap';
  const label=el('label');label.style.cssText='display:flex;align-items:center;gap:10px;flex:1;min-width:180px;overflow-wrap:anywhere';
  const box=el('input');box.type='checkbox';box.checked=selected.has(t.id);box.disabled=busy;box.style.cssText='width:auto;margin:0;accent-color:#ff963f';box.onchange=()=>{if(box.checked)selected.add(t.id);else selected.delete(t.id);$('selection').textContent=summary(rows,pages);controls()};
  label.append(box,el('span',t.artist+' — '+t.title+(t.categories?.length?' · '+t.categories.join(', '):'')));const preview=el('button','Listen');preview.type='button';preview.disabled=busy;preview.onclick=()=>{const player=$('player');player.hidden=false;player.src='/api/mix-admin/staged-preview?id='+encodeURIComponent(t.id);player.play().catch(()=>{$('progress').textContent='Unable to play this staged preview. Check the audio player.'})};line.append(label,preview);fragment.append(line)
 }
 list.append(fragment);if(!rows.length)list.append(el('p',candidates.length?'No matching tracks.':'No unique unregistered clips found.'));
 $('selection').textContent=summary(rows,pages);controls();$('prev').disabled=busy||page===0;$('next').disabled=busy||page>=pages-1;
}
function summary(rows,pages){return candidates.length+' eligible · '+rows.length+' matching · '+selected.size+' selected · page '+(page+1)+' of '+pages}
window.addEventListener('brysi-stage-audit',e=>{if(busy)return;candidates=Array.isArray(e.detail)?e.detail:[];const available=new Set(candidates.map(t=>t.id));selected=new Set([...selected].filter(i=>available.has(i)));page=0;$('importer').hidden=false;render()});
$('search').oninput=()=>{page=0;render()};$('select').onclick=()=>{for(const t of filtered())selected.add(t.id);render()};$('clear').onclick=()=>{selected.clear();render()};$('prev').onclick=()=>{page=Math.max(0,page-1);render()};$('next').onclick=()=>{page++;render()};$('evidence').oninput=controls;$('confirm').onchange=controls;
$('cancel').onclick=()=>{stop=true;$('cancel').disabled=true;$('progress').textContent+=' · stopping after current clip'};
$('register').onclick=async()=>{
 if(busy||!selected.size||!$('evidence').value.trim()||!$('confirm').checked)return;
 const batch=candidates.filter(t=>selected.has(t.id)),evidence=$('evidence').value.trim();
 if(!confirm('Register '+batch.length+' selected clips as disabled previews? Confirm your permission evidence covers every selected recording. No playback will be enabled.'))return;
 busy=true;stop=false;$('audit').disabled=true;$('cancel').hidden=false;$('cancel').disabled=false;$('failures').replaceChildren();$('player').pause();render();
 const done=new Set();let registered=0,skipped=0,failed=0,attempted=0;
 for(const t of batch){
  if(stop)break;
  $('progress').textContent='Processing '+(attempted+1)+' of '+batch.length+' · '+t.artist+' — '+t.title;
  try{const r=await fetch('/api/mix-admin/audio-catalogue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'promote',id:t.id,sha256:t.sha256,evidence,confirm:true})});const d=await r.json().catch(()=>null);
   if(!r.ok||(!d?.registered&&!d?.skipped)){if([401,403,429,503].includes(r.status))stop=true;throw Error(d?.error||'HTTP '+r.status)}
   if(d.registered)registered++;else skipped++;done.add(t.id);selected.delete(t.id);
  }catch(err){failed++;$('failures').append(el('p',t.artist+' — '+t.title+': '+err.message));}
  attempted++;
 }
 candidates=candidates.filter(t=>!done.has(t.id));busy=false;$('audit').disabled=false;$('cancel').hidden=true;render();$('progress').textContent=(stop?'Stopped · ':'')+registered+' registered disabled · '+skipped+' already registered · '+failed+' failed · '+(batch.length-attempted)+' not processed. Successful clips were not enabled. Remaining selections can be retried.';
 document.getElementById('ap-refresh')?.click();
};
})();