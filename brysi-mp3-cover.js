/* Reads the cover picture stored inside an MP3 (its ID3v2 tag). Runs only in the browser and reads only the
   tag at the start of the file. Shared by the upload page and the tests. */
(root=>{
'use strict';
const TAG_MAX=30000000,FRONT=3;
const bits7=(b,o)=>(b[o]&127)<<21|(b[o+1]&127)<<14|(b[o+2]&127)<<7|b[o+3]&127;
const bits8=(b,o,n)=>{let v=0;for(let i=0;i<n;i++)v=v*256+b[o+i];return v;};
const text=(b,o,n)=>String.fromCharCode(...b.subarray(o,o+n));
// Some taggers add a zero after every 255 byte; take those out again.
function resync(b){const out=new Uint8Array(b.length);let n=0;for(let i=0;i<b.length;i++){out[n++]=b[i];if(b[i]===255&&b[i+1]===0)i++;}return out.subarray(0,n);}
// Go by the picture itself, not the type the tag claims.
function imageType(b){
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b[0]===137&&text(b,1,3)==='PNG')return 'image/png';
 if(b.length>12&&text(b,0,4)==='RIFF'&&text(b,8,4)==='WEBP')return 'image/webp';
 return null;
}
function picture(b,old){
 const wide=b[0]===1||b[0]===2;let o=1;
 if(old)o+=3;else{while(o<b.length&&b[o])o++;o++;}
 const kind=b[o++];
 if(wide){while(o+1<b.length&&(b[o]||b[o+1]))o+=2;o+=2;}else{while(o<b.length&&b[o])o++;o++;}
 const data=b.subarray(o),type=imageType(data);return type?{kind,type,data}:null;
}
function find(tag,version,flags){
 if(version<4&&flags&128)tag=resync(tag);
 const old=version===2,head=old?6:10,found=[];let o=0;
 if(!old&&flags&64)o=version===4?bits7(tag,0):bits8(tag,0,4)+4;
 while(o+head<=tag.length&&tag[o]){
  const id=text(tag,o,old?3:4),size=old?bits8(tag,o+3,3):version===4?bits7(tag,o+4):bits8(tag,o+4,4),mark=old?0:tag[o+9];o+=head;
  if(size<1||o+size>tag.length)break;
  if(id===(old?'PIC':'APIC')&&!(version===4?mark&12:mark&192)){
   let body=tag.subarray(o,o+size),skip=0;
   if(version===4){if(mark&64)skip++;if(mark&1)skip+=4;body=body.subarray(skip);if(mark&2)body=resync(body);}else if(mark&32)body=body.subarray(1);
   const p=picture(body,old);if(p)found.push(p);
  }
  o+=size;
 }
 return found.find(p=>p.kind===FRONT)||found[0]||null;
}
// Gives {type,data}, or null when the MP3 has no usable picture.
async function read(file){
 const head=new Uint8Array(await file.slice(0,10).arrayBuffer());
 if(head.length<10||text(head,0,3)!=='ID3'||head[3]<2||head[3]>4)return null;
 const size=bits7(head,6);if(size<1||size>TAG_MAX)return null;
 return find(new Uint8Array(await file.slice(10,10+size).arrayBuffer()),head[3],head[5]);
}
root.BrysiMp3Cover={read};
})(globalThis);
