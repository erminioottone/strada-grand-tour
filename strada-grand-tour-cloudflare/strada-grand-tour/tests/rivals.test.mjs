import test from 'node:test';
import assert from 'node:assert/strict';
import {DIFFICULTIES,CARS,STAGES,WEATHER,SEGMENT,buildTrack,startDriver,createRivals,updateRivals,resolveContacts} from '../web/data.js';

const track=buildTrack(3), start=29000, dt=1/60;
const rival=(i,x,gap,speed)=>({...createRivals(0)[i],x,distance:start+gap,speed});
const driver=(x,gap,speed)=>({...startDriver(x),distance:start+gap,speed,elapsed:12});
function run(pack,player,weather,frames){
  const init=pack[0].distance;
  const contacts=new Set();
  let impacts=0, closest=Infinity, passLane, completed=false;
  for(let i=0;i<frames;i++){
    player.elapsed+=dt;
    player.distance+=player.speed*dt;
    updateRivals(pack,player,{car:0,difficulty:1,weather},dt,track);
    const a=pack[0], gap=player.distance-a.distance;
    closest=Math.min(closest,gap);
    if(a.passHold&&a.passTarget===-1&&!completed){
      if(passLane!==undefined&&!completed)assert.equal(a.passLane,passLane);
      passLane=a.passLane;
    }
    if(passLane!==undefined&&gap< -850)completed=true;
    impacts+=resolveContacts(player,pack,contacts,track.length*SEGMENT,weather);
  }
  return {impacts,closest,passLane,completed,progress:pack[0].distance-init};
}
test('rival completes a clean pass on either side while giving the player room',()=>{
  for(const weather of [0,1,2])for(const side of [-1,1]){
    const chaser=rival(0,0,0,5700);
    const blocker={...rival(1,side*.54,380,5600),air:2};
    const result=run([chaser,blocker],driver(0,1550,4100),weather,190);
    assert.ok(result.completed&&result.passLane*side<0,JSON.stringify({weather,side,...result}));
    assert.equal(result.impacts,0);
  }
});
test('boxed-in chaser brakes instead of rear-ending the player, with more room in rain',()=>{
  const results=[0,1].map(weather=>{
    const a=rival(0,0,0,5700);
    const sides=[-1,1].map((s,i)=>({...rival(i+1,s*.49,100,5700),air:2}));
    return run([a,...sides],driver(0,1150,4000),weather,34);
  });
  assert.ok(results.every(r=>r.passLane===undefined&&r.impacts===0&&r.closest>452),JSON.stringify(results));
  assert.ok(results[1].closest>results[0].closest,JSON.stringify(results));
});
test('rivals do not squeeze the player out when already alongside',()=>{
  for(const side of [-1,1]){
    const chaser=rival(0,side*.35,0,5400);
    const player=driver(0,-100,5650);
    for(let i=0;i<82;i++){
      player.elapsed+=dt;player.distance+=player.speed*dt;
      updateRivals([chaser],player,{car:0,difficulty:1,weather:1},dt,track);
      if(Math.abs(player.distance-chaser.distance)<452)assert.ok(chaser.x*side>.312);
    }
  }
});
test('rival decisions do not depend on the update order',()=>{
  const a=[rival(0,0,0,5700),rival(1,-.49,400,5650),rival(2,.53,800,5500)];
  const b=structuredClone(a).reverse(), player=driver(0,1400,4100);
  updateRivals(a,player,{car:0,difficulty:1,weather:1},dt,track);
  updateRivals(b,player,{car:0,difficulty:1,weather:1},dt,track);
  assert.deepEqual(a,b.reverse());
});
test('all rival packs finish full-length races across every stage, weather, difficulty and car',()=>{
  const tracks=STAGES.map((_,i)=>buildTrack(i));
  for(const [stage,course] of tracks.entries())for(const weather of WEATHER.keys())
  for(const difficulty of DIFFICULTIES.keys())for(const car of CARS.keys()){
    const pack=createRivals(car), player=driver(0,0,4800), contacts=new Set();
    const finish=course.length*SEGMENT, step=1/18;
    for(let tick=0;tick<2600&&!pack.every(a=>a.finished);tick++){
      player.elapsed+=step;
      player.distance=Math.min(finish,player.distance+player.speed*step);
      player.finished=player.distance===finish;
      updateRivals(pack,player,{car,difficulty,weather},step,course);
      resolveContacts(player,pack,contacts,finish,weather);
    }
    assert.ok(pack.every(a=>a.finished&&a.speed<=7300&&Number.isFinite(a.x)),
      'pack did not finish: '+[stage,weather,difficulty,car]);
  }
});
