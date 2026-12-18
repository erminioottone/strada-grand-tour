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
  {name:'Florence → Brescia',short:'Mountain Pass',desc:'Climb the switchbacks and race for the cup.',segments:2100,curve:1.4,hills:17,seed:16,ground:'#58954f',target:118}
];
export const DIFFICULTIES = [
  {name:'Explorer',help:'Auto gas and steering help. Just steer and boost!',speed:.77,assist:1.9,grip:1.2,auto:true},
  {name:'Touring',help:'Hold gas to go. A little steering help on the bends.',speed:.91,assist:.44,grip:1,auto:false},
  {name:'Racer',help:'Full speed and manual steering. Brake before tight turns.',speed:1,assist:0,grip:.91,auto:false}
];
export const WEATHER = [{name:'Sunshine',icon:'sun',grip:1},{name:'Rain',icon:'rain',grip:.82},{name:'Sunset',icon:'dusk',grip:1}];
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
    const curve=(Math.sin((i+s.seed*20)/65)*.78+Math.sin(i/26)*.35)*s.curve*envelope;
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
export function startDriver(x=0){
  return {x,distance:0,speed:0,elapsed:0,maxSpeed:0,offroad:0,turn:0,slide:0,charge:50,
    air:0,jump:0,pad:0,stars:0,jumps:0,driftTime:0,boosting:false,boostTime:0,drafting:false};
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
  const d=DIFFICULTIES[settings.difficulty],c=CARS[settings.car],weather=WEATHER[settings.weather];
  const max=6800*d.speed*c.pace;
  const idx=Math.min(track.length-1,Math.floor(state.distance/SEGMENT));
  const curve=track[idx].curve;
  const s={...startDriver(),...state};
  s.event=null;
  const offroad=Math.abs(s.x)>1 && !s.air;
  const gas=input.gas||(d.auto&&!input.brake);
  const target=clamp(input.steer||0,-1,1);
  const drift=input.drift&&Math.abs(target)>.15&&s.speed>.38*max&&!s.air&&!offroad;
  const draft=others.some(o=>o.distance>s.distance+380&&o.distance<s.distance+3600&&Math.abs(o.x-s.x)<.26);
  s.turn+=(target-s.turn)*(1-Math.exp(-dt*(drift?7:13)));
  s.slide+=((drift?target:0)-s.slide)*(1-Math.exp(-dt*5.5));
  s.drafting=draft&&s.speed>max*.5&&!offroad;
  s.drifting=!!drift;
  s.pad=Math.max(0,s.pad-dt);
  const manual=input.boost&&s.charge>(s.boosting?0:3)&&!input.brake;
  s.boosting=!!((manual||s.pad>0)&&!input.brake);
  if(manual&&!s.pad) s.charge=Math.max(0,s.charge-32*dt);
  if(!s.boosting) s.charge=Math.min(100,s.charge+c.charge*dt*((drift?(settings.car===5?42:32):0)+(s.drafting?16:0)));
  const limit=Math.min(d.auto?6800:7300,max*(s.boosting?1.32:s.drafting?1.065:1));
  let acceleration=(gas?.51:-.17)+(s.boosting?.76:0)-(input.brake?1.15:0)-(drift?.11:0);
  if(s.speed>limit) acceleration=Math.min(acceleration,-.54);
  if(offroad){
    const rough=settings.car===3?.24:.4;
    acceleration=Math.min(acceleration,s.speed>max*(.85-rough*.6)?-rough:.08);
    s.offroad+=dt;
  }
  s.speed=clamp(s.speed+acceleration*max*dt,0,Math.max(limit,s.speed));
  const ratio=s.speed/max;
  const traction=c.grip*weather.grip*d.grip;
  const steer=(s.turn+.23*s.slide)*1.58*(.22+.78*ratio)*traction;
  const outward=curve*ratio*ratio*.62/(weather.grip*d.grip);
  s.x+=(steer-outward)*dt*(s.air?.38:1);
  if(d.assist) s.x-=s.x*Math.min(.92,d.assist*dt)*(Math.abs(target)<.1?1:.12);
  s.x=clamp(s.x,-1.16,1.16);
  s.distance=Math.min(track.length*SEGMENT,s.distance+s.speed*dt);
  s.elapsed+=dt;
  s.maxSpeed=Math.max(s.maxSpeed,s.speed);
  if(drift) s.driftTime+=dt;
  if(s.boosting) s.boostTime+=dt;
  s.air=Math.max(0,s.air-dt);
  for(let i=idx+1;i<=Math.floor(s.distance/SEGMENT)&&i<track.length;i++){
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
  const u=s.air/1.13;
  s.jump=4*u*(1-u)*2.65;
  if(state.air>0&&s.air===0){
    s.charge=Math.min(100,s.charge+15); s.pad=.58; s.event='land';
  }
  return s;
}
export function updateRivals(ai,state,settings,dt,track){
  const d=DIFFICULTIES[settings.difficulty];
  const base=6800*d.speed*CARS[settings.car].pace;
  for(const [i,a] of ai.entries()){
    if(a.finished) continue;
    const k=Math.min(track.length-1,Math.floor(a.distance/SEGMENT));
    const bend=track[k].curve;
    const surge=Math.sin(state.elapsed*.88+i*1.83);
    // A small tow for the back of the pack keeps several cars in view.
    const pull=clamp((state.distance-a.distance)/45000,-.05,.05);
    const challenge=[.014,.021,.024][settings.difficulty];
    const headroom=clamp((7300/base-1)/.14,.28,1);
    const pace=(a.pace-1+challenge)*headroom;
    const speed=Math.min(7300,base*(1+pace+surge*.066+pull)*(1-.035*Math.abs(bend)));
    a.speed=Math.min(a.speed+.49*base*dt,speed);
    const lane=.55*Math.sin(a.distance/10100+i*2.7)+bend*.17;
    let desired=k<34?a.x:lane;
    for(const b of [...ai,state]){
      if(a===b||Math.abs(b.distance-a.distance)>1100)continue;
      if(Math.abs(b.x-a.x)<.39) desired=b.x+(a.x<b.x?-.44:.44);
    }
    a.turn=clamp((desired-a.x)*2.3,-1,1);
    a.x=clamp(a.x+a.turn*dt*.69,-.87,.87);
    a.distance=Math.min(track.length*SEGMENT,a.distance+a.speed*dt);
    a.air=Math.max(0,(a.air||0)-dt);
    for(let j=k+1;j<=Math.floor(a.distance/SEGMENT)&&j<track.length;j++){
      const item=track[j].item;
      if(item?.kind==='ramp'&&Math.abs(a.x-item.x)<.355)a.air=1.13;
    }
    const u=a.air/1.13;
    a.jump=4*u*(1-u)*2.65;
    if(a.distance===track.length*SEGMENT){a.finished=true;a.time=state.elapsed;}
  }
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
