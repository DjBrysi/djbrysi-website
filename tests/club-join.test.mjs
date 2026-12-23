import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../join.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function harness({pending=false,valid=true,fail=false}={}){
 const nodes=new Map(),requests=[],token='a'.repeat(64),session=new Map([['brysiInvite',token]]);
 const el=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:['details','verify','members'].includes(id),focus(){},select(){},addEventListener(){},reportValidity(){return valid}});return nodes.get(id)};
 const context={document:{getElementById:el,querySelectorAll:()=>[]},location:{hash:''},history:{replaceState(){}},sessionStorage:{setItem:(k,v)=>session.set(k,v),getItem:k=>session.get(k),removeItem:k=>session.delete(k)},fetch:async(_path,options)=>{const b=JSON.parse(options.body);requests.push(b);return {ok:!fail,json:async()=>fail?{error:'Incorrect or expired code'}:b.action==='send'?{sent:true}:{pending}}}};
 vm.runInNewContext(script,context);
 el('name').value='Test Member';el('email').value='invitee@example.test';
 return {el,requests,session,token};
}
const event={preventDefault(){}};
const tick=()=>new Promise(setImmediate);
test('existing code after reload skips a new email and verifies original details',async()=>{
 const {el,requests,session,token}=harness();
 assert.equal(el('details').hidden,false);
 assert.equal(typeof el('existing-code').onclick,'function');
 el('existing-code').onclick();
 assert.equal(el('verify').hidden,false);
 assert.equal(el('details').hidden,true);
 assert.equal(requests.length,0);
 el('code').value='123456';el('verify').onsubmit(event);await tick();
 assert.deepEqual(requests,[{name:'Test Member',email:'invitee@example.test',action:'verify',token,code:'123456'}]);
 assert.equal(el('members').hidden,false);
 assert.equal(session.has('brysiInvite'),false);
});
test('existing-code action respects native form validation',()=>{
 const {el,requests}=harness({valid:false});el('existing-code').onclick();
 assert.equal(el('details').hidden,false);assert.equal(el('verify').hidden,true);assert.equal(requests.length,0);
});
test('normal send remains intact; pending approval offers a return link without claiming access',async()=>{
 const {el,requests}=harness({pending:true});
 el('details').onsubmit(event);await tick();assert.equal(requests[0].action,'send');assert.equal(el('verify').hidden,false);
 el('code').value='123456';el('verify').onsubmit(event);await tick();
 assert.equal(el('title').textContent,'Membership awaiting approval');
 assert.equal(el('members').hidden,false);assert.equal(el('members').textContent,'Return to Club Brysi after approval');
 assert.match(html,/id="members" href="\/members"/);
});
test('invalid code leaves verification available for another attempt',async()=>{
 const {el,session}=harness({fail:true});
 el('existing-code').onclick();el('code').value='123456';el('verify').onsubmit(event);await tick();
 assert.equal(el('verify').hidden,false);assert.equal(el('members').hidden,true);assert.equal(session.has('brysiInvite'),true);assert.match(el('info').textContent,/expired code/);
});
