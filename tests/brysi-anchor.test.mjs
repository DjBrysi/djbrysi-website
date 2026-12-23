import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=read('brysi-anchor.js');
function setup(hash='#tracks'){
 const targets=Object.fromEntries(['tracks','mix-library','find-a-track','live'].map(id=>[id,{id,getClientRects:()=>[{}],scrollIntoView:arg=>calls.push([id,arg.behavior])}]));
 const calls=[],handlers={},frames=new Map(),timers=new Map();let seq=0,activeObserver;
 const main={children:Object.values(targets),contains:t=>Object.values(targets).includes(t)};
 const location={hash};
 const window={ResizeObserver:class{},addEventListener:(type,fn)=>{handlers[type]=fn}};
 class ResizeObserver{constructor(cb){this.cb=cb;activeObserver=this}observe(){}disconnect(){if(activeObserver===this)activeObserver=null}}
 const ctx={location,window,document:{querySelector:()=>main,getElementById:id=>targets[id],addEventListener:(type,fn)=>{handlers[type]=fn}},ResizeObserver,requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq},cancelAnimationFrame:id=>frames.delete(id),setTimeout:fn=>{timers.set(++seq,fn);return seq},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(source,ctx);
 return {calls,handlers,location,flush(){for(const [id,fn] of [...frames]){frames.delete(id);fn()}},resize(){activeObserver?.cb()},expire(){for(const fn of [...timers.values()])fn()}};
}
test('direct Club My Tracks link is present and homepage installs the guard',()=>{
 assert.match(read('members.html'),/href="\/#tracks"/);
 assert.match(read('index.html'),/id="tracks"/);
 assert.match(read('index.html'),/src="\/brysi-anchor\.js\?v=1"/);
});
test('initial track anchor realigns after mix library grows',()=>{
 const t=setup();t.flush();t.resize();t.flush();
 assert.deepEqual(t.calls,[['tracks','instant'],['tracks','instant']]);
});
test('manual scroll cancels layout corrections',()=>{
 const t=setup();t.flush();t.handlers.wheel({});t.resize();t.flush();assert.equal(t.calls.length,1);
});
test('new hash replaces original destination; unknown hash and timeout stop corrections',()=>{
 const t=setup();t.flush();t.location.hash='#find-a-track';t.handlers.hashchange();t.flush();t.resize();t.flush();
 assert.deepEqual(t.calls.map(x=>x[0]),['tracks','find-a-track','find-a-track']);
 t.expire();t.resize();t.flush();assert.equal(t.calls.length,3);
 t.location.hash='#unknown';t.handlers.hashchange();t.flush();assert.equal(t.calls.length,3);
});
test('programmatic hash replacement does not snap back',()=>{
 const t=setup();t.flush();t.location.hash='#brysi-player';t.resize();t.flush();assert.equal(t.calls.length,1);
});
