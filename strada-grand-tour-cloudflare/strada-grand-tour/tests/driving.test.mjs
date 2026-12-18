import test from 'node:test';
import assert from 'node:assert/strict';
import {CARS,STAGES,WEATHER,DIFFICULTIES,SEGMENT,buildTrack,cornerNote,startDriver,stepPhysics,resolveContacts} from '../web/data.js';
import {gamepadInput} from '../web/controls.js';

test('pace notes show sustained turns early and recommend earlier braking on wet roads',()=>{
  const course=Array.from({length:110},()=>({curve:1}));
  assert.deepEqual(cornerNote(course,0,5500,0),{direction:'RIGHT',tight:true,brake:false});
  assert.deepEqual(cornerNote(course,0,5500,1),{direction:'RIGHT',tight:true,brake:true});
  assert.deepEqual(cornerNote(course.map(()=>({curve:-.70})),0,4800,0),
    {direction:'LEFT',tight:false,brake:false});
  assert.equal(cornerNote(course,0,1000,1),null);
  assert.equal(cornerNote(course,100*SEGMENT,6500,1),null);
  assert.equal(cornerNote(course.map((_,i)=>({curve:i%2?1:-1})),0,6500,1),null);
});

test('gentle rubbing separates cars without scrubbing speed or triggering recovery',()=>{
  const a={...startDriver(0),distance:12000,speed:5500};
  const b={...startDriver(.28),distance:12008,speed:5500};
  const contacts=new Set();
  assert.equal(resolveContacts(a,[b],contacts,99000,1),0);
  assert.equal(a.speed,5500); assert.equal(b.speed,5500);
  assert.ok(b.x-a.x>.307);
  assert.ok(!a.crash&&!a.spinLeft);
});

test('a sideswipe moves a lightweight rival more than a heavy car',()=>{
  const a={...startDriver(0),car:3,distance:12000,speed:5200,lateral:.64};
  const b={...startDriver(.29),car:1,distance:12002,speed:5100,lateral:-.06};
  assert.equal(resolveContacts(a,[b],new Set(),99000,0),1);
  assert.ok(b.bump>-a.bump);
  assert.ok(a.speed<5200&&b.speed<5100);
  assert.ok(!a.spinLeft&&!a.crash);
});

test('an offset rear hit slows the following car and gives the leading car a physical push',()=>{
  const a={...startDriver(0),distance:12000,speed:5300};
  const b={...startDriver(.13),distance:12430,speed:4000};
  const contacts=new Set();
  assert.equal(resolveContacts(a,[b],contacts,99000,0),1);
  assert.ok(a.speed<5300&&b.speed>4000);
  assert.ok(a.speed+b.speed<=9300);
  assert.ok(a.bump<0&&b.bump>0);
  assert.ok(!a.crash&&!a.spinLeft);
  const speeds=[a.speed,b.speed];b.distance=a.distance+435;
  assert.equal(resolveContacts(a,[b],contacts,99000,0),0);
  assert.deepEqual([a.speed,b.speed],speeds);
});

test('steering responds in both directions and braking beats throttle on a wet bend',()=>{
  const settings={difficulty:2,car:0,weather:1};
  const track=Array.from({length:90},()=>({curve:.88}));
  const state={...startDriver(),speed:5500};
  const step=(input)=>{
    let s=state;
    for(let i=0;i<20;i++)s=stepPhysics(s,input,settings,1/60,track);
    return s;
  };
  const neutral=step({gas:true}),right=step({gas:true,steer:1}),left=step({gas:true,steer:-1});
  assert.ok(right.x>neutral.x&&neutral.x>left.x);
  const brake=step({brake:true,gas:true,boost:true,steer:1});
  assert.ok(brake.speed<state.speed&&!brake.boosting);
});

test('standard gamepad maps triggers, stick, D-pad and face buttons with a neutral dead zone',()=>{
  const pad={connected:true,mapping:'standard',axes:[.09],buttons:[]};
  assert.deepEqual(gamepadInput(pad),{steer:0,gas:false,brake:false,boost:false,drift:false});
  pad.axes[0]=-.58;pad.buttons[7]={value:.5};pad.buttons[6]={value:.6};
  pad.buttons[0]={pressed:true};pad.buttons[2]={pressed:true};
  const active=gamepadInput(pad);
  assert.ok(Math.abs(active.steer+.5)<1e-10);
  assert.ok(active.gas&&active.brake&&active.boost&&active.drift);
  pad.buttons[15]={pressed:true};assert.equal(gamepadInput(pad).steer,1);
  assert.equal(gamepadInput({...pad,mapping:''}),null);
});

test('gas, brake precedence and steering work across all 360 car/track/weather/difficulty combinations',()=>{
  let checked=0;
  for(const stage of STAGES.keys()){
    const track=buildTrack(stage);
    const bend=track.findIndex((s,i)=>i>100&&Math.abs(s.curve)>.60);
    assert.ok(bend>=0);
    for(const car of CARS.keys())for(const weather of WEATHER.keys())for(const difficulty of DIFFICULTIES.keys()){
      const settings={car,stage,weather,difficulty};
      const ready={...startDriver(),distance:bend*SEGMENT,speed:3900,charge:100};
      const drive=input=>{
        let s=ready;
        for(let i=0;i<10;i++)s=stepPhysics(s,input,settings,1/60,track);
        return s;
      };
      const gas=drive({gas:true}),brake=drive({gas:true,brake:true,boost:true});
      const label=JSON.stringify(settings);
      assert.ok(gas.speed>ready.speed&&brake.speed<ready.speed&&!brake.boosting,label);
      assert.ok(drive({steer:-1}).x<drive({steer:1}).x,label);
      checked++;
    }
  }
  assert.equal(checked,360);
});
