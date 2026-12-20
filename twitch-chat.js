(()=>{
'use strict';
const root=document.getElementById('twitch-chat');if(!root||location.hostname!=='v2-2-live-experience.djbrysi-website.pages.dev')return;
const $=id=>document.getElementById(id),status=$('tw-chat-status'),start=$('tw-chat-start'),stop=$('tw-chat-stop'),disconnect=$('tw-chat-disconnect'),connect=$('tw-chat-connect'),viewers=$('tw-chat-viewers'),mode=$('reaction-mode');
let socket=null,pending=null,active=false,authenticated=false,ready=false,broadcaster=null,watchdog=null,retry=null,interval=30000,queue=Promise.resolve(),generation=0;const seen=new Set();
const base='/api/twitch-chat',address='wss://eventsub.wss.twitch.tv/ws',commands=new Set(['!here','!love','!like','!poo']);
function say(text){status.textContent=text}
async function api(action,data){const r=await fetch(base+'?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store'});if(r.status===204)return {};const j=await r.json();if(!r.ok)throw Error(j.error||'Twitch request failed');return j}
function controls(){start.disabled=!authenticated||active;stop.disabled=!active;disconnect.hidden=!authenticated;connect.hidden=authenticated}
function close(){active=false;ready=false;generation++;clearTimeout(watchdog);clearTimeout(retry);const a=socket,b=pending;socket=pending=null;a?.close();b?.close();controls()}
function reconnect(){clearTimeout(retry);if(!active)return;ready=false;retry=setTimeout(()=>{if(active&&!socket&&!pending)open(address,false)},3000)}
function touch(){clearTimeout(watchdog);watchdog=setTimeout(()=>{if(active){say('Twitch connection interrupted. Reconnecting…');const a=socket,b=pending;socket=pending=null;ready=false;a?.close();b?.close();reconnect()}},interval+5000)}
function open(url,transfer){let parsed;try{parsed=new URL(url);if(parsed.protocol!=='wss:'||parsed.hostname!=='eventsub.wss.twitch.tv')throw Error()}catch{close();say('Invalid Twitch reconnect address. Start again.');return}
 const ws=new WebSocket(url);if(transfer)pending=ws;else socket=ws;touch();
 ws.onclose=()=>{if(ws!==socket&&ws!==pending)return;if(ws===pending){pending=null;if(socket&&ready){touch();return}}else socket=null;if(active){say('Twitch chat interrupted. Reconnecting…');if(!pending)reconnect()}};
 ws.onmessage=async e=>{
  if(!active||(ws!==socket&&ws!==pending))return;
  try{const msg=JSON.parse(e.data),kind=msg.metadata?.message_type,p=msg.payload;touch();
   if(kind==='session_welcome'){
    interval=(p.session.keepalive_timeout_seconds||30)*1000;touch();
    if(transfer){const old=socket;socket=ws;pending=null;old?.close();ready=true;say('Twitch chat connected — listening for commands.');return}
    const result=await api('subscribe',{session_id:p.session.id});if(!active||ws!==socket)return;broadcaster=result.broadcaster;ready=true;say('Twitch chat connected — listening for commands.');return
   }
   if(kind==='session_reconnect'&&ws===socket&&!pending){open(p.session.reconnect_url,true);return}
   if(kind==='revocation'){close();say('Twitch permission was revoked. Disconnect and reconnect Twitch.');return}
   if(kind!=='notification'||!ready||p.subscription?.type!=='channel.chat.message')return;
   const event=p.event,command=event.message?.text?.trim().toLowerCase();if(!commands.has(command)||event.broadcaster_user_id!==broadcaster||!event.message_id||seen.has(event.message_id))return;
   seen.add(event.message_id);if(seen.size>1000)seen.delete(seen.values().next().value);
   const test=document.getElementById('reaction-mode')?.value!=='real',currentGeneration=generation;
   const payload={command,test,broadcaster:event.broadcaster_user_id,id:event.message_id,user:event.chatter_user_id,login:event.chatter_user_login,timestamp:msg.metadata.message_timestamp};
   queue=queue.then(async()=>{if(!active||currentGeneration!==generation)return;const result=await api('command',payload);if(active&&currentGeneration===generation)say(result.saved?(test?'Test · ':'')+result.nickname+' '+result.command+' saved':result.duplicate?'Duplicate command ignored':result.ignored||'No open track — vote ignored');if(result.saved)document.getElementById('refresh')?.click()}).catch(error=>{say(error.message);if(error.message.includes('authorization expired')||error.message.includes('Connect Twitch again')){close();authenticated=false;controls()}});
  }catch(error){close();say(error.message||'Twitch connection failed. Start again.')}
 };
}
async function load(){try{const r=await fetch(base,{cache:'no-store'}),data=await r.json();if(!r.ok)throw Error(data.error||'Twitch status unavailable');authenticated=data.connected;viewers.textContent=data.stream?(data.stream.live?'🔴 Live · '+data.stream.viewers+' Twitch viewers':'Twitch offline'):'Twitch status unavailable';if(!authenticated&&active){close();say('Twitch authorization expired. Connect again.')}controls()}catch(e){viewers.textContent=e.message}}
start.addEventListener('click',()=>{if(active||!authenticated)return;active=true;ready=false;controls();say('Connecting to Twitch chat…');open(address,false)});
stop.addEventListener('click',()=>{close();say('Twitch command capture stopped.')});
disconnect.addEventListener('click',async()=>{close();try{await api('disconnect',{});authenticated=false;controls();say('Twitch disconnected.')}catch(e){say(e.message)}});
const outcome=new URLSearchParams(location.search).get('twitch');
if(outcome){say(({connected:'Twitch authorized. Click Start listening.',denied:'Twitch authorization cancelled or expired.',failed:'Twitch authorization failed. Try again.','wrong-account':'Please authorize the brysi84 Twitch account.'})[outcome]||'Twitch not connected.');const url=new URL(location.href);url.searchParams.delete('twitch');history.replaceState(null,'',url)}
controls();load();setInterval(load,30000);window.addEventListener('pagehide',close);
})();
