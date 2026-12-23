(()=>{
 const live=document.querySelector('#live');
 if(!live||!['release-live-experience.djbrysi-website.pages.dev','www.djbrysi.co.uk'].includes(location.hostname))return;
 const root=document.createElement('section');root.className='brysi-hub-card';root.hidden=true;
 root.style.cssText='margin-top:24px;padding:24px;border:1px solid #9b63ee;border-radius:15px;background:#21142f;color:white';
 root.innerHTML=`<p class="eyebrow">LIVE COMMUNITY</p><h3>LET BRYSI KNOW YOU'RE WATCHING</h3><p id="viewer-mode"></p><form><label for="viewer-nickname">Your nickname</label><input id="viewer-nickname" required maxlength="40" style="display:block;width:100%;max-width:320px;margin:12px 0;padding:12px;color:white;background:#100b19;border:1px solid #9b63ee;border-radius:8px"><p>Brysi can see your nickname, attendance and reactions.</p><button class="btn primary">I'M TUNED IN 🔥</button></form><p id="viewer-checked" hidden>You're checked in! 🎧</p><h3 id="viewer-track"></h3><div style="display:flex;flex-wrap:wrap;gap:8px" id="viewer-reactions"><button class="btn" data-vote="love">🔥 Love it</button><button class="btn" data-vote="like">👍 Like it</button><button class="btn" data-vote="not_for_me">💩 Not for me</button></div><p role="status" aria-live="polite"></p>`;
 live.append(root);
 const $=s=>root.querySelector(s),form=$('form'),status=$('[role=status]'),buttons=[...root.querySelectorAll('[data-vote]')];let state=null,busy=false,lastGood=0;
 function render(){root.hidden=!state;if(!state)return;
  $('#viewer-mode').textContent=state.test?'Release preview — test attendance only':state.live?'Brysi is live!':'Brysi is currently offline.';
  form.hidden=!state.live||state.checkedIn;$('#viewer-checked').hidden=!state.checkedIn;
  $('#viewer-track').textContent=state.current?state.current.artist+' — '+state.current.title:state.live?'Waiting for the next track…':'';
  $('#viewer-reactions').hidden=!state.live||!state.current;
  // Keep hidden behavior even if the inline flex display wins.
  $('#viewer-reactions').style.display=state.live&&state.current?'flex':'none';
  buttons.forEach(b=>{b.disabled=busy||!state.checkedIn||!state.current;b.setAttribute('aria-pressed',String(state.reaction===b.dataset.vote));b.style.borderColor=state.reaction===b.dataset.vote?'#ff963f':''});
  form.querySelector('button').disabled=busy;
 }
 async function refresh(){if(busy)return;try{const r=await fetch('/api/live-viewer',{cache:'no-store'});if(!r.ok)throw Error();state=await r.json();lastGood=Date.now();render()}catch{if(Date.now()-lastGood>180000)state=null;render()}}
 async function send(data){if(busy)return;busy=true;render();try{const r=await fetch('/api/live-viewer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to save');status.textContent=data.action==='vote'?'Reaction saved — thanks!':'Check-in recorded. Thanks for joining!';}catch(e){status.textContent=e.message||'Please try again.'}finally{busy=false;await refresh();render()}}
 form.addEventListener('submit',e=>{e.preventDefault();send({action:'checkin',nickname:$('#viewer-nickname').value})});
 buttons.forEach(b=>b.addEventListener('click',()=>{if(state?.current)send({action:'vote',track_id:state.current.id,reaction:b.dataset.vote})}));
 refresh();setInterval(()=>{if(!document.hidden)refresh()},12000);
})();
