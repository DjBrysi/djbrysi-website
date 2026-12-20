import {authorized} from './live-checkin.js';
import {onRequestGet as twitch} from './twitch-status.js';
import {setup,sessionFor} from './live-reactions.js';
const origin='https://v2-2-live-experience.djbrysi-website.pages.dev', route='/api/twitch-chat', callback=origin+route+'?action=callback';
const dashboard='/live-listeners', scope='user:read:chat', encoder=new TextEncoder(), decoder=new TextDecoder();
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
const bytes=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const cookie=(name,value,age)=>name+'='+value+'; Path='+route+'; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';
const read=(request,name)=>request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const redirect=(location,cookies=[])=>{const headers=new Headers({Location:location,'Cache-Control':'no-store'});for(const c of cookies)headers.append('Set-Cookie',c);return new Response(null,{status:303,headers})};
async function key(env){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',encoder.encode('brysi-twitch-chat-v1:'+env.TWITCH_CLIENT_SECRET)),{name:'AES-GCM'},false,['encrypt','decrypt'])}
async function seal(env,data){const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(env),encoder.encode(JSON.stringify(data)))))}
async function unseal(env,value){try{const [iv,cipher]=value.split('.');const data=JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv)},await key(env),bytes(cipher))));return data.exp>Date.now()?data:null}catch{return null}}
async function validate(env,token){
 const response=await fetch('https://id.twitch.tv/oauth2/validate',{headers:{Authorization:'OAuth '+token}});
 if(!response.ok)return null;const data=await response.json();
 return data.client_id===env.TWITCH_CLIENT_ID&&data.login==='brysi84'&&data.scopes?.includes(scope)&&/^\d+$/.test(data.user_id)?data:null;
}
const commands={'!here':null,'!love':'love','!like':'like','!poo':'not_for_me'};
const insertEvent="INSERT OR IGNORE INTO twitch_chat_commands(id,nonce,received_at) VALUES(?,?,CURRENT_TIMESTAMP)";
const insertCheckin="INSERT OR IGNORE INTO live_checkins(session,nickname,nickname_key) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM twitch_chat_commands WHERE id=? AND nonce=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM live_tracks WHERE session=? AND closed=0 AND started_at<=? AND id=(SELECT id FROM live_tracks WHERE session=? ORDER BY started_at DESC,rowid DESC LIMIT 1)))";
const insertVote="INSERT INTO live_track_votes(track_id,nickname_key,reaction,updated_at) SELECT id,?,?,? FROM live_tracks WHERE session=? AND closed=0 AND started_at<=? AND id=(SELECT id FROM live_tracks WHERE session=? ORDER BY started_at DESC,rowid DESC LIMIT 1) AND EXISTS(SELECT 1 FROM twitch_chat_commands WHERE id=? AND nonce=?) ON CONFLICT(track_id,nickname_key) DO UPDATE SET reaction=excluded.reaction,updated_at=excluded.updated_at WHERE excluded.updated_at>=live_track_votes.updated_at";
export async function onRequest({request,env}){
 const url=new URL(request.url);if(url.origin!==origin)return reply(404,{error:'Not found'});
 if(!await authorized(request,env).catch(()=>false))return reply(403,{error:'Preview authentication required'});
 if(!env.TWITCH_CLIENT_ID||!env.TWITCH_CLIENT_SECRET)return reply(503,{error:'Twitch credentials are not configured'});
 try{
 const action=url.searchParams.get('action');
 if(request.method==='GET'&&action==='connect'){
  const state=b64(crypto.getRandomValues(new Uint8Array(32)));
  const params=new URLSearchParams({client_id:env.TWITCH_CLIENT_ID,redirect_uri:callback,response_type:'code',scope,state});
  return redirect('https://id.twitch.tv/oauth2/authorize?'+params,[cookie('brysi_chat_state',state,600)]);
 }
 if(request.method==='GET'&&action==='callback'){
  const clear=cookie('brysi_chat_state','',0);
  if(!read(request,'brysi_chat_state')||url.searchParams.get('state')!==read(request,'brysi_chat_state')||!url.searchParams.get('code'))return redirect(dashboard+'?twitch=denied',[clear]);
  const response=await fetch('https://id.twitch.tv/oauth2/token',{method:'POST',body:new URLSearchParams({client_id:env.TWITCH_CLIENT_ID,client_secret:env.TWITCH_CLIENT_SECRET,code:url.searchParams.get('code'),grant_type:'authorization_code',redirect_uri:callback})});
  if(!response.ok)return redirect(dashboard+'?twitch=failed',[clear]);
  const tokens=await response.json(),user=await validate(env,tokens.access_token);
  if(!user)return redirect(dashboard+'?twitch=wrong-account',[clear]);
  const age=Math.min(12*3600,Number(tokens.expires_in),Number(user.expires_in));
  if(!Number.isFinite(age)||age<=0)return redirect(dashboard+'?twitch=failed',[clear]);
  const session=await seal(env,{token:tokens.access_token,user:user.user_id,exp:Date.now()+age*1000});
  return redirect(dashboard+'?twitch=connected',[clear,cookie('brysi_chat_token',session,Math.floor(age))]);
 }
 const auth=await unseal(env,read(request,'brysi_chat_token'));
 if(request.method==='GET'&&!action){const stream=await twitch({env});const data=await stream.json();return reply(200,{connected:!!auth,stream:stream.ok?data:null})}
 if(request.method!=='POST'||request.headers.get('Origin')!==origin||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')return reply(403,{error:'Not allowed'});
 if(action==='disconnect'){const headers=new Headers({'Cache-Control':'no-store','Set-Cookie':cookie('brysi_chat_token','',0)});return new Response(null,{status:204,headers})}
 if(!auth)return reply(401,{error:'Connect Twitch again'});
 const raw=await request.text();if(raw.length>4096)return reply(413,{error:'Too large'});const data=JSON.parse(raw);
 if(action==='subscribe'){
  if(typeof data.session_id!=='string'||!data.session_id||data.session_id.length>200)return reply(400,{error:'Invalid WebSocket session'});
  if(!await validate(env,auth.token))return reply(401,{error:'Twitch authorization expired. Reconnect.'});
  const response=await fetch('https://api.twitch.tv/helix/eventsub/subscriptions',{method:'POST',headers:{'Client-ID':env.TWITCH_CLIENT_ID,Authorization:'Bearer '+auth.token,'Content-Type':'application/json'},body:JSON.stringify({type:'channel.chat.message',version:'1',condition:{broadcaster_user_id:auth.user,user_id:auth.user},transport:{method:'websocket',session_id:data.session_id}})});
  if(!response.ok)return reply(502,{error:'Twitch subscription failed ('+response.status+'). Close other dashboard tabs and reconnect.'});
  return reply(200,{subscribed:true,broadcaster:auth.user});
 }
 if(action!=='command')return reply(400,{error:'Unknown action'});
 if(!await validate(env,auth.token))return reply(401,{error:'Twitch authorization expired. Reconnect.'});
 const command=typeof data.command==='string'?data.command.trim().toLowerCase():'';
 if(!Object.hasOwn(commands,command)||typeof data.test!=='boolean'||data.broadcaster!==auth.user||typeof data.id!=='string'||!/^[-\w]{1,100}$/.test(data.id)||typeof data.user!=='string'||!/^\d{1,30}$/.test(data.user)||typeof data.login!=='string'||!/^\w{1,25}$/.test(data.login))return reply(400,{error:'Invalid Twitch command'});
 const sent=Date.parse(data.timestamp),now=Date.now();if(!Number.isFinite(sent)||sent<now-120000||sent>now+10000)return reply(409,{error:'Stale chat command ignored'});
 const session=await sessionFor(env,data.test);if(!session)return reply(200,{ignored:'Not live'});
 if(data.test&&session!=='TEST-'+new Date(sent).toISOString().slice(0,10)||!data.test&&sent<Date.parse(session))return reply(200,{ignored:'Different session'});
 const time=new Date(sent).toISOString().slice(0,19).replace('T',' '), reaction=commands[command], nickname='@'+data.login.toLowerCase()+' (Twitch)', nicknameKey='\u001ftwitch:'+data.user, nonce=crypto.randomUUID(), db=env.DB;
 await setup(db);await db.prepare('CREATE TABLE IF NOT EXISTS twitch_chat_commands(id TEXT PRIMARY KEY,nonce TEXT NOT NULL,received_at TEXT NOT NULL)').run();
 const statements=[db.prepare(insertEvent).bind(data.id,nonce),db.prepare(insertCheckin).bind(session,nickname,nicknameKey,data.id,nonce,reaction,session,time,session)];
 if(reaction)statements.push(db.prepare(insertVote).bind(nicknameKey,reaction,time,session,time,session,data.id,nonce));
 const results=await db.batch(statements);
 return reply(200,{saved:reaction?!!results[2].meta.changes:!!results[0].meta.changes,duplicate:!results[0].meta.changes,command,nickname});
 }catch{return reply(503,{error:'Twitch chat service unavailable'})}
}
