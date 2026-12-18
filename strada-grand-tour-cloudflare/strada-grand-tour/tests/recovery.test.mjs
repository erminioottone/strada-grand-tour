import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrack,startDriver,stepPhysics,resolveContacts} from '../web/data.js';
import {drawCar} from '../web/cars.js';
import {controls} from '../web/controls.js';

test('wheel geometry is browser-safe through a full spin, for all six drivers',()=>{
  let count=0;
  const gradient={addColorStop(){}};
  const painter=new Proxy({
    ellipse(x,y,rx,ry,...rest){
      assert.ok([x,y,rx,ry,...rest].every(Number.isFinite));
      assert.ok(rx>=0&&ry>=0);count++;
    },
    createLinearGradient:()=>gradient,createRadialGradient:()=>gradient
  },{get:(o,k)=>k in o?o[k]:()=>{}});
  for(let car=0;car<6;car++)for(let turn=0;turn<32;turn++)for(const direction of [-1,1]){
    drawCar(painter,{x:400,y:260,depth:9,focal:480,car,headingImpact:direction*turn*Math.PI/16,speed:3600,clock:1});
  }
  assert.ok(count>1000);
});

test('hard rain impacts use Explorer automatic recovery and require steering in manual modes',()=>{
  const track=buildTrack(3);
  for(let difficulty=0;difficulty<3;difficulty++){
    const settings={car:0,stage:3,difficulty,weather:1};
    let car={...startDriver(.79),distance:52000,speed:6500,lateral:1.75};
    const rival={...startDriver(1.04),distance:52006,speed:4350,lateral:-.95};
    assert.equal(resolveContacts(car,[rival],new Set(),track.length*200),2);
    assert.equal(car.crash,'settling');
    const ticks=(input,count)=>{for(let i=0;i<count;i++)car=stepPhysics(car,input,settings,1/60,track);};
    ticks({},90);
    if(difficulty===0){
      assert.equal(car.crash,null);assert.ok(car.speed>0);
    }else{
      const distance=car.distance;
      assert.equal(car.crash,'steer');
      ticks({gas:true},30);assert.equal(car.distance,distance);assert.equal(car.speed,0);
      ticks({steer:-Math.sign(car.x)||-1},60);
      assert.equal(car.crash,null);assert.ok(Math.abs(car.x)<=.82);
      ticks({gas:true},20);assert.ok(car.distance>distance&&car.speed>0);
    }
  }
});

test('AZERTY takes labeled W as throttle and releases it by physical key ID',()=>{
  const handlers={};
  const saved=[globalThis.window,globalThis.document];
  try{
    globalThis.window={addEventListener:(name,fn)=>handlers[name]=fn};
    const el={style:{},querySelector:()=>el,setAttribute(){},addEventListener(){}};
    globalThis.document={getElementById:()=>el};
    const ctl=controls({active:()=>true,pause(){},close(){},changeCamera(){}});
    handlers.keydown({key:'w',code:'KeyZ',preventDefault(){}});
    assert.equal(ctl.read().gas,true);
    handlers.keyup({key:'W',code:'KeyZ'});
    assert.equal(ctl.read().gas,false);
    handlers.keydown({key:'z',code:'KeyW',preventDefault(){}});
    assert.equal(ctl.read().gas,false);
  }finally{[globalThis.window,globalThis.document]=saved;}
});
