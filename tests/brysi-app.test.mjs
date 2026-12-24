import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const file=f=>new URL('../'+f,import.meta.url),read=f=>readFileSync(file(f),'utf8'),flush=()=>new Promise(r=>setImmediate(r));

test('manifest is installable and its icons are the declared size',()=>{
 const m=JSON.parse(read('manifest.webmanifest'));assert.equal(m.display,'standalone');assert.equal(m.start_url,'/');assert.equal(m.scope,'/');
 assert.ok(m.icons.some(i=>i.purpose==='maskable'));
 for(const i of [...m.icons,{src:'/app-icon-180.png',sizes:'180x180'}]){const b=readFileSync(file(i.src.slice(1)));assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16)+'x'+b.readUInt32BE(20),i.sizes);}
 const home=read('index.html');assert.match(home,/href="\/manifest\.webmanifest" rel="manifest"/);assert.match(home,/href="\/app-icon-180\.png" rel="apple-touch-icon"/);
 for(const s of m.shortcuts)if(s.url.startsWith('/#'))assert.ok(home.includes('id="'+s.url.slice(2)+'"'),s.url);
});

function worker(fetch){
 const on={},stored=new Map(),deleted=[];
 const caches={open:async()=>({addAll:async list=>{for(const r of list)stored.set(r.url,'cached '+r.url);}}),match:async u=>stored.get(u),keys:async()=>['brysi-offline-v0','brysi-offline-v1','something-else'],delete:async k=>deleted.push(k)};
 const self={location:{origin:'https://www.djbrysi.co.uk'},skipWaiting(){},addEventListener:(n,f)=>on[n]=f};
 vm.runInNewContext(read('sw.js'),{self,caches,fetch,URL,Response:{error:()=>'error'},Request:class{constructor(url){this.url=url;}}});
 const life=async n=>{let p;on[n]({waitUntil:x=>p=x});await p;};
 return {stored,deleted,life,request(path,options={}){let answer;on.fetch({request:{method:'GET',mode:'no-cors',url:new URL(path,self.location.origin).href,...options},respondWith:p=>answer=p});return answer;}};
}
test('service worker stores only the offline page and logo, and clears only its own old copies',async()=>{
 const w=worker();await w.life('install');assert.deepEqual([...w.stored.keys()],['/offline','/brysi-logo.png?offline=1']);
 await w.life('activate');assert.deepEqual(w.deleted,['brysi-offline-v0']);
});
test('service worker never touches audio, API, admin, form or other-site requests',()=>{
 const w=worker(()=>assert.fail('must not fetch')),nav={mode:'navigate'};
 for(const [path,options] of [['/api/brysi-player?id=1'],['/api/members/audio?id=1'],['/brysi-player.js?v=14'],['/brysi-logo.png'],['/mix-admin/brysi-player',nav],['/soundcloud-analytics',nav],['/live-listeners',nav],['/api/members',nav],['/cdn-cgi/access/callback',nav],['/join',{mode:'navigate',method:'POST'}],['https://www.twitch.tv/brysi84',nav]])assert.equal(w.request(path,options),undefined,path);
});
test('page visits use the network and fall back to the offline page only when it fails',async()=>{
 let online=true;const w=worker(async r=>{if(!online)throw Error('offline');return 'live '+r.url;});await w.life('install');
 assert.equal(await w.request('/members',{mode:'navigate'}),'live https://www.djbrysi.co.uk/members');online=false;
 assert.equal(await w.request('/members',{mode:'navigate'}),'cached /offline');assert.equal(await w.request('/brysi-logo.png?offline=1'),'cached /brysi-logo.png?offline=1');
});

