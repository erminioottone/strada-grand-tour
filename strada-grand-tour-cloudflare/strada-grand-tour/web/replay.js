const SAMPLE=1/20, BEFORE=1.65, AFTER=1.45;
export const REPLAY_LABELS={jump:'Big jump',pass:'Clean overtake',crash:'Race incident',finish:'Finish line'};
const WEIGHT={pass:1,jump:2,crash:3};
const fields=['x','distance','speed','jump','turn','slide','air','settle','skid','impactYaw','impactPulse','spinLeft','spinDir','lateral'];
function copy(car){
  const shot={car:car.car,oncoming:car.oncoming,trafficId:car.trafficId,boosting:!!car.boosting,drafting:!!car.drafting,drifting:!!car.drifting};
  for(const key of fields)shot[key]=car[key]||0;
  return shot;
}
function blend(a,b,t){
  const out={...(t<.5?a:b)};
  for(const key of fields)if(key!=='spinDir'){
    out[key]=a[key]+(b[key]-a[key])*t;
  }
  // Starting or ending a spin is discrete; blending its timer wraps the car.
  if(!a.spinLeft||!b.spinLeft)out.spinLeft=t<.5?a.spinLeft:b.spinLeft;
  return out;
}
export class RaceHighlights {
  constructor(){
    this.ring=[];this.clips=new Map();this.gaps=new Map();this.passes=new Map();this.last=-Infinity;
  }
  sample(time,state,cars,events){
    for(const kind of events)this.mark(kind,time);
    // Keep an exact sample at an event even when it falls between regular frames.
    if(time-this.last<SAMPLE&&!events.size)return;
    const frame={time,state:copy(state),cars:cars.map(copy)};
    this.last=time;this.ring.push(frame);
    while(this.ring.length&&this.ring[0].time<time-BEFORE-SAMPLE)this.ring.shift();
    for(const clip of this.clips.values()){
      if(time<=clip.time+AFTER||clip.frames.at(-1)?.time<clip.time){
        clip.frames.push(frame);
      }
    }
  }
  mark(kind,time){
    if(this.clips.has(kind))return;
    this.clips.set(kind,{kind,time,frames:this.ring.slice()});
  }
  overtook(state,rivals){
    let passed=false;
    for(const rival of rivals){
      if(rival.oncoming)continue;
      const id=rival.car, gap=state.distance-rival.distance;
      if(state.elapsed>=3&&gap< -260&&gap> -3000&&!rival.finished)this.gaps.set(id,state.elapsed);
      const began=this.gaps.get(id);
      // A 520-unit dead zone avoids false passes as cars rub or swap position
      // for one frame. Do not call a collision or a stationary rival a clean pass.
      if(began!==undefined&&(state.elapsed-began>4||state.crash||rival.finished||rival.speed<600)){
        this.gaps.delete(id);
      }else if(began!==undefined&&gap>260){
        this.gaps.delete(id);
        if(Math.abs(rival.x-state.x)>.30&&state.speed>1000&&
          state.elapsed-(this.passes.get(id)??-Infinity)>4){
          this.passes.set(id,state.elapsed);passed=true;
        }
      }
    }
    return passed;
  }
  reel(){
    const finish=this.clips.get('finish');
    const chosen=finish?[finish]:[];
    const others=[...this.clips.values()].filter(c=>c.kind!=='finish'&&c.frames.length>1)
      .sort((a,b)=>WEIGHT[b.kind]-WEIGHT[a.kind]);
    for(const clip of others){
      if(!chosen.some(keep=>Math.abs(clip.time-keep.time)<2.65))chosen.push(clip);
    }
    return chosen.sort((a,b)=>a.time-b.time);
  }
}
const matchCar=(a,b)=>a?.car===b.car&&a?.oncoming===b.oncoming&&a?.trafficId===b.trafficId;
function getCar(frame,car,i){
  return matchCar(frame?.cars[i],car)?frame.cars[i]:frame?.cars.find(other=>matchCar(other,car));
}
function smoothPosition(a,b,before,after,dt,backDt,forwardDt,t){
  const out=blend(a,b,t);
  // Match velocity on either side of each recorded frame, but never invent
  // extra distance, lateral movement, or a jump above the recorded envelope.
  if(!before&&!after)return out;
  for(const key of ['distance','x','jump']){
    const delta=b[key]-a[key];
    const limit=other=>delta*other>0?Math.sign(delta)*Math.min(Math.abs(delta),Math.abs(other)):0;
    const m0=before&&backDt>0?limit((a[key]-before[key])*dt/backDt):delta;
    const m1=after&&forwardDt>0?limit((after[key]-b[key])*dt/forwardDt):delta;
    const t2=t*t,t3=t2*t;
    const fit=a[key]+(3*t2-2*t3)*delta+(t3-2*t2+t)*m0+(t3-t2)*m1;
    out[key]=Math.max(Math.min(a[key],b[key]),Math.min(Math.max(a[key],b[key]),fit));
  }
  return out;
}
export function replayFrame(frames,time){
  const next=frames.findIndex(f=>f.time>=time);
  if(next<0)return frames.at(-1);
  if(next===0)return frames[0];
  const a=frames[next-1],b=frames[next],before=frames[next-2],after=frames[next+1];
  const dt=b.time-a.time,t=(time-a.time)/dt;
  const smooth=(x,y,p,q)=>smoothPosition(x,y,p,q,dt,a.time-(before?.time??a.time),(after?.time??b.time)-b.time,t);
  const cars=b.cars.map((car,i)=>{
    const from=getCar(a,car,i);
    return from?smooth(from,car,getCar(before,car,i),getCar(after,car,i)):car;
  });
  return {time,state:smooth(a.state,b.state,before?.state,after?.state),cars};
}
