(()=>{
"use strict";
if(!['release-live-experience.djbrysi-website.pages.dev','www.djbrysi.co.uk'].includes(location.hostname))return;
const admin=document.querySelector('#reaction-admin'), live=document.querySelector('#live'), testToggle=document.querySelector('#live-test'), nickname=document.querySelector('#live-nickname');
if(!admin)return;
const root=admin||document.createElement('section');
if(!admin){root.className='brysi-hub-card';root.style.cssText='padding:24px;margin-top:20px;background:#170e23;border:1px solid #9b63ee';live.append(root);}
root.innerHTML=admin?`
<h2>Now playing &amp; track reactions</h2>
<p class="muted">Manually set the track playing. Test votes stay separate from real streams.</p>
<form id="reaction-set"><label>Mode <select id="reaction-mode"><option value="test">Test mode</option><option value="real">Real live set</option></select></label>
<div class="rx-fields"><label>Artist<input id="reaction-artist" required maxlength="100"></label><label>Track title<input id="reaction-title" required maxlength="160"></label></div>
<div class="rx-actions"><button type="submit">Set now playing</button><button id="reaction-close" type="button">Close voting</button></div></form>
<div class="rx-current"><span>NOW PLAYING</span><h3 id="reaction-track">Loading…</h3><div id="reaction-counts"></div></div>
<p id="reaction-status" role="status"></p>
<h3>Recent track reactions</h3><p id="reaction-names-note" class="muted"></p><div class="table-wrap"><table><thead><tr><th>Track</th><th>🔥 Love</th><th>👍 Like</th><th>💩 Not for me</th><th>Who reacted</th></tr></thead><tbody id="reaction-history"></tbody></table></div>`:`
<p class="eyebrow">NOW PLAYING · REACTIONS</p><h3 id="reaction-track">Loading…</h3><p id="reaction-mode-label"></p><div class="rx-actions" id="reaction-buttons"><button type="button" data-vote="love" aria-pressed="false">🔥 Love it</button><button type="button" data-vote="like" aria-pressed="false">👍 Like it</button><button type="button" data-vote="not_for_me" aria-pressed="false">💩 Not for me</button></div><p>Check in above before voting. You can change your reaction during the current track.</p><p id="reaction-status" role="status"></p>`;
const style=document.createElement('style');style.textContent=`
.rx-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.rx-fields label{min-width:0}.rx-fields input{display:block;width:100%;padding:12px;background:#100b19;color:#fff;border:1px solid #8150aa;border-radius:6px;margin-top:6px;font:inherit}.rx-actions{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.rx-actions button{font:inherit;background:#291738;border:1px solid #9b63ee;color:white;padding:12px 16px;border-radius:6px;cursor:pointer}.rx-actions button[aria-pressed=true]{background:#ff963f;color:#160d08;border-color:#ff963f}.rx-actions button:disabled{opacity:.45;cursor:not-allowed}.rx-current{margin:16px 0;padding:18px;background:#120c1b;border:1px solid #694080;border-left:3px solid #ff963f;border-radius:8px}.rx-current span{color:#ffad68;font-size:12px;font-weight:bold;letter-spacing:2px}.rx-current h3{font-size:24px;margin:8px 0;overflow-wrap:anywhere}#reaction-admin{margin:18px 0}#reaction-track{overflow-wrap:anywhere}#reaction-counts{color:#f1e0fa}#reaction-status{color:#ffbf84;min-height:1.5em}@media(max-width:600px){.rx-fields{grid-template-columns:1fr}}
`;document.head.append(style);
const $=id=>root.querySelector('#'+id),status=$('reaction-status'),track=$('reaction-track'),controls=[...root.querySelectorAll('[data-vote]')];let current=null,currentMode=null,selected=null,busy=false,seq=0,refreshing=false;
const isTest=()=>admin?$('reaction-mode').value==='test':testToggle.checked;
function buttons(){controls.forEach(b=>{b.disabled=busy||!current;b.setAttribute('aria-pressed',String(!!current&&selected===b.dataset.vote))});if(admin)$('reaction-close').disabled=busy||!current;}
function render(data){if(current?.id!==data.current?.id||currentMode!==data.test)selected=null;current=data.current;currentMode=data.test;
 track.textContent=current?current.artist+' — '+current.title:(data.session?'No track set yet':'Brysi is offline');
 if(admin){
 $('reaction-counts').textContent=current?'🔥 '+current.love+' love · 👍 '+current.likes+' like · 💩 '+current.not_for_me+' not for me':'Voting is closed.';
 const body=$('reaction-history');body.replaceChildren();const labels={love:'🔥 Love it',like:'👍 Like it',not_for_me:'💩 Not for me'};const icons={love:'🔥',like:'👍',not_for_me:'💩'};const votes=Array.isArray(data.votes)?data.votes:[];$('reaction-names-note').textContent=data.votes_truncated?'Showing the latest 500 individual reactions. Totals include all votes.':'';
 for(const row of data.history){const tr=document.createElement('tr');for(const v of [row.artist+' — '+row.title,row.love,row.likes,row.not_for_me]){const td=document.createElement('td');td.textContent=v;tr.append(td)}const names=document.createElement('td');const voters=votes.filter(v=>v.track_id===row.id);for(const v of voters){const line=document.createElement('div');line.append(document.createTextNode(v.nickname+' '));const icon=document.createElement('span');icon.textContent=icons[v.reaction]||'—';icon.setAttribute('role','img');icon.setAttribute('aria-label',labels[v.reaction]||v.reaction);icon.title=labels[v.reaction]||v.reaction;line.append(icon);names.append(line)}if(!voters.length)names.textContent='—';tr.append(names);body.append(tr)}
 }else $('reaction-mode-label').textContent=data.test?'Test mode — votes do not count towards real sets.':'Real live reactions';
 buttons();
}
async function refresh(){
 if(refreshing||busy)return;refreshing=true;const token=++seq,test=isTest();
 try{const r=await fetch('/api/live-reactions?test='+(test?'1':'0')+(admin?'&details=1':''),{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Reactions unavailable');if(token===seq&&isTest()===test)render(d)}
 catch(e){if(token===seq){current=null;track.textContent='Reactions unavailable';status.textContent=e.message;buttons()}}
 finally{refreshing=false}
}
async function send(data){
 if(busy)return;busy=true;++seq;buttons();if(admin)$('reaction-set').querySelector('[type=submit]').disabled=true;
 try{const r=await fetch('/api/live-reactions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,test:isTest()})}),d=await r.json();if(!r.ok)throw Error(d.error||'Unable to save');
 if(data.action==='vote'&&current?.id===data.track_id){selected=d.reaction;status.textContent=d.test?'Test reaction saved.':'Reaction saved — thanks!'}
 else{status.textContent=data.action==='set'?'Now playing updated.':'Voting closed.'}
 }catch(e){status.textContent=e.message}finally{busy=false;if(admin)$('reaction-set').querySelector('[type=submit]').disabled=false;buttons();if(!refreshing)refresh();}
}
function changed(){++seq;current=null;selected=null;status.textContent='';track.textContent='Loading…';buttons();if(!refreshing)refresh();}
let modeChosen=false;
async function useRealWhenLive(){
 if(modeChosen||busy||!isTest())return;
 try{const r=await fetch('/api/twitch-status',{cache:'no-store'}),d=await r.json();if(!r.ok||!d.live||modeChosen||busy||!isTest())return;$('reaction-mode').value='real';changed();status.textContent='Brysi is live, so this is set to Real live set.'}catch{}
}
if(admin){$('reaction-mode').addEventListener('change',()=>{modeChosen=true;changed()});useRealWhenLive();setInterval(()=>{if(!document.hidden)useRealWhenLive()},15000);$('reaction-set').addEventListener('submit',e=>{e.preventDefault();send({action:'set',artist:$('reaction-artist').value,title:$('reaction-title').value})});$('reaction-close').addEventListener('click',()=>send({action:'close'}))}
else{testToggle.addEventListener('change',changed);nickname.addEventListener('input',()=>{selected=null;buttons()});controls.forEach(b=>b.addEventListener('click',()=>{if(!current||!nickname.value.trim()){status.textContent='Enter your check-in nickname above.';return}send({action:'vote',track_id:current.id,nickname:nickname.value,reaction:b.dataset.vote})}))}
if(admin)document.addEventListener('brysi-now-playing-updated',refresh);buttons();refresh();setInterval(()=>{if(!document.hidden)refresh()},10000);
})();
