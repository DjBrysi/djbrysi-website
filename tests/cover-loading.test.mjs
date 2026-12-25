import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../brysi-player.js',import.meta.url),'utf8');
const part=source.slice(source.indexOf('const coverRequests='),source.indexOf('let backShowing='));
function page({observe=true}={}){
 let now=0,seq=0;const timers=new Map(),copies=[],on={},audio={preload:'none'};let seen;
 class Img{constructor(){this.dataset={};this.isConnected=true;}}
 const env={window:{addEventListener:(n,f)=>on[n]=f},document:{visibilityState:'visible',addEventListener:(n,f)=>on[n]=f},art:{logo:'/logo'},$:()=>audio,
 setTimeout:(f,ms)=>{timers.set(++seq,{f,at:now+ms});return seq;},clearTimeout:id=>timers.delete(id),
 Image:class extends Img{constructor(){super();copies.push(this);}},IntersectionObserver:observe?class{constructor(f){seen=f;}observe(){}unobserve(){}}:undefined};
 const api=new Function(...Object.keys(env),part+';return {loadCover,loadLargeCover,loadCoverWhenNear}')(...Object.values(env));
 const tick=ms=>{const end=now+ms;for(;;){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=next[1].at;next[1].f();}now=end;};
 return {...api,tick,copies,on,audio,Img,see:imgs=>seen(imgs.map(target=>({target,isIntersecting:true})))};
}
test('a slow cover is left to finish and a second copy is asked for alongside it',()=>{
 const p=page(),img=new p.Img();p.loadCover(img,'/a?x=1');p.tick(9000);assert.equal(img.src,'/a?x=1');assert.equal(p.copies[0].src,'/a?x=1&retry=1');
 img.onload();assert.equal(img.dataset.cover,undefined);p.copies[0].onload();assert.equal(img.src,'/a?x=1');p.tick(600000);assert.equal(p.copies.length,1);
});
test('a cover that hangs again and again is still shown when a later copy arrives',()=>{
 const p=page(),img=new p.Img();p.loadCover(img,'/a',{fallback:'/logo'});p.tick(100000);assert.ok(p.copies.length>3);assert.equal(img.dataset.cover,'loading');
 p.copies.at(-1).onload();assert.equal(img.src,p.copies.at(-1).src);assert.equal(img.dataset.cover,undefined);
});
test('requests stop eventually, then start again when the visitor returns or the connection is back',()=>{
 const p=page(),img=new p.Img();p.loadCover(img,'/a');p.tick(3600000);const n=p.copies.length;assert.ok(n<=10);p.on.online();assert.equal(p.copies.length,n+1);
 const q=page(),b=new q.Img();q.loadCover(b,'/b');q.on.online();assert.equal(q.copies.length,1);q.on.visibilitychange();assert.equal(q.copies.length,2);
});
test('failures show the logo for now and the real cover once it loads',()=>{
 const p=page(),img=new p.Img();p.loadCover(img,'/a',{fallback:'/logo'});img.onerror();p.tick(1200);p.copies[0].onerror();p.tick(2400);p.copies[1].onerror();assert.equal(img.src,'/logo');
 p.tick(4800);p.copies[2].onload();assert.equal(img.src,'/a?retry=3');
});
test('a newer cover for the same image wins',()=>{
 const p=page(),img=new p.Img();p.loadCover(img,'/old');p.tick(9000);p.loadCover(img,'/new');p.copies[0].onload();assert.equal(img.src,'/new');
});
test('the large cover replaces the small one, even after a failed first try',()=>{
 const p=page(),img=new p.Img();p.loadLargeCover(img,'/s','/full');img.onload();const loader=p.copies[0];loader.onerror();p.tick(1200);p.copies[1].onload();assert.equal(img.src,'/full?retry=1');
});
test('library covers load six at a time, a hung one gives up its place, and audio waits for them',()=>{
 const p=page(),imgs=Array.from({length:9},()=>new p.Img());imgs.forEach((i,n)=>p.loadCoverWhenNear(i,'/'+n));p.see(imgs);const started=()=>imgs.filter(i=>i.src).length;
 assert.equal(started(),6);assert.equal(p.audio.preload,'none');imgs[0].onload();assert.equal(started(),7);p.tick(8000);assert.equal(started(),9);
 for(const i of imgs)i.onload?.();assert.equal(p.audio.preload,'metadata');
});
test('covers still load where the browser cannot watch scrolling',()=>{const p=page({observe:false}),img=new p.Img();p.loadCoverWhenNear(img,'/a');assert.equal(img.src,'/a');});
