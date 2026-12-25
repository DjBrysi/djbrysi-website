import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../brysi-cue.js';
const {parse,refine,estimate,createBassMeter,tidyCase}=globalThis.BrysiCue;
const track=(n,title,artist,time,file='C:/Private Folder/'+n+'.mp3')=>`\tTRACK ${String(n).padStart(2,'0')} AUDIO\n\t\tTITLE "${title}"\n${artist===null?'':`\t\tPERFORMER "${artist}"\n`}\t\tFILE "${file}" WAVE\n\t\tINDEX 01 ${time}\n`;
const cue=(...tracks)=>'REM DATE 2026-01-01 08:00 PM\nREM RECORDED_BY "rekordbox-dj"\nTITLE "Mix"\nPERFORMER "Brysi"\nFILE "01 Mix.wav" WAVE\n'+tracks.join('');
test('reads rekordbox H:MM:SS times and never returns PC folder names',()=>{
 const r=parse('\uFEFF'+cue(track(1,'One','A','00:00:00'),track(2,'Two','B','01:02:03')).replace(/\n/g,'\r\n'));
 assert.deepEqual(r.tracks,[{artist:'A',title:'One',time:0},{artist:'B',title:'Two',time:3723}]);
 assert.equal(JSON.stringify(r).includes('Private Folder'),false);
});
test('reads a standard cue sheet as MM:SS:FF',()=>{
 assert.deepEqual(parse(cue(track(1,'One','A','00:00:00'),track(2,'Two','B','62:03:50')).replace('rekordbox-dj','other')).tracks.map(t=>t.time),[0,3723]);
});
test('keeps only the first play of a track that rekordbox logs again',()=>{
 const r=parse(cue(track(1,'One','A','00:00:00'),track(2,'Two','B','00:05:00'),track(3,'ONE','a','00:06:00'),track(4,'Three','C','00:09:00')));
 assert.deepEqual(r.tracks.map(t=>t.title),['One','Two','Three']);assert.equal(r.repeats.length,1);
});
test('recovers names from untagged files without changing numeric artist names',()=>{
 const names=parse(cue(track(1,'DJ Foggy - Come Into My Dreams','','00:00:00'),track(2,'20-Jonah_-_Ssst_Listen_(original_mix)-320kb_s_MP3',null,'00:05:00'),track(3,'Take Me Away','4 Strings','00:10:00'),track(4,'Unknown Tune','','00:15:00','D:/x/07 Artist - Real Name.mp3'),track(5,'4 Clubbers - Children','4 CLUBBERS','00:20:00'),track(6,'Mystery','','00:25:00','D:/x/mystery.mp3'))).tracks.map(t=>[t.artist,t.title]);
 assert.deepEqual(names,[['DJ Foggy','Come Into My Dreams'],['Jonah','Ssst Listen (Original Mix)'],['4 Strings','Take Me Away'],['Artist','Real Name'],['4 Clubbers','Children'],['','Mystery']]);
});
test('rejects a file with no track times',()=>assert.throws(()=>parse('hello'),/No track times/));
// Pretend mix: the bass note changes 40 seconds after each logged start.
const bassFor=(changes,duration)=>{const rate=2000,meter=createBassMeter(rate);let phase=0;for(let i=0;i<duration*rate;i++){const t=i/rate,f=changes.filter(c=>c<=t).length%2?60:100;phase+=2*Math.PI*f/rate;meter.push(.5*Math.sin(phase));}return meter.finish()};
test('moves each start to where the bass changes over',()=>{
 const times=[0,200,400,600],bass=bassFor([240,440,640],800),{gap,points}=refine(times,bass,800,'Trance');
 assert.ok(Math.abs(gap-40)<=3);assert.equal(points[0].start,0);
 points.slice(1).forEach((p,i)=>{assert.ok(Math.abs(p.start-[240,440,640][i])<=3,'start '+p.start);assert.equal(p.sure,true)});
});
test('start times always increase and stay inside the recording',()=>{
 const times=[0,100,101,102,295],{points}=refine(times,bassFor([140],300),300,'Bounce');
 points.forEach((p,i)=>{assert.ok(p.start<300);if(i)assert.ok(p.start>points[i-1].start)});
});
test('silence gives estimates that all need a check',()=>{
 const {points}=refine([0,100,200],{bands:6,step:.25,values:new Float32Array(6*1600)},400,'Trance');
 assert.deepEqual(points,[{start:0,sure:true},{start:142,sure:false},{start:242,sure:false}]);
 assert.deepEqual(estimate([0,100,200],'Trance'),points);
});
test('capitals are tidied without touching initials, joining words or mixed-case names',()=>{
 for(const [from,to] of [['MILK INC','Milk Inc'],['DEE DEE','Dee Dee'],['APOLLO','Apollo'],['VAN DAHL, Ian feat MARSHA','Van Dahl, Ian feat Marsha'],['GOOD LIFE (Dancin Divas Club Mix)','Good Life (Dancin Divas Club Mix)'],['days like that quake remix','Days Like That Quake Remix'],["DON'T STOP","Don't Stop"],['TIËSTO','Tiësto'],['Porn Kings Vs. Flip & Fill Feat. 740 Boyz','Porn Kings vs. Flip & Fill feat. 740 Boyz'],['DJ TIESTO','DJ Tiesto'],['BCD PROJECT','BCD Project']])assert.equal(tidyCase(from),to);
 for(const same of ['BCD Project','NPG','ATB','666','D.E.V.I.L. (Club Caviar Extended Mix)','E (DJ Boozy Woozy Remix)','Talla 2XLC','Paul McCartney','Armin van Buuren','Lock & Load x NRG Trax','Alex M.O.R.P.H.','Forgiven (140 BPM)','Tune [site.blogspot.com]','deadmau5',''])assert.equal(tidyCase(same),same);
});
