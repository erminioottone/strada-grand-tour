import {setupSuffix} from './tuning.js';

const STEP=125, STRIDE=8, MAX=2881, LIMIT=8;
export const GHOST_ARCHIVE='ghost-v1';
export const ghostKey=opts=>[opts.stage,opts.car,opts.weather,opts.difficulty,opts.traffic===1?1:0].join(':')+setupSuffix(opts);
const quant=(n,scale)=>Math.round((n||0)*scale);
export class GhostRecorder{
  constructor(state){
    this.samples=[];
    this.capture(state,true);
  }
  capture(state,force=false){
    const t=quant(state.elapsed,1000), a=this.samples, last=a.at(-STRIDE)??-Infinity;
    if(t>MAX*STEP||a.length>=MAX*STRIDE)return false;
    if(t-last<STEP&&!force)return false;
    if(t===last)a.length-=STRIDE;
    const spin=(state.spinLeft||0)*(state.spinDir||1);
    a.push(t,quant(state.distance,1),quant(state.x,1000),quant(state.speed,1),quant(state.jump,1000),
      quant(state.turn,1000),quant(state.impactYaw,1000),quant(spin,1000));
    return true;
  }
  finish(state,distance){
    if(!this.capture(state,true))return null;
    return validGhost(this.samples,distance)?this.samples:null;
  }
}
function validGhost(data,end){
  return Array.isArray(data)&&data.length>=STRIDE*2&&data.length<=MAX*STRIDE&&
    data.length%STRIDE===0&&data.every(Number.isSafeInteger)&&data[0]===0&&data[1]===0&&
    data.at(-7)===Math.round(end)&&data.at(-8)>0&&data.at(-8)<=MAX*STEP&&
    data.every((v,i)=>i%STRIDE===0?(i===0||v>data[i-STRIDE]):
      i%STRIDE===1?v>=0&&v<=end:i%STRIDE===2?Math.abs(v)<=1160:
      i%STRIDE===3?v>=0&&v<=8500:i%STRIDE===4?v>=0&&v<=2700:
      i%STRIDE===5?Math.abs(v)<=1000:i%STRIDE===6?Math.abs(v)<=2000:Math.abs(v)<=1080);
}
export function lookupGhost(archive,key,finish){
  const entry=Array.isArray(archive)?archive.slice(0,LIMIT).find(e=>e?.key===key):null;
  if(!entry||!validGhost(entry.data,finish))return null;
  const {data}=entry, checkpoints=[0];
  let far=data[1];
  for(let i=STRIDE;i<data.length;i+=STRIDE){
    if(data[i+1]>far){far=data[i+1];checkpoints.push(i);}
  }
  return {data,checkpoints,time:data.at(-STRIDE)/1000};
}
export function saveGhostBest(archive,key,data,finish){
  if(!validGhost(data,finish))return null;
  const best=lookupGhost(archive,key,finish);
  if(best&&best.time<=data.at(-STRIDE)/1000)return null;
  const rest=Array.isArray(archive)?archive.slice(0,LIMIT).filter(e=>e?.key!==key):[];
  return [{key,data},...rest].slice(0,LIMIT);
}
export function ghostAt(ghost,elapsed,car){
  if(!ghost||elapsed<0||elapsed>ghost.time)return null;
  const {data}=ghost,t=elapsed*1000;
  let lo=0,hi=data.length/STRIDE-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(data[mid*STRIDE]<=t)lo=mid;else hi=mid;}
  const a=lo*STRIDE,b=hi*STRIDE,k=Math.max(0,Math.min(1,(t-data[a])/(data[b]-data[a])));
  const lerp=i=>data[a+i]+(data[b+i]-data[a+i])*k;
  const spin=data[a+7]&&data[b+7]&&data[a+7]*data[b+7]>0?lerp(7):data[(k<.5?a:b)+7];
  return {car,personalGhost:true,distance:lerp(1),x:lerp(2)/1000,speed:lerp(3),jump:lerp(4)/1000,
    turn:lerp(5)/1000,impactYaw:lerp(6)/1000,spinLeft:Math.abs(spin)/1000,spinDir:Math.sign(spin)};
}
export function ghostSplit(ghost,distance,elapsed){
  if(!ghost||distance<=0)return null;
  const {checkpoints:idx,data}=ghost;
  let lo=0,hi=idx.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(data[idx[mid]+1]<distance)lo=mid;else hi=mid;}
  const b=idx[hi],a=b-STRIDE;
  if(b<STRIDE||distance>data[b+1])return elapsed-ghost.time;
  // Use the car's last frame before the first crossing of this distance,
  // even when a crash briefly moved it backwards.
  const span=data[b+1]-data[a+1];
  const t=data[a]+(data[b]-data[a])*Math.max(0,Math.min(1,(distance-data[a+1])/span));
  return elapsed-t/1000;
}
