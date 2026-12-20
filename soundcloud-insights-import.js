(()=>{
'use strict';
const $=id=>document.getElementById('si-'+id),form=$('form');if(!form)return;
const keys=['plays','likes','comments','reposts','downloads'],fmt=v=>v==null?'—':Number(v).toLocaleString('en-GB');
let imports=[],prepared=null,busy=false;
const text=(tag,value)=>{const n=document.createElement(tag);n.textContent=value??'';return n};
function append(body,name,plays){const tr=text('tr');tr.append(text('td',name),text('td',fmt(plays)));body.append(tr)}
function none(body,message){const tr=text('tr'),td=text('td',message);td.colSpan=2;tr.append(td);body.append(tr)}
const count=s=>{const n=Number(String(s).replace(/,/g,''));return Number.isSafeInteger(n)&&n>0?n:null};
function parse(raw){
 const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),rows=[];let pending='',unmatched=0;
 const label=/^(?:top listeners|see all|last \d+ days?|listeners|plays|fans|\d+\s*followers?|\d+|\d+\.)$/i;
 const playLine=/^(\d[\d,]*)\s+plays?(?:\s*[·•|,]?\s*\d[\d,]*\s+followers?)?$/i;
 const inline=/^(.+?)\s+(\d[\d,]*)\s+plays?(?:\s*[·•|,]?\s*\d[\d,]*\s+followers?)?$/i;
 function add(name,value){const n=count(value);name=name.trim();if(!name||!n||name.length>150)throw Error('Check listener name and play count: '+name.slice(0,60));rows.push({name,plays:n});pending=''}
 for(const line of lines){
  let m=line.match(/^(.+?)\t+([\d,]+)(?:\t+[\d,]+)?$/);if(m){add(m[1],m[2]);continue}
  m=line.match(playLine);if(m){if(!pending)throw Error('A play count has no listener name. Check the pasted rows.');add(pending,m[1]);continue}
  m=line.match(inline);if(m){add(m[1],m[2]);continue}
  if(label.test(line))continue;
  if(pending)unmatched++;pending=line;
 }
 if(pending)unmatched++;
 if(rows.length>50)throw Error('Import no more than 50 listeners at a time.');
 if(lines.length&&!rows.length)throw Error('No listener rows recognised. Use a name on one line and a play count on the next.');
 rows.sort((a,b)=>b.plays-a.plays);return {rows,unmatched};
}
function setDefaults(){const today=new Date().toISOString().slice(0,10),start=new Date(Date.parse(today+'T00:00:00Z')-29*86400000).toISOString().slice(0,10);$('from').value=start;$('to').value=today;$('from').max=today;$('to').max=today}
function invalidate(){prepared=null;$('save').disabled=true;$('preview-list').replaceChildren();$('feedback').textContent=''}
function preview(){invalidate();if(!form.reportValidity())return;
 try{const start=$('from').value,end=$('to').value;if(start>end)throw Error('Start date must be before or equal to the end date.');
 const metrics={};for(const k of keys){const v=$(k).value;metrics[k]=v===''?null:Number(v);if(metrics[k]!==null&&(!Number.isSafeInteger(metrics[k])||metrics[k]<0))throw Error('Invalid '+k+' total.')}
 const {rows,unmatched}=parse($('text').value);if(!rows.length&&keys.every(k=>metrics[k]===null))throw Error('Enter at least one total or listener.');
 prepared={start,end,metrics,listeners:rows};const body=$('preview-list');for(const r of rows)append(body,r.name,r.plays);if(!rows.length)none(body,'No listener rows — period totals only.');
 $('feedback').textContent=rows.length+' listeners recognised. '+(unmatched?unmatched+' unrecognised text lines skipped. ':'')+'Check these against SoundCloud before saving.';$('save').disabled=false;
 }catch(e){$('feedback').textContent=e.message}
}
function render(){const i=Number($('period').value),report=$('period').value===''?null:imports[i],m=$('metrics'),body=$('list');m.replaceChildren();body.replaceChildren();if(!report){none(body,'No Insights imported yet.');$('status').textContent='Choose Import Insights to add SoundCloud figures.';return}
 for(const k of keys){const card=text('div');card.className='card';card.append(text('span',k[0].toUpperCase()+k.slice(1)),text('strong',fmt(report.metrics[k])),text('small','Selected period'));m.append(card)}
 for(const r of report.listeners)append(body,r.name,r.plays);if(!report.listeners.length)none(body,'No listener names imported for this period.');$('status').textContent=report.start+' to '+report.end+' UTC · '+report.listeners.length+' imported listeners · saved '+new Date(report.imported_at).toLocaleString('en-GB',{timeZone:'Europe/London'})+' UK.';
}
async function load(selected){try{const r=await fetch('/api/soundcloud-insights-import',{cache:'no-store'}),data=await r.json();if(!r.ok||!Array.isArray(data.imports))throw Error(data.error||'Insights unavailable');imports=data.imports;window.brysiPerformance?.publish('insights',imports);$('period').replaceChildren();if(!imports.length)$('period').append(new Option('No saved reports',''));else for(const [i,row] of imports.entries())$('period').append(new Option(row.start+' to '+row.end,String(i)));if(selected){const index=imports.findIndex(x=>x.start===selected.start&&x.end===selected.end);if(index>=0)$('period').value=String(index)}render()}catch(e){window.brysiPerformance?.publish('insights',null);$('status').textContent=e.message}}
async function send(payload){const r=await fetch('/api/soundcloud-insights-import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),d=await r.json();return {r,d}}
form.addEventListener('input',invalidate);$('preview').onclick=preview;$('period').onchange=render;
form.onsubmit=async e=>{e.preventDefault();if(!prepared||busy)return;busy=true;form.inert=true;const payload=prepared;$('feedback').textContent='Saving…';try{
 let {r,d}=await send(payload);if(r.status===409){if(!confirm('Replace the existing Insights report for '+payload.start+' to '+payload.end+'?')){ $('feedback').textContent='Existing report kept.';return}({r,d}=await send({...payload,replace:true}))}
 if(!r.ok||!d.saved)throw Error(d.error||'Unable to save');await load(payload);document.dispatchEvent(new Event('brysi-insights-saved'));invalidate();$('feedback').textContent='Saved '+d.count+' listener rows. The report is private.';
 }catch(e){$('feedback').textContent=e.message}finally{busy=false;form.inert=false}
};
setDefaults();load();
})();