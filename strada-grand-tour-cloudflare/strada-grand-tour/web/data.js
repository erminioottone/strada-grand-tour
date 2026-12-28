import {gripCue} from './grip.js';
import {conditionAt,dynamicEnabled} from './conditions.js';
import {driverTuning} from './tuning.js';

// Distances stay in the original Worker's units. The renderer uses metres.
export const SEGMENT = 200;
export const METRES = 1.65;
export const HALF_ROAD = 6.4;
export const CARS = [
  {name:'Nico', no:'27', role:'The all-rounder', line:'That bend? I call it a shortcut.', color:'#06babc', dark:'#005066', accent:'#fff4d8', pace:1, grip:.99, charge:1},
  {name:'Mina', no:'08', role:'The pocket rocket', line:'Small enough to sneak past you!', color:'#ffb213', dark:'#b34706', accent:'#fff7db', pace:.94, grip:1.16, charge:1.13},
  {name:'Viola', no:'63', role:'The sprinter', line:'Save a little turbo for the last straight.', color:'#6441ce', dark:'#261460', accent:'#ff298c', pace:1.045, grip:.89, charge:.93},
  {name:'Bruno', no:'14', role:'The trail boss', line:'Bumps? Those are my favourite part.', color:'#fd6927', dark:'#a22c08', accent:'#ffc344', pace:.96, grip:1.04, charge:1.22},
  {name:'Oliva', no:'32', role:'The corner queen', line:'Slow into the turn, fast on the way out.', color:'#83d579', dark:'#217756', accent:'#fff2d6', pace:.92, grip:1.21, charge:1.08},
  {name:'Enzo', no:'46', role:'The drift ace', line:'I like to take the scenic route. Sideways.', color:'#2875ee', dark:'#102d87', accent:'#ffda2e', pace:1.01, grip:.96, charge:1.04}
];
export const STAGES = [
  {name:'Brescia → Verona',short:'Lake Garda',desc:'Sweep along the lake past sailboats and lemon groves.',segments:1550,curve:.77,hills:6,seed:2,ground:'#83b841',target:82},
  {name:'Verona → Ferrara',short:'Po Valley',desc:'Fly past farmhouses and fields of sunflowers.',segments:1750,curve:.91,hills:4,seed:7,ground:'#dab341',target:92},
  {name:'Rome → Siena',short:'Tuscan Hills',desc:'Link the bends through rolling vineyards.',segments:1900,curve:1.19,hills:12,seed:11,ground:'#96b938',target:103},
  {name:'Florence → Brescia',short:'Mountain Pass',desc:'Climb the switchbacks and race for the cup.',segments:2100,curve:1.4,hills:17,seed:16,ground:'#58954f',target:118},
  {name:'Cortina → Falzarego',short:'Dolomite Switchbacks',desc:'A longer alpine climb with linked hairpins and a fast descent.',segments:2720,curve:1.55,hills:24,seed:21,ground:'#5b725c',target:155,art:3,switchbacks:true}
];
export const DIFFICULTIES = [
  {name:'Explorer',help:'Auto gas and steering help. Just steer and boost!',speed:.77,assist:1.9,grip:1.2,auto:true},
  {name:'Touring',help:'Hold gas to go. A little steering help on the bends.',speed:.91,assist:.44,grip:1,auto:false},
  {name:'Racer',help:'Full speed and manual steering. Brake before tight turns.',speed:1,assist:0,grip:.91,auto:false}
];
export const WEATHER = [{name:'Sunshine',icon:'sun',grip:1},{name:'Rain',icon:'rain',grip:.82},{name:'Sunset',icon:'dusk',grip:1},{name:'Snow',icon:'snow',grip:.58}];
export const MODES = ['Time trial','Rivals','Friends','Grand Tour'];
export const POINTS = [12,9,7,5,3,1];
export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export function formatTime(t) {
  if(!Number.isFinite(t)) return '—';
  const ticks = Math.round(t*10);
  return String(Math.floor(ticks/600)).padStart(2,'0')+':'+String(Math.floor(ticks/10)%60).padStart(2,'0')+'.'+ticks%10;
}
export function buildTrack(stage){
  const s=STAGES[stage], track=[];
  let x=0,z=0,heading=0;
  for(let i=0;i<s.segments;i++){
    const envelope=Math.min(1,i/55,(s.segments-i)/80);
    const wave=Math.sin((i+s.seed*20)/65)*.78+Math.sin(i/26)*.35;
    const hairpin=s.switchbacks?Math.sin(i/21)*(.21+.26*(.5+.5*Math.sin(i/132))):0;
    const curve=(wave+hairpin)*s.curve*envelope;
    const y=s.hills*(Math.sin(i/113)+.28*Math.sin(i/44));
    const section=Math.floor(i/230);
    const phase=i%230;
    const lane=[0,-.52,.52,0,.52,-.52][(section+stage)%6];
    let item;
    if(i<s.segments-40) {
      if([51,62,73].includes(phase)) item={kind:'star',x:lane};
      if(phase===125) item={kind:section%2===0?'ramp':'pad',x:section===0?0:-lane};
      if(phase===179) item={kind:'star',x:-lane};
    }
    track.push({x,y,z,heading,curve,item});
    x+=Math.sin(heading)*METRES;
    z+=Math.cos(heading)*METRES;
    heading+=curve*.011;
  }
  return track;
}
// Curves are previewed far enough ahead to react at racing speed, without
// flashing a callout for every tiny change in the road.
export function cornerNote(track,distance,speed,weather,roadGrip=1){
  if(speed<1750)return null;
  const start=Math.floor(distance/SEGMENT);
  const look=Math.round(clamp(speed/SEGMENT*1.35,20,43));
  let sum=0,count=0;
  for(let n=start+look-5;n<=start+look+5&&n<track.length;n++){
    if(n>=0){sum+=track[n].curve;count++;}
  }
  if(count<7)return null;
  const bend=sum/count, strength=Math.abs(bend);
  if(strength<.53)return null;
  const brakeAt=6800*Math.sqrt((weather===3?.43:weather===1?.59:.77)*roadGrip/strength);
  return {direction:bend>0?'RIGHT':'LEFT',tight:strength>.91,brake:speed>brakeAt};
}
export function startDriver(x=0){
  return {x,distance:0,speed:0,elapsed:0,maxSpeed:0,offroad:0,turn:0,slide:0,charge:50,
    air:0,jump:0,pad:0,lateral:0,settle:0,stars:0,jumps:0,driftTime:0,boosting:false,boostTime:0,drafting:false};
}
export function createRivals(car){
  return [0,1,2,3,4].map(i=>({
    car:(car+i+1)%CARS.length, distance:[0,940,940,1880,1880][i], speed:0,
    x:[.49,-.54,.46,-.46,.51][i], pace:[.96,.995,.944,.98,1.008][i],finished:false
  }));
}
// Brake, gas and steering remain independent for multi-touch. Consume every
// crossed segment once, even on a slow frame or under boost.
export function stepPhysics(state,input,settings,dt,track,others=[]){
  const d=DIFFICULTIES[settings.difficulty],c=CARS[settings.car];
  const condition=conditionAt(settings,state.distance,track.length*SEGMENT), tune=driverTuning(settings,condition);
  const max=6800*d.speed*c.pace;
  const snow=condition.weather===3;
  const idx=Math.min(track.length-1,Math.floor(state.distance/SEGMENT));
  const curve=track[idx].curve;
  const s={...startDriver(),...state};
  s.event=null;
  tickContact(s,dt);
  if(s.crash)return recoverCrash(s,input,d,dt,track,others);
  const offroad=Math.abs(s.x)>1 && !s.air;
  const gas=!input.brake&&(input.gas||d.auto);
  const target=clamp(input.steer||0,-1,1);
  const drift=input.drift&&Math.abs(target)>.15&&s.speed>.38*max&&!s.air&&!offroad;
  const draft=others.some(o=>!o.oncoming&&o.distance>s.distance+380&&o.distance<s.distance+3600&&Math.abs(o.x-s.x)<.26);
  const entering=Math.abs(target)>Math.abs(s.turn);
  s.turn+=(target-s.turn)*(1-Math.exp(-dt*(entering?11.2:13.6)*tune.response));
  s.settle*=Math.exp(-dt*11);
  s.drafting=draft&&s.speed>max*.5&&!offroad;
  s.drifting=!!drift;
  s.pad=Math.max(0,s.pad-dt);
  const manual=input.boost&&s.charge>(s.boosting?0:3)&&!input.brake;
  s.boosting=!!((manual||s.pad>0)&&!input.brake);
  if(manual&&!s.pad) s.charge=Math.max(0,s.charge-32*dt);
  if(!s.boosting) s.charge=Math.min(100,s.charge+c.charge*dt*((drift?(settings.car===5?42:32):0)+(s.drafting?16:0)));
  const limit=Math.min(d.auto?6800:7300,max*(s.boosting?1.32:s.drafting?1.065:1));
  const brakingGrip=condition.brake*tune.brake;
  let acceleration=(gas?(.51-.08*condition.winter)*tune.accel:-.17)+(s.boosting?(snow?.64:.76):0)-
    (input.brake?1.15*brakingGrip:0)-(drift?.11:0);
  if(s.skid>0)acceleration=Math.min(acceleration,s.spinLeft>0?-.21:.10);
  if(s.speed>limit) acceleration=Math.min(acceleration,-.54);
  if(offroad){
    const rough=settings.car===3?.24:.4;
    acceleration=Math.min(acceleration,s.speed>max*(.85-rough*.6)?-rough:.08);
    s.offroad+=dt;
  }
  s.speed=clamp(s.speed+acceleration*max*dt,0,Math.max(limit,s.speed));
  const ratio=s.speed/max;
  const traction=c.grip*condition.grip*d.grip*tune.grip;
  // Make low-speed corrections useful, soften the first steering input at
  // speed, and keep straight-line steering crisp even in the rain.
  const steering=s.turn*(.89+.11*Math.abs(s.turn));
  const steeringSpeed=Math.min(ratio,1.55);
  const steer=steering*steeringSpeed*(2.27-.64*steeringSpeed);
  const outward=curve*ratio*ratio*.54/Math.sqrt(traction);
  const load=clamp((Math.abs(outward)+Math.abs(steer)*.24)/(.76*traction),0,1.5);
  const slip=clamp((load-.57)*.57,0,.49);
  const alignment=d.assist*s.x*(Math.abs(target)<.1?.8:.11)*Math.min(1,ratio*3);
  // Lifting or a brief brake application gives the front tires more
  // authority. Full throttle in the wet can still push the car wide.
  const weightTransfer=!s.air&&!offroad&&ratio>.34?(input.brake?.115:!gas&&!s.boosting?.058:0):0;
  // On low grip, hard power and a fast steering input share the same tire
  // capacity. A gentle lift gives turn-in back without instantly stopping a slide.
  const powerPush=(!d.auto&&gas&&!drift)?(1-condition.grip)*clamp(ratio-.33,0,1)*(snow?.35+Math.abs(s.turn)*.47:.08+Math.abs(s.turn)*.10):0;
  Object.assign(s,gripCue(s,{load,curve,ratio,powerPush,weightTransfer,steer,outward,offroad}));
  const grip=(drift?(snow?.99:1.17)*tune.drift:1-slip*.24+weightTransfer)-powerPush;

  const desired=(steer*grip*(s.spinLeft>0?.23:s.skid>0?.66:1)-outward-alignment)*(s.air?.33:1);
  const recovery=s.air?1.5:offroad?4.5:drift?3.7:(9.4+1.6*traction)*(1-.53*slip)*(snow?.68:1);
  s.lateral+=(desired-s.lateral)*(1-Math.exp(-dt*recovery));
  if(!s.speed&&!s.air)s.lateral=0;
  s.x=clamp(s.x+(s.lateral+s.bump)*dt,-1.16,1.16);
  if(Math.abs(s.x)>=1.16&&s.x*s.lateral>0)s.lateral=0;
  const yaw=(drift?s.turn*.66*tune.drift:s.turn*.18-outward*(.19+slip*.28))*Math.min(1,ratio);
  s.slide+=(yaw-s.slide)*(1-Math.exp(-dt*(drift?4.8:7.8*(1-.49*slip))));
  s.distance=Math.min(track.length*SEGMENT,s.distance+s.speed*dt);
  s.elapsed+=dt;
  s.maxSpeed=Math.max(s.maxSpeed,s.speed);
  if(drift) s.driftTime+=dt;
  if(s.boosting) s.boostTime+=dt;
  s.air=Math.max(0,s.air-dt);
  const lastItem=Math.max(idx,s.itemsThrough??idx);
  for(let i=lastItem+1;i<=Math.floor(s.distance/SEGMENT)&&i<track.length;i++){
    const item=track[i].item;
    if(!item||Math.abs(s.x-item.x)>(item.kind==='star'?.26:.355)) continue;
    if(item.kind==='ramp'&&s.speed>max*.35){
      s.air=1.13; s.jumps++; s.event='ramp';
    }else if(item.kind==='pad'){
      s.pad=1.7; s.event='pad';
    }else if(item.kind==='star'){
      s.stars++; s.charge=Math.min(100,s.charge+18*c.charge); s.event='star';
    }
  }
  s.itemsThrough=Math.max(lastItem,Math.floor(s.distance/SEGMENT));
  const u=s.air/1.13;
  s.jump=4*u*(1-u)*2.65;
  if(state.air>0&&s.air===0){
    s.charge=Math.min(100,s.charge+15); s.pad=.58; s.settle=1; s.event='land';
  }
  return s;
}
const CONTACT_LENGTH=452, CONTACT_WIDTH=.307;
const RIVAL_CLEARANCE=CONTACT_WIDTH+.075;
const RIVAL_EDGE=.83;
// The roster order mirrors CARS. These change what a rival chooses, not
// available power, maximum speed, collision rules, or safety checks.
export const RIVAL_STYLES=Object.freeze([
  {name:'Balanced',      look:16,anticipate:.47,inside:.18,setup:.06,passLook:85, wait:30,lineWeight:.22,gap:18},
  {name:'Quick opener',  look:12,anticipate:.39,inside:.16,setup:.03,passLook:245,wait:0, lineWeight:.13,gap:0},
  {name:'Late and tidy', look:8, anticipate:.32,inside:.12,setup:.02,passLook:105,wait:84,lineWeight:.29,gap:28},
  {name:'Patient',       look:26,anticipate:.60,inside:.07,setup:.035,passLook:65,wait:145,lineWeight:.36,gap:90},
  {name:'Early apex',    look:32,anticipate:.78,inside:.33,setup:.09,passLook:125,wait:54,lineWeight:.46,gap:37},
  {name:'Wide entry',    look:21,anticipate:.50,inside:.25,setup:.20,passLook:175,wait:42,lineWeight:.24,gap:21},
].map(style=>Object.freeze(style)));
export function updateRivals(ai,state,settings,dt,track,oncoming=[]){
  const d=DIFFICULTIES[settings.difficulty];
  const base=6800*d.speed*CARS[settings.car].pace;
  // Everyone makes decisions from the same frame, not from half-updated cars.
  const snapshot=[state,...ai,...oncoming].filter(car=>!car.finished).map(car=>({
    source:car,x:car.x,distance:car.distance,speed:car.oncoming?-car.speed:car.speed,lateral:car.lateral||0
  }));
  for(const a of ai){
    if(a.finished) continue;
    tickContact(a,dt);
    const k=Math.min(track.length-1,Math.floor(a.distance/SEGMENT));
    const condition=conditionAt(settings,a.distance,track.length*SEGMENT);
    const snow=condition.weather===3, wet=condition.weather===1||snow||condition.strength>.3;
    const bend=track[k].curve;
    const style=RIVAL_STYLES[a.car]??RIVAL_STYLES[0];
    const look=Math.round(style.look*(snow?1.27:wet?1.12:1));
    const middle=track[Math.min(track.length-1,k+Math.floor(look*.57))].curve;
    const ahead=track[Math.min(track.length-1,k+look)].curve;
    const brakeBend=k<13||a.air||a.spinLeft?Math.abs(bend):Math.abs(bend)+
      Math.max(0,Math.abs(middle*.44+ahead*.56)-Math.abs(bend))*style.anticipate;
    const grid=(a.car-settings.car+CARS.length)%CARS.length-1;
    const surge=Math.sin(state.elapsed*.88+grid*1.83);
    // Keep the existing pace range; passing depends on space, not a speed bonus.
    const pull=clamp((state.distance-a.distance)/45000,-.05,.05);
    const challenge=[.014,.021,.024][settings.difficulty];
    const headroom=clamp((7300/base-1)/.14,.28,1);
    const pace=(a.pace-1+challenge)*headroom;
    const straightSpeed=base*(1+pace+surge*.066+pull);
    const bendCost=(snow?.072:.035)*(1+condition.strength*.45);
    const weatherCost=dynamicEnabled(settings)?1-(1-condition.grip)*.16:1;
    const freeSpeed=Math.min(7300,straightSpeed*(1-bendCost*Math.abs(bend))*weatherCost);
    let targetSpeed=Math.min(freeSpeed,straightSpeed*(1-bendCost*brakeBend));
    const entry=Math.sign(ahead)*Math.max(0,Math.abs(ahead)-Math.abs(bend));
    const lane=clamp(.48*Math.sin(a.distance/11900+grid*2.7)+bend*style.inside-entry*style.setup,
      -RIVAL_EDGE,RIVAL_EDGE);
    let desired=k<34?a.x:lane;
    a.passHold=Math.max(0,(a.passHold||0)-dt);
    if(k>=13&&!a.air&&!a.spinLeft){
      const traffic=snapshot.filter(b=>b.source!==a&&Math.abs(b.distance-a.distance)<3600);
      const lead=traffic.reduce((best,b)=>{
        const gap=b.distance-a.distance;
        const closing=Math.max(0,a.speed-b.speed,freeSpeed-b.speed);
        const look=clamp(820+style.passLook+closing*(wet?1.40:1.16),1000,3100);
        if(b.source.oncoming||gap<=0||gap>look||b.speed>=Math.max(a.speed,freeSpeed)-90||
          Math.abs(b.x-a.x)>RIVAL_CLEARANCE+.03)return best;
        return !best||gap<best.distance-a.distance?b:best;
      },null);
      const planned=a.passTarget==null?null:traffic.find(b=>
        !b.source.oncoming&&(b.source===state?-1:b.source.car)===a.passTarget);
      if(!planned||planned.distance-a.distance<-(wet?850:740)||
        planned.distance-a.distance>3000){
        a.passTarget=null;a.passHold=0;
      }
      const clear=(x,exclude)=>{
        for(const b of traffic){
          if(b===exclude)continue;
          const gap=b.distance-a.distance, rel=b.speed-a.speed;
          // Check both the lane entry and the space left as it closes.
          for(const t of [0,.45,.9]){
            const nextGap=gap+rel*t;
            if(nextGap<-(wet?790:680)||nextGap>(wet?1030:890))continue;
            const bx=clamp(b.x+b.lateral*Math.min(t,.42),-1.16,1.16);
            const ax=a.x+(x-a.x)*Math.min(1,t/.75);
            if(Math.abs(bx-x)<RIVAL_CLEARANCE||Math.abs(bx-ax)<RIVAL_CLEARANCE)return false;
          }
        }
        return true;
      };
      if(a.passHold&&planned){
        // Abort into a follow only before drawing level. Once alongside, keep
        // the lane and leave space rather than swerving across the other car.
        if(planned.distance-a.distance>950&&!clear(a.passLane,planned)){
          a.passTarget=null;a.passHold=0;
        }else{
          desired=a.passLane;
          if(planned.distance-a.distance<850)a.passHold=Math.max(a.passHold,dt+.03);
        }
      }
      if(!a.passHold&&lead){
        const ahead=lead.distance-a.distance;
        const options=[lead.x-.51,lead.x+.51].map(x=>clamp(x,-RIVAL_EDGE,RIVAL_EDGE));
        const score=x=>Math.abs(x-a.x)+Math.abs(x-lane)*style.lineWeight;
        const open=options.sort((x,y)=>score(x)-score(y)).find(x=>
          Math.abs(x-lead.x)>RIVAL_CLEARANCE&&clear(x,lead));
        if(open!==undefined&&ahead>CONTACT_LENGTH+45+style.wait){
          a.passTarget=lead.source===state?-1:lead.source.car;
          a.passLane=open;a.passHold=1.35;
          desired=open;
        }
      }
      if(lead&&Math.abs(lead.x-a.x)<RIVAL_CLEARANCE){
        const ahead=lead.distance-a.distance;
        // Lift early when changing lanes, and tuck in at a safe gap when blocked.
        // On wet roads the cushion is longer and the closing rate is lower.
        const cushion=(snow?1010:wet?830:710)+style.gap;
        const gapSpeed=lead.speed+(ahead-cushion)*(wet?.70:.86);
        targetSpeed=Math.min(targetSpeed,Math.max(0,gapSpeed));
      }
      const approaching=traffic.find(b=>b.source.oncoming&&b.distance-a.distance> -650&&
        b.distance-a.distance<Math.max(800,(a.speed-b.speed)*.88));
      if(approaching){
        desired=Math.max(desired,.37);
        if(approaching.distance-a.distance>0&&Math.abs(a.x-approaching.x)<.31){
          targetSpeed=Math.min(targetSpeed,base*.69);
        }
      }
      const alongside=traffic.filter(b=>Math.abs(b.distance-a.distance)<(wet?800:705));
      if(alongside.length){
        // Do not cross a car already beside us to return to the racing line.
        // Use the nearest available space when boxed between two cars.
        const choices=[clamp(desired,-RIVAL_EDGE,RIVAL_EDGE),clamp(a.x,-RIVAL_EDGE,RIVAL_EDGE)];
        for(const b of alongside)for(const side of [-1,1]){
          choices.push(clamp(b.x+side*RIVAL_CLEARANCE,-RIVAL_EDGE,RIVAL_EDGE));
        }
        const cost=x=>Math.abs(x-desired)+alongside.reduce((n,b)=>{
          const separation=Math.abs(b.x-x);
          const crosses=(b.x-a.x)*(b.x-x)<0;
          return n+(crosses?4:0)+Math.max(0,RIVAL_CLEARANCE-separation)*9;
        },0);
        desired=choices.reduce((best,x)=>cost(x)<cost(best)?x:best);
      }
    }else{
      a.passHold=0;a.passTarget=null;
    }
    const change=targetSpeed-a.speed;
    const brake=(targetSpeed<freeSpeed?(wet?1.05:1.28):.72)*(1-condition.strength*.12);
    a.speed+=clamp(change,-base*brake,base*.49)*Math.min(1,dt*(targetSpeed<freeSpeed?4:Math.abs(change)<base*.13?4:1));
    a.speed=clamp(a.speed-(a.spinLeft>0?base*.46*dt:0),0,7300);
    const wanted=clamp((desired-a.x)*(a.passHold?3.5:2.45),-1,1);
    a.turn=(a.turn||0)+(wanted-(a.turn||0))*(1-Math.exp(-dt*5));
    const rate=a.turn*(a.passHold?(wet?.81:.97):.72)*Math.min(1,a.speed/(base*.7));
    a.lateral=(a.lateral||0)+(rate-(a.lateral||0))*(1-Math.exp(-dt*6));
    const projected=a.x+(a.lateral*(a.spinLeft>0?.23:1)+a.bump)*dt;
    // Rivals stay on the racing line normally, but an impact can send them onto the verge.
    const edge=(a.skid>0||Math.abs(a.x)>.87)?1.16:.87;
    a.x=clamp(projected,-edge,edge);
    a.distance=Math.min(track.length*SEGMENT,a.distance+a.speed*dt);
    a.air=Math.max(0,(a.air||0)-dt);
    const lastItem=Math.max(k,a.itemsThrough??k);
    for(let j=lastItem+1;j<=Math.floor(a.distance/SEGMENT)&&j<track.length;j++){
      const item=track[j].item;
      if(item?.kind==='ramp'&&Math.abs(a.x-item.x)<.355)a.air=1.13;
    }
    a.itemsThrough=Math.max(lastItem,Math.floor(a.distance/SEGMENT));
    const u=a.air/1.13;
    a.jump=4*u*(1-u)*2.65;
    if(a.distance===track.length*SEGMENT){a.finished=true;a.time=state.elapsed;}
  }
}
const mass=car=>[1,.89,1.03,1.24,.94,1.01][car.car]??1;
const smoothContact=t=>t*t*(3-2*t);
export function contactView(car){
  const u=clamp(1-(car.spinLeft||0)/1.08,0,1);
  return (car.impactYaw||0)+(car.spinLeft>0?(car.spinDir||1)*Math.PI*2*smoothContact(u):0);
}
function tickContact(car,dt){
  car.impactYaw=(car.impactYaw||0)*Math.exp(-dt*5.7);
  car.skid=Math.max(0,(car.skid||0)-dt);
  car.spinLeft=Math.max(0,(car.spinLeft||0)-dt);
  car.bump=(car.bump||0)*Math.exp(-dt*4.9);
  car.impactPulse=(car.impactPulse||0)*Math.exp(-dt*7.5);
  car.rejoinGrace=Math.max(0,(car.rejoinGrace||0)-dt);
}
function armRecovery(car){
  if(car.crash||car.rejoinGrace>0)return;
  car.crash='settling';
  car.crashWait=Math.max(.56,car.spinLeft||0);
  car.recoverySteer=0;
  car.recoveryHold=0;
}
function rejoinClear(car,x,others){
  return !others.some(o=>!o.finished&&Math.abs(o.x-x)<.42&&
    o.distance>car.distance-615&&o.distance<car.distance+494);
}
function resumeCrash(s){
  s.crash=null;s.crashWait=0;s.rejoinGrace=1.05;
  s.turn=0;s.slide=0;s.lateral=0;s.bump=0;s.skid=0;s.impactYaw=0;s.spinLeft=0;s.impactPulse=0;
  s.event='rejoin';
  return s;
}
function recoverCrash(s,input,d,dt,track,others){
  s.elapsed+=dt;s.drifting=false;s.drafting=false;s.boosting=false;s.pad=0;
  s.gripWarning=0;s.tireSqueal=0;
  const traffic=s.crash==='traffic';
  if(s.crash==='settling'||traffic){
    s.crashWait=Math.max(0,s.crashWait-dt);
    s.speed=Math.max(0,s.speed-dt*8700);
    s.lateral*=Math.exp(-dt*5.2);
    s.x=clamp(s.x+(s.lateral+s.bump)*dt,-1.16,1.16);
    s.distance=Math.min(track.length*SEGMENT,s.distance+s.speed*dt*.65);
    const air=Math.max(0,s.air-dt), u=air/1.13;
    s.air=air;s.jump=4*u*(1-u)*2.65;
    s.itemsThrough=Math.max(s.itemsThrough||0,Math.floor(s.distance/SEGMENT));
    if(traffic){
      s.recoveryHold+=dt;
      if(s.crashWait>0)return s;
      const lanes=[.53,.76,.30,.05];
      const margin=x=>others.reduce((best,o)=>{
        if(o.finished)return best;
        const lead=o.distance-s.distance;
        const relative=(o.oncoming?-o.speed:o.speed)-1150;
        const t=relative===0?0:clamp(-lead/relative,0,.32);
        const separation=Math.hypot((lead+relative*t)/650,(o.x-x)/.43);
        return Math.min(best,separation);
      },Infinity);
      const safe=lanes.find(x=>margin(x)>1);
      // Give a tight pack a moment to move, without ever waiting on the
      // steering input or keeping the player stuck behind stopped traffic.
      if(safe===undefined&&s.recoveryHold<1.6)return s;
      s.x=safe??lanes.reduce((best,x)=>margin(x)>margin(best)?x:best);
      s.speed=1150;s.air=0;s.jump=0;
      return resumeCrash(s);
    }
    if(s.crashWait>0||s.air>0)return s;
    s.crash=d.auto?'auto':'steer';
    s.speed=0;s.turn=0;s.slide=0;s.lateral=0;s.bump=0;s.impactYaw=0;s.spinLeft=0;
  }
  if(s.crash==='auto'){
    s.recoveryHold+=dt;
    const candidates=[clamp(s.x,-.52,.52),0,-.52,.52,-.72,.72].sort((a,b)=>Math.abs(a-s.x)-Math.abs(b-s.x));
    let lane=candidates.find(x=>rejoinClear(s,x,others));
    if(lane===undefined&&s.recoveryHold>1.45){
      lane=candidates.slice().sort((a,b)=>{
        const clearance=x=>others.reduce((best,o)=>o.finished?best:Math.min(best,Math.hypot((o.distance-s.distance)/500,(o.x-x)/.31)),Infinity);
        return clearance(b)-clearance(a);
      })[0];
    }
    if(lane!==undefined){s.x=lane;return resumeCrash(s);}
    return s;
  }
  const steer=clamp(input.steer||0,-1,1);
  s.speed=0;
  const inLane=Math.abs(s.x)<=.82;
  const toward=inLane||s.x*steer<0;
  if(Math.abs(steer)>.14&&toward){
    s.recoverySteer+=Math.abs(steer)*dt;
    // At low speed, allow the wheel alone to inch the car back into the lane.
    if(!inLane||s.x*steer<0){
      const x=s.x+steer*1.1*dt;
      s.x=s.x*x<=0?0:clamp(x,-1.16,1.16);
    }
    s.turn=steer*.62;
    if(Math.abs(s.x)<=.82&&s.recoverySteer>=.22&&rejoinClear(s,s.x,others))return resumeCrash(s);
  }else{
    s.turn*=Math.exp(-dt*12);
    s.recoverySteer=0;
  }
  return s;
}
export function resolveContacts(player,rivals,contacts,finish,weather=0){
  const cars=[player,...rivals];
  let hit=0;
  const liveTraffic=new Set(rivals.filter(c=>c.oncoming).map(c=>String(c.trafficId)));
  for(const key of contacts){
    if(key.includes(':traffic:')&&!liveTraffic.has(key.split(':traffic:')[1]))contacts.delete(key);
  }
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    const a=cars[i],b=cars[j];
    if(a.oncoming)continue;
    const id=b.oncoming?i+':traffic:'+b.trafficId:i+':'+j;
    const dx=b.x-a.x,dz=b.distance-a.distance;
    const ax=Math.abs(dx),az=Math.abs(dz);
    const gap=Math.abs((b.jump||0)-(a.jump||0));
    if(a.finished||b.finished||a.rejoinGrace>0||b.rejoinGrace>0||ax>CONTACT_WIDTH*1.12||az>CONTACT_LENGTH*1.08||gap>1.24){contacts.delete(id);continue;}
    if(ax>=CONTACT_WIDTH||az>=CONTACT_LENGTH||gap>1.05)continue;
    if(b.oncoming){
      if(a.crash)continue;
      const dir=dx===0?(a.x>0?1:-1):-Math.sign(dx);
      if(!contacts.has(id)){
        contacts.add(id);
        const speed=a.speed, severity=clamp((speed+b.speed)/8500,.25,1.3);
        a.speed*=1-.48*severity;
        b.speed*=1-.33*severity;
        a.bump=clamp((a.bump||0)+dir*.94*severity,-1.6,1.6);
        b.bump=clamp((b.bump||0)-dir*.51*severity,-1.6,1.6);
        a.impactYaw=dir*.41*severity;b.impactYaw=-dir*.27*severity;
        a.impactPulse=Math.min(1,severity);b.impactPulse=severity*.56;
        a.skid=Math.max(a.skid||0,.25+severity*(weather===3?.67:.44));
        const spin=speed>2500&&severity>(weather===3?.68:.85);
        if(spin){
          a.spinLeft=1.08;a.spinDir=dir;a.skid=1.08;
        }
        if(i===0){
          if(spin||(severity>.46&&a.speed<1800)){
            armRecovery(a);
            a.crash='traffic';a.crashWait=1.10;
          }
          hit=Math.max(hit,a.crash||a.spinLeft>0?2:1);
        }
      }
      const push=CONTACT_WIDTH-ax+.005;
      const before=a.x;
      a.x=clamp(before+dir*push*.65,-1.16,1.16);
      const old=b.x;
      b.x=clamp(old-dir*(push-Math.abs(a.x-before)),-1.16,1.16);
      b.offset=clamp((b.offset||0)+b.x-old,-.54,.48);
      continue;
    }
    const side=ax/CONTACT_WIDTH>=az/CONTACT_LENGTH;
    const sideSign=Math.sign(dx)||((i+j)%2?1:-1);
    const closing=Math.max(0,(a.speed-b.speed)*(Math.sign(dz)||1));
    const across=Math.max(0,sideSign*((a.lateral||0)-(b.lateral||0)+(a.bump||0)-(b.bump||0)));
    if(!contacts.has(id)){
      contacts.add(id);
      if(a.crash||b.crash){
        // A recovering car still occupies space, but contact cannot restart recovery.
      }else if(side){
        const impact=clamp(across*.65+closing/8500,0,1.35);
        const dir=sideSign;
        // A gentle rub separates the bodies but no longer acts like a crash.
        // On heavier hits the lighter car moves farther; wet roads let the
        // resulting slide build more easily.
        const total=mass(a)+mass(b);
        for(const [car,other,sign] of [[a,b,-dir],[b,a,dir]]){
          const speed=car.speed,off=(other.distance-car.distance)/CONTACT_LENGTH;
          const weight=2*mass(other)/total;
          const force=impact*weight;
          car.bump=clamp((car.bump||0)+sign*(.033+force*.80),-1.6,1.6);
          if(impact<.065)continue;
          car.speed=speed*(1-Math.min(.23,force*.135));
          car.impactYaw=sign*(.08+force*.47)*(1+Math.abs(off)*.20);
          car.impactPulse=Math.max(car.impactPulse||0,clamp(force*.8,0,1));
          car.skid=Math.max(car.skid||0,force>.24?.15+force*(weather===3?.59:.39):0);
          if(force>(weather===3?.79:weather===1?.92:1.04)&&speed>3800&&!car.spinLeft){
            car.spinLeft=1.08;car.spinDir=sign;car.skid=1.08;
            car.speed*=.68;
          }
        }
        if(i===0){
          if(a.spinLeft>0)armRecovery(a);
          if(impact>=.065)hit=Math.max(hit,a.spinLeft>0?2:1);
        }
      }else if(closing>30){
        const rear=dz>=0?a:b,lead=dz>=0?b:a;
        const offset=dx*(rear===a?1:-1);
        const severity=clamp(closing/2950,0,1);
        const loss=Math.min(rear.speed,closing*(.46+.14*mass(lead)/(mass(rear)+mass(lead))));
        rear.speed-=loss;lead.speed=Math.min(7300,lead.speed+loss*.74*mass(rear)/mass(lead));
        rear.impactPulse=Math.max(rear.impactPulse||0,severity*.8);
        lead.impactPulse=Math.max(lead.impactPulse||0,severity*.55);
        rear.impactYaw=clamp(-offset*1.8*severity,-.42,.42);
        lead.impactYaw=clamp(offset*.95*severity,-.24,.24);
        rear.bump=clamp((rear.bump||0)-offset*2.7*severity,-1.3,1.3);
        lead.bump=clamp((lead.bump||0)+offset*1.25*severity,-1.3,1.3);
        if(closing>430)rear.skid=Math.max(rear.skid||0,clamp(closing/6800,.12,.58));
        if(closing>950&&Math.abs(offset)>.08)lead.skid=Math.max(lead.skid||0,severity*.37);
        if(i===0){
          if(rear===player&&closing>2900&&rear.skid>0)armRecovery(player);
          hit=Math.max(hit,player.crash?2:1);
        }
      }
    }
    // Separate touching bodies without repeatedly applying an impact. At a
    // verge, give any displacement the pinned car can't take to the other.
    if(a.crash&&a.crash!=='settling'){
      if(side)b.x=clamp(a.x+sideSign*(CONTACT_WIDTH+.004),-1.16,1.16);
      else b.distance=clamp(a.distance+(Math.sign(dz)||1)*(CONTACT_LENGTH+2),0,finish);
      continue;
    }
    if(side){
      const push=CONTACT_WIDTH-ax+.004;
      const x0=a.x,x1=b.x;
      a.x=clamp(x0-sideSign*push*.5,-1.16,1.16);
      b.x=clamp(x1+sideSign*(push-Math.abs(a.x-x0)),-1.16,1.16);
      a.x=clamp(x0-sideSign*(push-Math.abs(b.x-x1)),-1.16,1.16);
    }else{
      const rear=dz>=0?a:b,lead=dz>=0?b:a;
      const push=CONTACT_LENGTH-az+2;
      const old=rear.distance;
      rear.distance=Math.max(0,old-push*.62);
      const oldLead=lead.distance;
      lead.distance=Math.min(finish,oldLead+push-(old-rear.distance));
      rear.distance=Math.max(0,old-push+(lead.distance-oldLead));
    }
  }
  return hit;
}
export function raceOrder(ai,s,car){
  return [...ai,{car,distance:s.distance,time:s.elapsed}].sort((a,b)=>
    b.distance-a.distance||(a.time??Infinity)-(b.time??Infinity)).map(a=>a.car);
}
export function nextRound(cup,order){
  const scores=cup.scores.map((n,id)=>n+POINTS[order.indexOf(id)]);
  const standing=order.slice().sort((a,b)=>scores[b]-scores[a]);
  return {...cup,round:cup.round+1,scores,standing};
}
