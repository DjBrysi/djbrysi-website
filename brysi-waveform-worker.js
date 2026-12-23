/* Streaming MP3 analysis: bounded memory, no music recognition or external upload. */
// Bass readings are only needed for .cue imports, so the waveform must still work without them.
try{importScripts('/brysi-cue.js?v=1');}catch{}
const BITRATE1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0],BITRATE2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0];
function mp3Header(a,i){
 if(i+4>a.length||a[i]!==255||(a[i+1]&224)!==224)return null;
 const v=(a[i+1]>>3)&3,layer=(a[i+1]>>1)&3,bi=a[i+2]>>4,si=(a[i+2]>>2)&3;
 if(v===1||layer!==1||bi===0||bi===15||si===3)return null;
 const rate=[44100,48000,32000][si]/(v===3?1:v===2?2:4),bitrate=(v===3?BITRATE1:BITRATE2)[bi],samples=v===3?1152:576;
 return {rate,samples,channels:(a[i+3]>>6)===3?1:2,size:Math.floor((v===3?144000:72000)*bitrate/rate)+((a[i+2]>>1)&1)};
}
const BIN=0.05;
function transitions(features){
 // Compare averaged spectral/level texture on opposite sides of each potential boundary.
 const n=features.length,win=8,gap=2,prefix=Array.from({length:4},()=>new Float64Array(n+1));
 for(let i=0;i<n;i++)for(let b=0;b<4;b++)prefix[b][i+1]=prefix[b][i]+features[i][b];
 const scores=[];
 for(let t=win+gap;t<n-win-gap;t++){
  if(t<20||t>n-20)continue;
  let score=0;for(let b=0;b<4;b++){const l=(prefix[b][t-gap]-prefix[b][t-gap-win])/win,r=(prefix[b][t+gap+win]-prefix[b][t+gap])/win;score+=Math.abs(l-r)*(b===3?0.55:1);}
  scores.push({time:t,score});
 }
 const average=scores.reduce((s,x)=>s+x.score,0)/Math.max(1,scores.length),sorted=scores.map(x=>x.score).sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)]||0;
 const threshold=Math.max(0.38,median*1.65,average*1.25),picks=[];
 for(const p of scores.sort((a,b)=>b.score-a.score)){if(p.score<threshold||picks.length>=Math.min(70,Math.ceil(n/90)))break;if(picks.every(q=>Math.abs(q.time-p.time)>=40))picks.push(p);}
 return picks.sort((a,b)=>a.time-b.time).map(p=>p.time);
}
async function analyse({url,file,bytes}){
 if(typeof AudioDecoder==='undefined'||typeof EncodedAudioChunk==='undefined')throw Error('MP3 waveform decoding is not supported by this browser. Try current desktop Chrome or Edge.');
 let response;if(!file){response=await fetch(url,{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw Error('Could not read recording ('+response.status+').');}
 const reader=(file?file.stream():response.body).getReader(),total=file?.size||Number(response.headers.get('Content-Length'))||bytes||0;
 let received=0,lastProgress=-1,tail=new Uint8Array(),skipTag=0,initial=true,locked=false,decoder=null,config=null,decodeError=null,micros=0,frameCount=0,ignored=0;
 let seconds=0,bin=-1,peaks=[],lows=[],highs=[],peak=0,lo=0,hi=0,sum=0,samples=0,featureIndex=-1,features=[],feature=[0,0,0,0],featureN=0,lowpass=0,midpass=0,bass=null,bassRate=0;
 function flushBin(){if(bin<0)return;peaks[bin]=Math.min(255,Math.round(255*peak));lows[bin]=Math.min(255,Math.round(255*Math.sqrt(lo/Math.max(1,samples))*2));highs[bin]=Math.min(255,Math.round(255*Math.sqrt(hi/Math.max(1,samples))*4));peak=lo=hi=sum=samples=0;}
 function flushFeature(){if(featureIndex<0)return;const n=Math.max(1,featureN);features[featureIndex]=feature.map(x=>Math.log(0.00001+x/n));feature=[0,0,0,0];featureN=0;}
 function output(audio){
  try{
   const rate=audio.sampleRate,n=audio.numberOfFrames,pcm=new Float32Array(n);audio.copyTo(pcm,{planeIndex:0,format:'f32-planar'});
   const al=1-Math.exp(-2*Math.PI*180/rate),am=1-Math.exp(-2*Math.PI*2200/rate);
   // Process every fourth sample with corrected filter coefficients, retaining a true peak for each group.
   const a=1-Math.pow(1-al,4),b=1-Math.pow(1-am,4);
   const start=audio.timestamp/1e6;
   if(!bassRate&&self.BrysiCue){bassRate=rate;bass=self.BrysiCue.createBassMeter(rate/4);}else if(bassRate&&rate!==bassRate)bass=null;
   for(let i=0;i<n;i+=4){const time=start+i/rate,nb=Math.floor(time/BIN),nf=Math.floor(time);if(nb!==bin){flushBin();bin=nb;}if(nf!==featureIndex){flushFeature();featureIndex=nf;}
    let max=0,mean=0;for(let j=i;j<Math.min(n,i+4);j++){max=Math.max(max,Math.abs(pcm[j]));mean+=pcm[j]/4;}bass?.push(mean);
    const x=pcm[i];lowpass+=a*(x-lowpass);midpass+=b*(x-midpass);const low=lowpass,mid=midpass-lowpass,high=x-midpass;
    peak=Math.max(peak,max);lo+=low*low;hi+=high*high;sum+=x*x;samples++;
    feature[0]+=low*low;feature[1]+=mid*mid;feature[2]+=high*high;feature[3]+=x*x;featureN++;
   }
   seconds=Math.max(seconds,start+n/rate);
  }finally{audio.close();}
 }
 async function configure(h){
  const key=h.rate+':'+h.channels;if(config===key)return;
  if(decoder){await decoder.flush();decoder.close();}
  const settings={codec:'mp3',sampleRate:h.rate,numberOfChannels:h.channels};const support=await AudioDecoder.isConfigSupported(settings);if(!support.supported)throw Error('MP3 decoder not supported. Try desktop Chrome or Edge.');
  decoder=new AudioDecoder({output,error:e=>{decodeError=e;}});decoder.configure(settings);config=key;
 }
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;received+=value.length;
   let chunk=new Uint8Array(tail.length+value.length);chunk.set(tail);chunk.set(value,tail.length);let i=0;
   if(initial&&chunk.length>=10){initial=false;if(chunk[0]===73&&chunk[1]===68&&chunk[2]===51){skipTag=10+((chunk[6]&127)<<21)+((chunk[7]&127)<<14)+((chunk[8]&127)<<7)+(chunk[9]&127)+((chunk[3]===4&&chunk[5]&16)?10:0);}}
   if(initial){tail=chunk;continue;}
   if(skipTag){const take=Math.min(skipTag,chunk.length);skipTag-=take;i=take;}
   while(i+4<=chunk.length){
    if(decodeError)throw decodeError;
    const h=mp3Header(chunk,i);if(!h){i++;ignored++;locked=false;continue;}
    if(i+h.size>chunk.length||(!locked&&i+h.size+4>chunk.length))break;
    if(!locked&&!mp3Header(chunk,i+h.size)){i++;ignored++;continue;}locked=true;
    if(config!==h.rate+':'+h.channels)await configure(h);const duration=Math.round(h.samples/h.rate*1e6),timestamp=Math.round(micros);
    decoder.decode(new EncodedAudioChunk({type:'key',timestamp,duration,data:chunk.subarray(i,i+h.size)}));micros+=h.samples/h.rate*1e6;i+=h.size;frameCount++;
    if(decoder.decodeQueueSize>96){await new Promise(resolve=>{const timer=setTimeout(resolve,50);decoder.addEventListener('dequeue',()=>{clearTimeout(timer);resolve();},{once:true});});if(decodeError)throw decodeError;}
   }
   tail=chunk.slice(i);
   const progress=total?Math.min(99,Math.round(received/total*100)):0;
   if(progress!==lastProgress){lastProgress=progress;postMessage({type:'progress',progress,seconds});}
  }
  if(decoder)await decoder.flush();if(decodeError)throw decodeError;
  flushBin();flushFeature();if(frameCount<1||!peaks.length)throw Error('No decodable MPEG Layer III audio was found.');
  // Missing sparse bins (rare timestamp rounding gaps) are treated as silence.
  const safeFeatures=Array.from({length:features.length},(_,i)=>features[i]||[-11.5,-11.5,-11.5,-11.5]);
  const p=Uint8Array.from(peaks),l=Uint8Array.from(lows),h=Uint8Array.from(highs);
  postMessage({type:'done',bin:BIN,duration:seconds,peaks:p,low:l,high:h,candidates:transitions(safeFeatures),bass:bass?bass.finish():null},[p.buffer,l.buffer,h.buffer]);
 }finally{if(decoder&&decoder.state!=='closed')decoder.close();reader.cancel().catch(()=>{});}
}
self.onmessage=e=>{analyse(e.data).catch(err=>postMessage({type:'error',message:err.message||'Audio analysis failed.'}));};
