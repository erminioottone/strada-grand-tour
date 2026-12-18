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
export function replayFrame(frames,time){
  const next=frames.findIndex(f=>f.time>=time);
  if(next<0)return frames.at(-1);
  if(next===0)return frames[0];
  const a=frames[next-1],b=frames[next];
  const t=(time-a.time)/(b.time-a.time);
  const cars=b.cars.map((car,i)=>{
    const match=other=>other?.car===car.car&&other.oncoming===car.oncoming&&other.trafficId===car.trafficId;
    const from=match(a.cars[i])?a.cars[i]:a.cars.find(match);
    return from?blend(from,car,t):car;
  });
  return {time,state:blend(a.state,b.state,t),cars};
}
