import {SEGMENT,clamp} from './data.js';

// Keep entries outside the widest camera's actor window (19,500 units) and
// exits beyond the Overhead proximity indicators (6,800 units).
const SPAWN_AHEAD=SEGMENT*150;
const RETIRE_BEHIND=SEGMENT*48;
const FIRST_TRIGGER=SEGMENT*95;
const END_BUFFER=SEGMENT*9;
const MAX_ACTIVE=3;

function pattern(stage,sequence){
  // Stateless integer hash: identical inputs yield the same schedule, even
  // if a car is skipped at the finish or during a catch-up step.
  let n=Math.imul(stage+1, 0x9e3779b1)^Math.imul(sequence+1, 0x85ebca77);
  n=Math.imul(n^(n>>>16), 0x7feb352d);
  return (n^(n>>>15))>>>0;
}

export function createTraffic(track,stage=0){
  return {
    active:[],sequence:0,nextAt:FIRST_TRIGGER,
    finish:track.length*SEGMENT,stage:Math.max(0,Number(stage)|0),
  };
}

function position(car,track){
  const index=Math.max(0,Math.min(track.length-1,Math.floor(car.distance/SEGMENT)));
  const curve=track[index]?.curve||0;
  // A car follows the opposite lane through the bend, without changing lanes.
  car.x=clamp(-.53+Math.sin(car.distance/5100+car.phase)*.045+curve*.016+(car.offset||0),-1.13,0);
  car.turn=-curve*.16;
}

export function updateTraffic(traffic,player,dt,track){
  const active=traffic.active;
  if(!Number.isFinite(dt)||dt<=0||!Number.isFinite(player.distance))return active;

  for(let i=active.length-1;i>=0;i--){
    const car=active[i];
    car.impactYaw=(car.impactYaw||0)*Math.exp(-3.3*dt);
    car.bump=(car.bump||0)*Math.exp(-4.2*dt);
    car.offset=clamp((car.offset||0)*Math.exp(-1.6*dt)+car.bump*dt,-.54,.48);
    car.speed+=(car.cruise-car.speed)*(1-Math.exp(-.68*dt));
    car.distance-=car.speed*dt;
    if(car.distance<=0||car.distance<player.distance-RETIRE_BEHIND){
      active.splice(i,1);
    }else position(car,track);
  }

  let spawned=false;
  while(traffic.nextAt<traffic.finish&&player.distance>=traffic.nextAt){
    const sequence=traffic.sequence++;
    const seed=pattern(traffic.stage,sequence);
    traffic.nextAt+=SEGMENT*(100+seed%53);
    const distance=player.distance+SPAWN_AHEAD;
    if(spawned||active.length>=MAX_ACTIVE||distance>=traffic.finish-END_BUFFER)continue;
    const car={
      car:(seed>>>7)%6,
      trafficId:'oncoming:'+traffic.stage+':'+sequence,
      oncoming:true,
      distance,
      speed:2050+((seed>>>12)%850),
      cruise:2050+((seed>>>12)%850),
      phase:((seed>>>16)%360)*Math.PI/180,
    };
    position(car,track);
    active.push(car);
    spawned=true;
  }

  return active;
}
