import {test} from 'node:test';import assert from 'node:assert/strict';import '../brysi-mp3-cover.js';
const {read}=globalThis.BrysiMp3Cover,enc=s=>[...Buffer.from(s,'latin1')],be=(n,l)=>Array.from({length:l},(_,i)=>Math.floor(n/256**(l-1-i))&255),s7=n=>[n>>21&127,n>>14&127,n>>7&127,n&127];
const png=[137,80,78,71,13,10,26,10,1,2,3,255,0,9],jpg=[255,216,255,224,0,5,6,7];
const pic=(data,kind=3,mime='image/png',desc=[0],coding=0)=>[coding,...enc(mime),0,kind,...desc,...data];
const frame=(id,body,v=3,flag=0)=>[...enc(id),...(v===4?s7(body.length):be(body.length,4)),0,flag,...body];
const mp3=(frames,v=3,flags=0)=>new Blob([new Uint8Array([...enc('ID3'),v,0,flags,...s7(frames.length),...frames,255,251,224,0])]);
const got=async f=>{const r=await read(f);return r&&[r.type,[...r.data]];};
test('the cover is read exactly, after other tags',async()=>assert.deepEqual(await got(mp3([...frame('TIT2',[0,...enc('Mix')]),...frame('APIC',pic(png)),0,0,0])),['image/png',png]));
test('the front cover is preferred over other pictures',async()=>assert.deepEqual(await got(mp3([...frame('APIC',pic(png,4)),...frame('APIC',pic(jpg,3))])),['image/jpeg',jpg]));
test('the real picture type is used even when the tag has it wrong',async()=>assert.equal((await got(mp3(frame('APIC',pic(jpg,3,'image/png')))))[0],'image/jpeg'));
test('wide-character descriptions are skipped',async()=>assert.deepEqual((await got(mp3(frame('APIC',pic(png,3,'image/png',[255,254,65,0,0,0],1)))))[1],png));
test('older and newer tag versions work',async()=>{
 const old=[...enc('PIC'),...be(png.length+6,3),0,...enc('PNG'),3,0,...png];assert.deepEqual((await got(mp3(old,2)))[1],png);
 const big=[...jpg,...Array(300).fill(7)];assert.deepEqual((await got(mp3(frame('APIC',pic(big),4),4)))[1],big);
 assert.deepEqual((await got(mp3(frame('APIC',pic(png),3).flatMap(b=>b===255?[255,0]:[b]),3,128)))[1],png);
});
test('no tag, no picture, not a picture, or a damaged tag gives nothing',async()=>{
 for(const f of [new Blob([new Uint8Array([255,251,224,0,0,0,0,0,0,0,0,0])]),new Blob([]),mp3(frame('TIT2',[0,65])),mp3(frame('APIC',pic([1,2,3,4]))),mp3([...enc('APIC'),0,255,255,255,0,0,1]),mp3(frame('APIC',[0]))])assert.equal(await read(f),null);
});
