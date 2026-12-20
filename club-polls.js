(()=>{
'use strict';
let busy=false;const $=id=>document.getElementById('cp-'+id),el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text??'';return n};
function render(polls){const list=$('list');list.replaceChildren();for(const p of polls){
 const card=el('div');card.className='club-poll-card';const state=el('small',p.status==='open'?'OPEN FOR VOTING':'POLL CLOSED');state.className='club-poll-state';card.append(state,el('h3',p.question));
 const voted=Number.isInteger(p.my_vote);
 if(p.status==='open'&&!voted){
  const f=el('form');const group=el('fieldset');const legend=el('legend','Choose one option');group.append(legend);
  for(const [i,text] of p.options.entries()){const label=el('label');label.className='club-poll-option';const radio=el('input');radio.type='radio';radio.name='poll-'+p.id;radio.value=String(i);radio.required=true;label.append(radio,el('span',text));group.append(label)}
  const submit=el('button','Cast vote');submit.type='submit';f.append(group,submit,el('small','One final vote per membership; you cannot change your choice.'));const status=el('p');status.setAttribute('role','status');f.append(status);
  f.onsubmit=async e=>{e.preventDefault();if(busy)return;const choice=f.querySelector('input:checked');if(!choice)return;if(!confirm('Submit your final vote?'))return;busy=true;f.inert=true;status.textContent='Saving vote…';try{const r=await fetch('/api/members/polls',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({poll_id:p.id,choice:Number(choice.value)})});const d=await r.json();if(!r.ok||!d.saved)throw Error(d.error||'Unable to vote.');document.dispatchEvent(new Event('brysi-achievement-activity'));busy=false;await window.loadClubPolls();}catch(err){status.textContent=err.message;busy=false;f.inert=false}};
  card.append(f);
 }else if(p.status==='open'){card.append(el('p','Your vote: '+p.options[p.my_vote]),el('small','Results will appear when this poll closes.'))}
 else{if(voted)card.append(el('p','Your vote: '+p.options[p.my_vote]));for(const [i,text] of p.options.entries()){const n=p.counts?.[i]||0,pct=p.total?Math.round(n*100/p.total):0;const row=el('div');row.className='club-poll-result';const title=el('span',text);const value=el('strong',n+' · '+pct+'%');const bar=el('progress');bar.max=100;bar.value=pct;bar.setAttribute('aria-label',text+' '+pct+' per cent');row.append(title,value,bar);card.append(row)}card.append(el('small',(p.total||0)+' total votes'))}
 list.append(card);
 }
 $('status').textContent=polls.length?'': 'No polls published yet. Check back soon.';
}
window.loadClubPolls=async()=>{if(!$('list')||busy||document.getElementById('private').hidden)return;busy=true;$('refresh').disabled=true;$('refresh').onclick=window.loadClubPolls;$('status').textContent='Loading Club polls…';try{const r=await fetch('/api/members/polls',{cache:'no-store'});if(!r.ok)throw Error(r.status===401?'Sign in again to vote.':'Polls unavailable.');const d=await r.json();if(!Array.isArray(d.polls))throw Error('Polls unavailable.');render(d.polls)}catch(e){$('list').replaceChildren();$('status').textContent=e.message}finally{busy=false;$('refresh').disabled=false}};
})();