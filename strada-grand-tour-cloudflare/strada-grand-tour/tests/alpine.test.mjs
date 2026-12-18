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
  assert.ok(coast.speed<4500&&traffic.speed<2600&&coast.spinLeft>0&&coast.crash==='settling');
  assert.ok(traffic.offset!==0);
  assert.equal(resolveContacts(coast,[traffic],contacts,track.length*SEGMENT,3),0);
  assert.deepEqual(raceOrder([],coast,0),[0]);
});