function card({ua='Mozilla/5.0 (Linux; Android 16) Chrome/140',standalone=false,touch=0}={}){
 const on={},el={'get-the-app':{},'app-steps':{},'app-install':{hidden:true},'app-top':{hidden:true,addEventListener(n,f){this[n]=f;}}},links=[{hidden:true},el['app-top']];
 vm.runInNewContext(read('brysi-app.js'),{navigator:{userAgent:ua,maxTouchPoints:touch},matchMedia:()=>({matches:standalone}),window:{addEventListener:(n,f)=>on[n]=f},document:{getElementById:i=>el[i],querySelectorAll:()=>links}});
 return {on,links,steps:el['app-steps'],button:el['app-install'],top:el['app-top']};
}
test('install card gives the right steps for each phone and hides inside the installed app',()=>{
 const text=o=>card(o).steps.textContent;
 assert.match(text({ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Safari'}),/tap Share/);assert.match(text({ua:'Mozilla/5.0 (Macintosh) Safari',touch:5}),/iPad: tap Share/);
 assert.match(text({ua:'Mozilla/5.0 (Linux; Android 16) SamsungBrowser/29 Chrome/140'}),/Samsung Internet/);assert.match(text(),/browser menu/);
 assert.match(text({ua:'Mozilla/5.0 (iPhone) [FBAN/FBIOS]'}),/in Safari first/);assert.match(text({ua:'Mozilla/5.0 (Windows NT 10.0) Chrome/140'}),/address bar/);
 assert.ok(card().links.every(l=>!l.hidden));assert.ok(card({standalone:true}).links.every(l=>l.hidden));
});
test('install button appears only when the browser offers it and copes with a refusal',async()=>{
 const c=card();assert.equal(c.button.hidden,true);let prompted=0,prevented=0;
 c.on.beforeinstallprompt({preventDefault:()=>prevented++,prompt:async()=>prompted++,userChoice:Promise.resolve({outcome:'dismissed'})});
 assert.equal(c.button.hidden,false);await c.button.onclick();assert.deepEqual([prompted,prevented,c.button.hidden,c.button.disabled],[1,1,true,false]);assert.match(c.steps.textContent,/browser menu/);
 c.on.appinstalled();assert.match(c.steps.textContent,/^Installed/);
});

test('header button installs in one tap when offered, otherwise leads to the steps',async()=>{
 const c=card();let stopped=0,prompted=0;const tap=()=>c.top.click({preventDefault:()=>stopped++});
 tap();assert.equal(stopped,0);
 c.on.beforeinstallprompt({preventDefault(){},prompt:async()=>prompted++,userChoice:Promise.resolve({outcome:'accepted'})});tap();await flush();assert.deepEqual([stopped,prompted],[1,1]);
 c.on.appinstalled();assert.equal(c.top.hidden,true);
 assert.match(read('index.html'),/id="b3bar">\s*<a class="b3get-app" id="app-top" data-get-app hidden href="#get-the-app"/);
});

async function player(mixes,support=true){
 class E{constructor(){this.events={};this.dataset={};this.classList={contains:()=>false,toggle(){},add(){},remove(){}};this.style={};this.paused=true;this.readyState=0;this.duration=NaN;this.currentTime=0;this.playbackRate=1;this.value='';}append(){}replaceChildren(){}addEventListener(n,f){(this.events[n]??=[]).push(f)}setAttribute(){}getAttribute(){return null}removeAttribute(){}querySelector(){return null}scrollIntoView(){}play(){this.paused=false;return Promise.resolve()}pause(){this.paused=true}set src(v){this._src=v;this.readyState=0;this.duration=NaN;this.currentTime=0}get src(){return this._src}}
 const el=new Map(),get=id=>{if(!el.has(id))el.set(id,new E());return el.get(id);},audio=get('bp-audio'),actions={},media={setActionHandler:(n,f)=>{if(n==='seekto')throw Error('unsupported');actions[n]=f;},setPositionState(p){this.position=p;}};
 const window={addEventListener(){},dispatchEvent(){},history:{replaceState(){}}};
 vm.runInNewContext(read('brysi-player.js'),{document:{getElementById:get,createElement:()=>new E(),querySelectorAll:()=>[],body:{classList:{toggle(){}}},addEventListener(){}},window,location:{href:'https://www.djbrysi.co.uk/'},matchMedia:()=>({matches:true}),fetch:async()=>({ok:true,json:async()=>({rows:mixes})}),MutationObserver:class{observe(){}},CustomEvent:class{},cancelAnimationFrame(){},setTimeout:()=>0,clearTimeout(){},URL,encodeURIComponent,...(support?{navigator:{mediaSession:media},MediaMetadata:class{constructor(d){Object.assign(this,d)}}}:{})});await flush();
 const fire=n=>{for(const f of audio.events[n]||[])f();};
 return {audio,actions,media,fire,at(t){audio.currentTime=t;fire('timeupdate');},load(d){audio.readyState=1;audio.duration=d;fire('loadedmetadata');}};
}
const mixes=[{id:'one',title:'Vol 1',genre:'Trance',artwork:'custom',tracks:[{artist:'A',title:'First',start:0},{artist:'B',title:'Second',start:300}]},{id:'two',title:'Vol 2',genre:'Trance',artwork:'logo',tracks:[]}];
test('lock screen shows the current track and cover, and follows the mix',async()=>{
 const p=await player(mixes);assert.equal(p.media.metadata.title,'Vol 1');assert.equal(p.media.metadata.artist,'DJ Brysi');
 p.load(600);assert.equal(p.media.metadata.title,'First');assert.match(p.media.metadata.artwork[0].src,/^https:\/\/www\.djbrysi\.co\.uk\/api\/brysi-player\?id=one&artwork=1&size=small$/);
 p.at(301);assert.deepEqual([p.media.metadata.title,p.media.metadata.artist,p.media.metadata.album],['Second','B','Vol 1 — DJ Brysi']);
 p.fire('play');assert.equal(p.media.playbackState,'playing');assert.equal(p.media.position.duration,600);assert.equal(p.media.position.position,301);p.fire('pause');assert.equal(p.media.playbackState,'paused');
});
test('lock screen skip moves between tracks, then on to the next recording',async()=>{
 const p=await player(mixes);p.load(600);p.at(10);p.actions.nexttrack();assert.equal(p.audio.currentTime,300);
 p.at(350);p.actions.previoustrack();assert.equal(p.audio.currentTime,300);p.actions.previoustrack();assert.equal(p.audio.currentTime,0);
 p.actions.seekforward();assert.equal(p.audio.currentTime,15);p.actions.seekbackward({seekOffset:10});assert.equal(p.audio.currentTime,5);
 p.at(301);p.actions.nexttrack();assert.match(p.audio.src,/two$/);assert.equal(p.media.metadata.title,'Vol 2');assert.equal(p.audio.paused,false);
 p.actions.previoustrack();assert.match(p.audio.src,/one$/);
});
test('player still works in browsers without lock-screen support',async()=>{const p=await player(mixes,false);p.load(600);p.at(301);assert.match(p.audio.src,/one$/);});
