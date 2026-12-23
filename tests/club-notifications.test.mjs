import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const script=readFileSync(new URL('../club-notifications.js',import.meta.url),'utf8');
const tick=()=>new Promise(setImmediate);
function harness(){
 const requests=[],nodes=new Map(),events=new Map();
 const node=()=>({children:[],hidden:false,textContent:'',append(...children){this.children.push(...children)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(name,fn){this[name]=fn}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)};
 const document={getElementById:get,createElement:node,addEventListener:(name,fn)=>events.set(name,fn)};
 const window={};
 vm.runInNewContext(script,{document,window,setInterval(){},fetch:(_url,opts)=>new Promise(resolve=>requests.push({body:opts.body?JSON.parse(opts.body):null,resolve:payload=>resolve({ok:true,json:async()=>payload}),fail:()=>resolve({ok:false,json:async()=>({error:'Try again'})})}))});
 const state=(read=[])=>({unread:2-read.length,notifications:['a','b'].map(key=>({key,read:read.includes(key),kind:'mix',title:key,date:'2026-12-23 12:00:00',target:'#myrequests'}))});
 const actions=i=>get('cn-list').children[i].children[2].children;
 return {requests,get,events,window,state,actions};
}
test('read clicks and View links during a refresh are saved in order',async()=>{
 const h=harness();const {requests,state,actions,get}=h;
 h.window.loadClubNotifications();requests[0].resolve(state());await tick();
 get('cn-refresh').onclick();
 assert.equal(requests.length,2);
 actions(0).find(x=>x.textContent==='Mark read').onclick();
 actions(1).find(x=>x.textContent==='View ↗').click();
 h.events.get('brysi-notifications-update')();
 h.events.get('brysi-notifications-update')();
 requests[1].resolve(state());await tick();
 assert.deepEqual(requests[2].body,{action:'read',key:'a'});
 requests[2].resolve(state(['a']));await tick();
 assert.deepEqual(requests[3].body,{action:'read',key:'b'});
 requests[3].resolve(state(['a','b']));await tick();
 assert.equal(requests[4].body,null);
 requests[4].resolve(state(['a','b']));await tick();
 assert.equal(requests.length,5);
 assert.equal(get('cn-count').hidden,true);
 assert.equal(get('cn-readall').disabled,true);
 assert.equal(get('cn-refresh').disabled,false);
});
test('a failed background refresh still drains queued reads',async()=>{
 const h=harness();const {requests,state,actions,get}=h;
 h.window.loadClubNotifications();requests[0].resolve(state());await tick();
 get('cn-refresh').onclick();
 actions(0).find(x=>x.textContent==='Mark read').onclick();
 requests[1].fail();await tick();
 assert.deepEqual(requests[2].body,{action:'read',key:'a'});
 requests[2].resolve(state(['a']));await tick();
 assert.equal(get('cn-count').textContent,'1');
});
test('queued actions are discarded if Club is no longer active',async()=>{
 const h=harness();const {requests,state,actions,get}=h;
 h.window.loadClubNotifications();requests[0].resolve(state());await tick();
 get('cn-refresh').onclick();
 actions(0).find(x=>x.textContent==='Mark read').onclick();
 get('private').hidden=true;
 requests[1].resolve(state());await tick();
 assert.equal(requests.length,2);
});
