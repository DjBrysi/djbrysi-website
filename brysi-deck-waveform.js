/* Shared CDJ waveform renderer: same real-data projection and appearance on public and admin decks. */
(()=>{'use strict';
const time=t=>{if(!Number.isFinite(t)||t<0)return '0:00';const s=Math.floor(t),h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+':'+String(m).padStart(2,'0'):Math.floor(s/60))+':'+String(s%60).padStart(2,'0');};
function decodeWave(w){
 if(![1,2].includes(w?.version)||!Number.isInteger(w.bins)||w.bins<1||w.bins>(w.version===1?4096:100000)||!Number.isFinite(w.duration)||w.duration<=0)return null;
 const arrays=['peak','low','high'].map(k=>Uint8Array.from(atob(w[k]),c=>c.charCodeAt(0)));if(arrays.some(a=>a.length!==w.bins))return null;
 // Use energy contrast across the actual recording, so a heavily limited dance mix is still readable.
 const hist=new Uint32Array(256);for(let i=0;i<w.bins;i++){const v=Math.round(.45*arrays[0][i]+.4*arrays[1][i]+.15*arrays[2][i]);hist[v]++;}
 const q=p=>{let total=0;for(let i=0;i<256;i++){total+=hist[i];if(total>=w.bins*p)return i;}return 255;};
 const floor=q(.15),ceiling=q(.92);
 return {version:w.version,duration:w.duration,bins:w.bins,peak:arrays[0],low:arrays[1],high:arrays[2],floor,range:Math.max(20,ceiling-floor)};
}
function drawWave(canvas,overview,{from,to,detail,total,now,zoom,tracks=[],suggestions=[]}){
 if(!overview||!canvas.clientWidth)return;const g=canvas.getContext('2d');if(!g)return;const ratio=Math.min(devicePixelRatio||1,2),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);if(w<1||h<1)return;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const span=to-from||1,axis=detail?h-18*ratio:h,mid=axis/2,xAt=t=>(t-from)/span*w;
 g.clearRect(0,0,w,h);g.fillStyle='#100919';g.fillRect(0,0,w,h);
 const step=Math.max(1,Math.round(ratio*(detail?1.6:2)));
 for(let x=0;x<w;x+=step){const t=from+x/w*span;if(t<0||t>=total)continue;const lo=Math.max(0,Math.floor(t/total*overview.bins)),hi=Math.min(overview.bins,Math.max(lo+1,Math.ceil((from+(x+step)/w*span)/total*overview.bins)));let peak=0,low=0,high=0,count=0;
 for(let i=lo;i<hi;i++){peak+=overview.peak[i];low+=overview.low[i];high+=overview.high[i];count++;}if(!count)continue;peak/=count;low/=count;high/=count;
 const energy=.45*peak+.4*low+.15*high,contrast=Math.max(0,Math.min(1,(energy-overview.floor)/overview.range)),amplitude=Math.min(1,.18*peak/255+.82*contrast),height=Math.max(1,amplitude*(axis-5*ratio)),bass=height*Math.max(.14,Math.min(.88,low/(low+high+1)));
 g.globalAlpha=t<=now||detail?1:.54;g.fillStyle='#b65aff';g.fillRect(x,mid-height/2,Math.max(1,step-.4*ratio),height);g.fillStyle='#ff963f';g.fillRect(x,mid-bass/2,Math.max(1,step-.4*ratio),bass);}
 g.globalAlpha=1;g.fillStyle='#80f6e2';for(const t of tracks){if(Number.isFinite(t.start)&&t.start>=from&&t.start<=to){const x=xAt(t.start);g.fillRect(x,0,ratio,detail?axis:Math.min(axis,8*ratio));}}
 g.strokeStyle='#ffcd71';g.lineWidth=ratio;g.setLineDash([4*ratio,4*ratio]);for(const t of suggestions){if(Number.isFinite(t)&&t>=from&&t<=to){const x=xAt(t);g.beginPath();g.moveTo(x,0);g.lineTo(x,detail?axis:Math.min(axis,12*ratio));g.stroke();}}g.setLineDash([]);
 if(detail){const tick=span<=8?1:span<=16?2:span<=32?4:8;g.font=Math.round(10*ratio)+'px system-ui';g.textAlign='center';g.textBaseline='alphabetic';g.fillStyle='#d8c3e3';for(let t=Math.ceil(Math.max(from,0)/tick)*tick;t<=Math.min(to,total);t+=tick){const x=xAt(t);g.fillRect(x,axis,ratio,3*ratio);g.fillText(time(t),x,h-3*ratio);}}
 else if(zoom>0){const left=xAt(now-zoom/2),right=xAt(now+zoom/2);g.strokeStyle='#ffffff88';g.lineWidth=ratio;g.strokeRect(Math.max(0,left),ratio,Math.max(0,Math.min(w,right)-Math.max(0,left)),Math.max(1,h-2*ratio));}
 const play=Math.max(0,Math.min(w-2*ratio,xAt(now)));g.fillStyle='#fff';g.fillRect(play,0,2*ratio,axis);
}

window.BrysiDeckWaveform=Object.freeze({decode:decodeWave,draw:drawWave});
})();
