(()=>{
'use strict';
const $=id=>document.getElementById(id);
if(!$('twitch-analytics'))return;
const make=(tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value??'';if(cls)e.className=cls;return e;};
const count=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString('en-GB'):'—';
const when=v=>Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('en-GB',{timeZone:'Europe/London',dateStyle:'medium',timeStyle:'short'}):'—';
const codes={auth:'Twitch API access is not available for this metric.',timeout:'Twitch did not respond in time.',network:'Twitch connection failed.',rate_limit:'Twitch is rate limiting requests.',redirect:'Unexpected Twitch API redirect.',response:'Unexpected Twitch response.',upstream:'Twitch service error.',channel:'Channel not found.',sections_unavailable:'Twitch statistics unavailable.'};
let serial=0,busy=false;
function card(name,value,note){
 const node=make('div',null,'card');node.append(make('span',name),make('strong',value),make('small',note));$('tw-metrics').append(node);
}
function table(id,list,kind,error){
 const dest=$(id);dest.replaceChildren();
 if(!Array.isArray(list)){dest.append(make('p',codes[error]||'Unavailable.','muted'));return;}
 if(!list.length){dest.append(make('p',kind==='clip'?'No clips found in this period.':'No retained broadcasts found.','muted'));return;}
 const tbl=make('table'),head=make('thead'),hr=make('tr'),body=make('tbody');
 for(const value of ['Title','Created (UK)','Views'])hr.append(make('th',value));head.append(hr);
 for(const row of list){
  const r=make('tr'),title=make('td'),a=make('a',row.title);
  if(kind==='clip'&&/^[a-zA-Z0-9_-]{1,150}$/.test(row.id))a.href='https://clips.twitch.tv/'+row.id;
  else if(kind==='video'&&/^\d{1,30}$/.test(row.id))a.href='https://www.twitch.tv/videos/'+row.id;
  if(a.href){a.target='_blank';a.rel='noopener noreferrer';title.append(a);}else title.textContent=row.title;
  r.append(title,make('td',when(row.created)),make('td',count(row.views)));body.append(r);
 }
 tbl.append(head,body);const scroll=make('div',null,'scroll');scroll.append(tbl);dest.append(scroll);
}
function clear(){for(const id of ['tw-metrics','tw-videos','tw-clips'])$(id).replaceChildren();$('tw-details').hidden=true;}
function render(data){
 const live=data.live,errors=data.errors||{};
 card('Followers',count(data.followers),data.followers===null?(errors.followers==='auth'?'Requires additional Twitch authorisation.':codes[errors.followers]||'Unavailable.'):'Current total, not new followers in period');
 card('Stream status',live?.online===true?'LIVE':live?.online===false?'Offline':'—',live?.online===true?live.title:live?.online===false?'Not currently broadcasting':codes[errors.live]||'Unavailable.');
 card('Current viewers',live?.online===true?count(live.viewers):'—',live?.online===false?'Not live':live?.online===true?'Current concurrent viewers':'Unavailable');
 card('Retained broadcasts',Array.isArray(data.videos)?count(data.videos.length):'—','Up to 20 most recent available VODs; not all-time');
 $('tw-status').textContent='Retrieved '+when(data.updated)+' UK · '+(Object.keys(errors).length?'Some metrics unavailable.':'Current Twitch API data.');
 table('tw-videos',data.videos,'video',errors.videos);
 table('tw-clips',data.clips,'clip',errors.clips);
 $('tw-details').hidden=false;
}
async function load(){
 const request=++serial,period=Number($('tw-period').value);busy=true;clear();$('tw-status').textContent='Loading Twitch statistics…';
 try{
  const response=await fetch('/api/mix-admin/twitch-analytics?period='+period,{cache:'no-store'}),data=await response.json();
  if(serial!==request)return;
  if(!response.ok||data?.status!=='ok'){const code=data?.code;$('tw-status').textContent=data?.status==='not_configured'?'Twitch reporting is not connected in this environment.':Object.hasOwn(codes,code)?codes[code]:'Twitch reporting unavailable. Try refreshing or open Twitch.';return;}
  if(data.period!==period||data.channel!=='brysi84')throw Error('Invalid report');
  render(data);
 }catch{if(serial===request){clear();$('tw-status').textContent='Twitch reporting unavailable. Try refreshing or open Twitch.';}}
 finally{if(serial===request)busy=false;}
}
$('tw-period').addEventListener('change',load);$('tw-refresh').addEventListener('click',load);$('refresh')?.addEventListener('click',load);
setInterval(()=>{if(!document.hidden&&!busy)load();},60000);
load();
})();
