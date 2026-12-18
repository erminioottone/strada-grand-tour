import test from 'node:test';
import assert from 'node:assert/strict';
import {STAGES,SEGMENT,buildTrack,startDriver,stepPhysics,resolveContacts,cornerNote,raceOrder} from '../web/data.js';

test('Dolomite Switchbacks is longer than Mountain Pass and has more tight sections',()=>{
  const mountain=buildTrack(3),high=buildTrack(4);
  assert.ok(high.length>mountain.length*1.25);
  const tight=t=>t.filter(s=>Math.abs(s.curve)>1.1).length;
  assert.ok(tight(high)>tight(mountain));
  assert.equal(high.length*SEGMENT,STAGES[4].segments*SEGMENT);
});
test('snow reduces braking performance and asks for earlier braking than rain',()=>{
  const track=buildTrack(4), index=track.findIndex((s,i)=>i>100&&Math.abs(s.curve)>.90);
  const start={...startDriver(),speed:5300,distance:index*SEGMENT};
  const brake=weather=>{
    let s=start;
    for(let i=0;i<30;i++)s=stepPhysics(s,{brake:true},{car:0,stage:4,difficulty:2,weather},1/60,track);
    return s;
  };
  assert.ok(brake(3).speed>brake(1).speed&&brake(1).speed>brake(0).speed);
  const curve=Array.from({length:140},()=>({curve:.88}));
  assert.equal(cornerNote(curve,3100,5300,1).brake,false);
  assert.equal(cornerNote(curve,3100,5300,3).brake,true);
});
test('oncoming traffic never creates a slipstream and a late impact is not scored as a pass',()=>{
  const track=buildTrack(4), state={...startDriver(-.50),distance:43000,speed:5950};
  const traffic={car:3,oncoming:true,trafficId:'test',speed:2600,x:-.49,distance:44400};
  const coast=stepPhysics(state,{gas:true},{car:0,stage:4,difficulty:2,weather:3},1/60,track,[traffic]);
  assert.equal(coast.drafting,false);
  traffic.distance=coast.distance+95;
  const contacts=new Set();
  assert.equal(resolveContacts(coast,[traffic],contacts,track.length*SEGMENT,3),2);
  assert.ok(coast.speed<4500&&traffic.speed<2600&&coast.spinLeft>0&&coast.crash==='traffic');
  assert.ok(traffic.offset!==0);
  assert.equal(resolveContacts(coast,[traffic],contacts,track.length*SEGMENT,3),0);
  assert.deepEqual(raceOrder([],coast,0),[0]);
});

test('traffic crashes rejoin in one to two seconds without input across tracks, weather, cars and difficulties',()=>{
  let checked=0;
  for(const stage of STAGES.keys())for(let weather=0;weather<4;weather++)
  for(let difficulty=0;difficulty<3;difficulty++)for(let car=0;car<6;car++){
    const settings={stage,weather,difficulty,car}, track=buildTrack(stage);
    const start={...startDriver(-.50),distance:43000,speed:5950,elapsed:20,stars:3};
    const traffic={car:3,oncoming:true,trafficId:'test',speed:2600,x:-.49,distance:43100};
    const contacts=new Set(), others=[traffic];
    assert.equal(resolveContacts(start,others,contacts,track.length*SEGMENT,weather),2);
    assert.equal(start.crash,'traffic');
    let s=start;
    let frames=0;
    while(s.crash&&frames++<130){
      traffic.distance-=traffic.speed/60;
      s=stepPhysics(s,{},settings,1/60,track,others);
      resolveContacts(s,others,contacts,track.length*SEGMENT,weather);
    }
    assert.ok(!s.crash&&s.elapsed>=21&&s.elapsed<=22,JSON.stringify({settings,crash:s.crash,time:s.elapsed}));
    assert.ok(s.x>0&&s.speed>0&&s.rejoinGrace>0&&s.stars===3);
    const after=stepPhysics(s,{gas:true},settings,1/60,track,others);
    assert.ok(after.distance>s.distance&&after.speed>s.speed);
    checked++;
  }
  assert.equal(checked,360);
});

test('blocked lanes do not strand a driver after a traffic crash',()=>{
  const stage=4,track=buildTrack(stage),weather=3;
  const player={...startDriver(-.5),distance:55000,speed:5300,elapsed:14};
  const traffic={car:3,oncoming:true,trafficId:'test',x:-.5,distance:player.distance+30,speed:2530};
  const contacts=new Set();
  assert.equal(resolveContacts(player,[traffic],contacts,track.length*SEGMENT,weather),2);
  let s=player, frames=0;
  while(s.crash&&frames++<130){
    const parked=[.06,.31,.54,.75].map((x,car)=>({x,car,distance:s.distance+100,speed:0}));
    s=stepPhysics(s,{}, {stage,weather,car:0,difficulty:2},1/60,track,[...parked,traffic]);
    resolveContacts(s,[...parked,traffic],contacts,track.length*SEGMENT,weather);
  }
  assert.equal(s.crash,null);
  assert.ok(s.elapsed>=15.58&&s.elapsed<=16);
  assert.ok(s.rejoinGrace>0);
});

test('cockpit traffic uses a single camera origin for close glancing angles',async()=>{
  const {cockpitCarPoint}=await import('../web/cars.js');
  const focal=620;
  for(const depth of [2.8,4,9,38])for(const offset of [-.79,.22,.71]){
    const ray={x:offset,y:.28};
    for(const z of [-2,-1,.3,1.9]){
      const [x,y]=cockpitCarPoint(.65,-1.2,z,depth,ray);
      const scale=focal/depth;
      assert.ok(Math.abs((x*scale+ray.x*focal)-focal*(ray.x*depth+.65)/(depth+z))<1e-8);
      assert.ok(Math.abs((y*scale+ray.y*focal)-focal*(ray.y*depth-1.2)/(depth+z))<1e-8);
    }
  }
});
