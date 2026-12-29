import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../build-your-mix.html',import.meta.url),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
const source=scripts.find(s=>s.includes('let memberAudioIds='));
class El {
 constructor(tag=''){this.tag=tag;this.children=[];this.value='';this.checked=false;this.scrollTop=0;this.disabled=false;this.style={};}
 append(...nodes){for(const n of nodes)this.children.push(...(n.tag==='fragment'?n.children:[n]));}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 toggleAttribute(){} play(){return Promise.resolve();}
}
function setup(){
 const nodes=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id)};
 const ctx=vm.createContext({document:{getElementById:get,createElement:tag=>new El(tag),createDocumentFragment:()=>new El('fragment')},window:{scrollX:0,scrollY:0,scrollTo(){}},location:{hostname:'example.test',search:''},URL,URLSearchParams,fetch:()=>new Promise(()=>{}),sessionStorage:{getItem:()=>null,setItem(){}},brysiTrackDisplay:t=>({artist:t.artist,title:t.title,label:t.artist+' – '+t.title,search:t.artist+' '+t.title})});
 vm.runInContext(source,ctx);
 const run=code=>vm.runInContext(code,ctx);
 run("tracks=Array.from({length:4976},(_,i)=>({id:String(i+1),artist:'Fixture',title:'Tune '+(i+1),categories:[i<1067?'Wigan Pier':'Bounce']}));render()");
 return {get,run};
}
test('every matching row is rendered, including final catalogue track',()=>{
 const {get,run}=setup();
 assert.equal(get('results').children.length,4976);
 assert.equal(get('status').textContent,'4976 tracks');
 assert.equal(run('visibleTracks.at(-1).id'),'4976');
 get('results').children.at(-1).children[2].onclick();
 assert.equal(run('chosen[0].id'),'4976');
 assert.equal(get('count').textContent,'1 / 30');
 assert.equal(get('results').children.at(-1).children[2].textContent,'Added');
});
test('collection and search include entries beyond 100',()=>{
 const {get}=setup();
 get('genre').value='Wigan Pier';get('results').scrollTop=900;get('genre').onchange();
 assert.equal(get('results').children.length,1067);
 assert.equal(get('results').scrollTop,0);
 get('search').value='Tune 1067';get('search').oninput();
 assert.equal(get('results').children.length,1);
 assert.equal(get('results').children[0].children[0].textContent,'Tune 1067');
});
test('alternative and playable filters still work with full catalogue',()=>{
 const {get,run}=setup();
 run("tracks.push({...tracks[0],id:'duplicate'});render()");
 assert.equal(get('results').children.length,4976);
 assert.match(get('status').textContent,/1 duplicate entries hidden/);
 get('alternatives').checked=true;get('alternatives').onchange();
 assert.equal(get('results').children.length,4977);
 run("memberAudioIds=new Set(['101','4976']);render()");
 get('playable-only').checked=true;get('playable-only').onchange();
 assert.equal(get('results').children.length,2);
 get('results').children[0].children[3].onclick();
 assert.equal(run('queue.length'),2);
 assert.equal(run('queue[1].id'),'4976');
 get('preview-next').onclick();
 assert.equal(run('current.id'),'4976');
});
test('all inline scripts parse',()=>{for(const s of scripts)new vm.Script(s);});
