import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../brysi-player-admin.js',import.meta.url),'utf8');
const pick=re=>{const found=source.match(re);assert.ok(found,'Not found: '+re);return found[0];};
// Runs the real row, move and typing code against a small stand-in for the page.
function editor(tracks){
 const element=()=>({value:'',textContent:'',hidden:false,classList:{toggle(){}},children:[],append(...c){this.children.push(...c);},after(){},contains(e){return this.children.includes(e);},matches:()=>true,setAttribute(){},focus(){},getBoundingClientRect:()=>({top:0})});
 const parts=[/^const fmt=.*$/m,/^function parseStart.*$/m,/^ function addRow[\s\S]*?^ \}/m,/^ function renumber.*$/m,/^ function move[\s\S]*?^ \}/m,/^ form\.addEventListener\('input'.*$/m].map(pick).join('\n');
 const page={document:{createElement:element},node:(tag,v)=>Object.assign(element(),{textContent:v}),window:{scrollBy(){}},preview:{duration:3600,currentTime:0},hint:element(),list:element(),drafts:{count:0}};
 let typed;const form={addEventListener:(name,fn)=>{typed=fn;}};
 const {editors,addRow}=new Function(...Object.keys(page),'form','let clip=null;const saving=false,editors=[];function remember(){drafts.count++;}function endCount(){}function playAround(){}'+parts+';return {editors,addRow};')(...Object.values(page),form);
 tracks.forEach(t=>addRow({artist:'A',title:'B',...t}));
 const button=(i,label)=>editors[i].line.children.flatMap(c=>c.children).find(b=>b.textContent===label);
 return {editors,hint:page.hint,drafts:page.drafts,undo:i=>button(i,'Undo time'),press:(i,label)=>button(i,label).onclick(),mark(i,at){page.preview.currentTime=at;button(i,'Mark time').onclick();},type(i,value){editors[i].start.value=value;typed({target:editors[i].start});}};
}
test('undo is offered only after Mark time and restores the time and check marker',()=>{
 const e=editor([{start:60,check:true},{start:300}]);assert.equal(e.undo(0).hidden,true);
 e.mark(0,125);assert.equal(e.editors[0].start.value,'2:05');assert.equal(e.editors[0].check,false);assert.equal(e.undo(0).hidden,false);assert.equal(e.undo(1).hidden,true);
 const before=e.drafts.count;e.press(0,'Undo time');assert.equal(e.editors[0].start.value,'1:00');assert.equal(e.editors[0].check,true);assert.equal(e.undo(0).hidden,true);assert.equal(e.drafts.count,before+1);assert.equal(e.editors[1].start.value,'5:00');
});
test('undo returns a blank time to blank',()=>{const e=editor([{start:null}]);e.mark(0,10);e.press(0,'Undo time');assert.equal(e.editors[0].start.value,'');assert.match(e.hint.textContent,/no start time again/);});
test('several presses are undone one at a time',()=>{const e=editor([{start:60}]);e.mark(0,70);e.mark(0,80);e.press(0,'Undo time');assert.equal(e.editors[0].start.value,'1:10');assert.equal(e.undo(0).hidden,false);e.press(0,'Undo time');assert.equal(e.editors[0].start.value,'1:00');assert.equal(e.undo(0).hidden,true);});
test('typing a time clears its undo',()=>{const e=editor([{start:60}]);e.mark(0,70);e.type(0,'1:30');assert.equal(e.undo(0).hidden,true);assert.equal(e.editors[0].start.value,'1:30');});
test('a move that swaps times clears both undos',()=>{const e=editor([{start:60},{start:300}]);e.mark(0,70);e.mark(1,310);e.press(0,'▼');assert.deepEqual(e.editors.map(x=>x.start.value),['1:10','5:10']);assert.equal(e.undo(0).hidden,true);assert.equal(e.undo(1).hidden,true);});
