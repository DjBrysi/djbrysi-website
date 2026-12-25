/* rekordbox .cue import. Runs only in the browser: the file, and the PC folder names inside it, are never uploaded.
   rekordbox logs when a track starts playing, which is earlier than where it takes over, so refine() listens for
   the change of bass shortly after each logged time. Shared by the upload page, its worker and the tests. */
(root=>{
'use strict';
const squash=s=>s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function tidy(s){
 s=s.replace(/_/g,' ').replace(/\.(?:mp3|wav|aiff?|flac|m4a)$/i,'').replace(/[\s-]*[([]?\b\d{3}\s*kb(?:\s?ps|\s?s)?\b[)\]]?(?:\s*mp3)?\s*$/i,'');
 return s.replace(/\s+/g,' ').replace(/^[-\s]+|\s+-\s*$/g,'').trim();
}
// Capitals: SHOUTED and all-lower-case words become Title Case. Initials such as DJ, BCD and NPG, and words already
// in mixed case, are left alone. "feat" and "vs" are joining words, so they stay small.
const INITIALS=new Set('DJ DJS MC MCS UK US USA EU EP LP CD TV FM AM VIP BPM ID OK II III IV VI VII VIII IX ATB ABBA INXS OMD ELO EMF KLF LMC BBE PPK FPI NRG YMCA UFO AC DC UB40'.split(' ')),SMALL=/^(?:feat|ft|featuring|vs)$/i,SPOKEN=/^(?:MR|MRS|DR|ST|JR|SR|TH|ND|RD)$/;
const WORD=/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu,upper=w=>/\p{Lu}/u.test(w)&&!/\p{Ll}/u.test(w);
const capital=w=>w.toLowerCase().replace(/^\p{L}/u,c=>c.toUpperCase());
// Without a vowel a word cannot be said aloud, so it is initials.
const initials=w=>INITIALS.has(w)||w.length===1||!/[AEIOUYÀ-ÖØ-Þ]/u.test(w)&&!SPOKEN.test(w);
function tidyCase(s){
 const words=[...s.matchAll(WORD)].map(m=>{const w=m[0],end=m.index+w.length;return {w,at:m.index,dotted:s[m.index-1]==='.'&&/[\p{L}\p{N}]/u.test(s[m.index-2]||'')||s[end]==='.'&&/[\p{L}\p{N}]/u.test(s[end+1]||'')};});
 const shout=words.map(x=>!x.dotted&&!SMALL.test(x.w)&&upper(x.w)),quiet=!/\p{Ll}/u.test(s),loud=words.map(()=>false);
 // Short capitals are only shouting when their neighbours are, as in VAN DAHL.
 for(let i=0;i<words.length;){if(!shout[i]){i++;continue;}let j=i;while(j<words.length&&shout[j])j++;const run=words.slice(i,j),yes=run.some(x=>x.w.length>3&&!initials(x.w))||quiet&&run.filter(x=>!initials(x.w)).length>1;for(let k=i;k<j;k++)loud[k]=yes;i=j;}
 // Armin van Buuren, or Artist x Artist: small as typed between two capitalised names.
 const big=x=>!!x&&/^[\p{Lu}\p{N}]/u.test(x.w),nameJoin=i=>/^(?:van|von|de|der|den|del|x)$/.test(words[i].w)&&big(words[i-1])&&(big(words[i+1])||/^(?:der|den|de)$/.test(words[i+1]?.w||''));
 let out='',from=0;
 words.forEach(({w,at,dotted},i)=>{let to=w;if(!dotted){if(SMALL.test(w))to=i?w.toLowerCase():w;else if(loud[i])to=initials(w)?w:capital(w);else if(/^\p{Ll}/u.test(w)&&!/\p{Lu}/u.test(w)&&w!=='deadmau5'&&!nameJoin(i))to=capital(w);}out+=s.slice(from,at)+to;from=at+w.length;});
 return out+s.slice(from);
}
// Some files have no artist tag and carry "Artist - Title", often with a track number, in the title or file name.
function splitName(s){
 s=tidy(s).replace(/^\d{1,2}(?:\s*[.)]\s*|\s*-+\s*)|^0\d\s+/,'');
 let m=/^(.+?)\s+[-–—]\s+(.+)$/.exec(s);if(!m)m=/^([^-]+?)-\s*(\S.*)$/.exec(s);
 return m?{artist:m[1].trim(),title:m[2].replace(/^[-\s]+/,'').trim()}:null;
}
function parse(text){
 const found=[];let cur=null;
 for(const line of text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/)){
  let m;if(/^\s*TRACK\s+\d+\s+AUDIO/i.test(line)){cur={artist:'',title:'',file:'',time:null};found.push(cur);continue;}
  if(!cur)continue;
  if((m=/^\s*TITLE\s+"(.*)"\s*$/i.exec(line)))cur.title=m[1];
  else if((m=/^\s*PERFORMER\s+"(.*)"\s*$/i.exec(line)))cur.artist=m[1];
  else if((m=/^\s*FILE\s+"(.*)"/i.exec(line)))cur.file=m[1].split(/[\\/]/).pop();
  else if((m=/^\s*INDEX\s+01\s+(\d{1,4}):(\d{2}):(\d{2})/i.exec(line)))cur.time=[+m[1],+m[2],+m[3]];
 }
 const timed=found.filter(t=>t.time);if(!timed.length)throw Error('No track times were found in this .cue file.');
 // rekordbox writes H:MM:SS. A standard cue sheet uses MM:SS:FF, where FF runs to 74.
 const rekordbox=/RECORDED_BY\s+"rekordbox/i.test(text),toSeconds=([a,b,c])=>rekordbox?a*3600+b*60+c:a*60+b+Math.floor(c/75);
 const tracks=[],repeats=[];
 for(const t of timed){
  let artist=tidy(t.artist),title=tidy(t.title);
  if(!artist){const split=splitName(t.title)||splitName(t.file);if(split)({artist,title}=split);}
  if(artist&&title.toLowerCase().startsWith(artist.toLowerCase()+' - '))title=title.slice(artist.length+3).trim();
  artist=tidyCase(artist).slice(0,200);title=tidyCase(title).slice(0,250);
  const track={artist,title,time:toSeconds(t.time)},key=squash(artist+title);
  // A track is logged again when it is cued back or its fader moves. Keep the first time it was played.
  if(key&&tracks.some(x=>x.key===key||x.file===t.file&&t.file)){repeats.push(track);continue;}
  tracks.push({...track,key,file:t.file});
 }
 tracks.sort((a,b)=>a.time-b.time);
 return {tracks:tracks.map(({artist,title,time})=>({artist,title,time})),repeats,rekordbox};
}
// Bass energy, six bands from 40 to about 135 Hz, four readings a second.
const SIZE=4096,BANDS=6,PER_SECOND=4;
function createBassMeter(rate){
 const hop=Math.round(rate/PER_SECOND),half=SIZE/2,win=new Float64Array(SIZE),rev=new Uint32Array(SIZE),cos=new Float64Array(half),sin=new Float64Array(half),re=new Float64Array(SIZE),im=new Float64Array(SIZE),buf=new Float32Array(SIZE+hop),out=[],bands=[];
 for(let i=0;i<SIZE;i++){win[i]=.5-.5*Math.cos(2*Math.PI*i/SIZE);let r=0;for(let j=0;j<12;j++)r|=((i>>j)&1)<<(11-j);rev[i]=r;}
 for(let i=0;i<half;i++){cos[i]=Math.cos(2*Math.PI*i/SIZE);sin[i]=-Math.sin(2*Math.PI*i/SIZE);}
 for(let k=1;k<half;k++){const f=k*rate/SIZE;if(f<40)continue;const b=Math.floor(24*Math.log(f/40)/Math.log(130));if(b>=BANDS)break;bands.push([k,b]);}
 let have=0;
 function frame(){
  for(let i=0;i<SIZE;i++){re[rev[i]]=buf[i]*win[i];im[i]=0;}
  for(let s=2;s<=SIZE;s<<=1){const h=s>>1,step=SIZE/s;for(let i=0;i<SIZE;i+=s)for(let j=0,k=0;j<h;j++,k+=step){const a=i+j,b=a+h,tr=re[b]*cos[k]-im[b]*sin[k],ti=re[b]*sin[k]+im[b]*cos[k];re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;}}
  const v=new Float64Array(BANDS);for(const [k,b] of bands)v[b]+=re[k]*re[k]+im[k]*im[k];for(const x of v)out.push(Math.log(1e-4+x));
 }
 return {
  push(x){buf[have++]=x;if(have===SIZE){frame();buf.copyWithin(0,hop,SIZE);have=SIZE-hop;}},
  finish(){return {bands:BANDS,step:hop/rate,values:Float32Array.from(out)};}
 };
}
const WINDOW=110,GRID=.5,SIDE=4,SPREAD=15,MIN_GAP=20;
// Usual gap by genre, measured from seven mixes timed by hand. The search stays near it, because phrases repeat about every 14 seconds.
const expectedGap=genre=>genre==='Trance'?42:18,GAP_RANGE=10;
function refine(times,bass,duration,genre){
 const {bands,step,values}=bass,n=Math.floor(values.length/bands),sums=[];
 for(let b=0;b<bands;b++){let mean=0,sq=0;for(let i=0;i<n;i++)mean+=values[i*bands+b]/n;for(let i=0;i<n;i++)sq+=(values[i*bands+b]-mean)**2/n;const sd=Math.sqrt(sq)||1,p=new Float64Array(n+1);for(let i=0;i<n;i++)p[i+1]=p[i]+(values[i*bands+b]-mean)/sd;sums.push(p);}
 const side=Math.round(SIDE/step),change=t=>{const c=Math.round(t/step),a=Math.max(0,c-side),b=Math.min(n,c+side);if(c-a<2||b-c<2)return 0;let s=0;for(const p of sums)s+=((p[c]-p[a])/(c-a)-(p[b]-p[c])/(b-c))**2;return Math.sqrt(s/bands);};
 const curves=times.map((time,i)=>{
  if(!i)return null;const grid=[],end=Math.min(time+WINDOW,duration-5);for(let t=time;t<=end;t+=GRID)grid.push(t);if(grid.length<20)return null;
  const v=grid.map(change),m=v.reduce((a,b)=>a+b,0)/v.length,sd=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length);return sd>1e-6?v.map(x=>(x-m)/sd):null;
 });
 // Within that range, measure this mix's own gap between starting a track and bringing it in.
 const expected=expectedGap(genre);let gap=expected,top=-Infinity;const usable=curves.filter(Boolean);
 if(usable.length)for(let g=expected-GAP_RANGE;g<=expected+GAP_RANGE;g++){let s=0;for(const c of usable){let best=-Infinity;for(let i=Math.round((g-2)/GRID);i<=Math.round((g+2)/GRID)&&i<c.length;i++)best=Math.max(best,c[i]);if(best>-Infinity)s+=best;}if(s>top){top=s;gap=g;}}
 const result=[];let previous=-Infinity;
 times.forEach((time,i)=>{
  if(!i){result.push({start:0,sure:true});previous=0;return;}
  const c=curves[i];let start=time+gap,sure=false;
  if(c){
   const score=c.map((x,k)=>x-((k*GRID-gap)/SPREAD)**2);let at=0;for(let k=1;k<score.length;k++)if(score[k]>score[at])at=k;
   let rival=-Infinity;for(let k=0;k<score.length;k++)if(Math.abs(k-at)*GRID>=6)rival=Math.max(rival,score[k]);
   // Hand-set times sit about a second before the measured change.
   start=time+at*GRID-1;sure=score[at]-rival>=1&&score[at]>=1.5;
  }
  start=Math.round(start);if(start<previous+MIN_GAP){start=Math.max(previous+1,start);sure=false;}
  if(start>duration-1){start=Math.max(previous+1,Math.floor(duration-1));sure=false;}
  previous=start;result.push({start,sure});
 });
 return {gap,points:result};
}
// Used when the browser cannot listen to the mix: the logged times plus the usual gap, all needing a check.
function estimate(times,genre){let previous=-1;return times.map((time,i)=>{const start=i?Math.max(previous+1,time+expectedGap(genre)):0;previous=start;return {start,sure:!i};});}
root.BrysiCue={parse,refine,estimate,createBassMeter,tidyCase};
})(globalThis);
