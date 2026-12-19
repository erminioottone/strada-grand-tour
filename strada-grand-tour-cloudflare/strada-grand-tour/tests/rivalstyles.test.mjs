import test from 'node:test';
import assert from 'node:assert/strict';
import {SEGMENT,CARS,RIVAL_STYLES,DIFFICULTIES,startDriver,updateRivals} from '../web/data.js';

const makeTrack=curve=>Array.from({length:300},(_,i)=>({curve:curve(i)}));
const start=(car,speed=5400)=>({...startDriver(.1),car,pace:1,distance:120*SEGMENT,speed});
const player={...startDriver(-.2),distance:48500,speed:5400,elapsed:0};
const cfg=car=>({car:(car+CARS.length-1)%CARS.length,difficulty:2,weather:0});

test('each driver makes a distinct, immutable rival style available',()=>{
  assert.equal(RIVAL_STYLES.length,CARS.length);
  assert.equal(new Set(RIVAL_STYLES.map(style=>style.name)).size,CARS.length);
  assert.ok(RIVAL_STYLES.every(Object.isFrozen));
});

test('a late braker keeps the same target before a distant turn while an early braker lifts',()=>{
  const flat=makeTrack(()=>0),future=makeTrack(i=>i>=142?1.24:0);
  function accel(car,track,weather){
    const a=start(car,6300);
    updateRivals([a],player,{...cfg(car),weather},1/60,track);
    return a.speed;
  }
  for(const weather of [0,1,3]){
    assert.equal(accel(2,flat,weather),accel(2,future,weather));
    assert.ok(accel(4,future,weather)<accel(4,flat,weather));
  }
});

test('styles change lines but never add straight-line speed',()=>{
  const flat=makeTrack(()=>0), bend=makeTrack(()=>1.16);
  const inward=RIVAL_STYLES.map((_,car)=>{
    const settings=cfg(car),a=start(car),b={...start(car),distance:190*SEGMENT};
    const base=6800*DIFFICULTIES[settings.difficulty].speed*CARS[settings.car].pace;
    // The scenario sets grid phase and elapsed to zero. This is the old
    // difficulty/rubber-band target, and no new profile may exceed it.
    const expected=Math.min(7300,base*(1+.024*Math.max(.28,Math.min(1,(7300/base-1)/.14))+.05));
    a.speed=Math.min(expected,7300);
    updateRivals([a],player,settings,1/60,flat);
    assert.ok(a.speed<=expected+1e-8);
    const straight={...b};
    updateRivals([b],player,settings,.1,bend);
    updateRivals([straight],player,settings,.1,flat);
    return b.lateral-straight.lateral;
  });
  assert.ok(inward[4]>inward[3]);
  assert.ok(new Set(inward.map(value=>value.toFixed(7))).size>=5);
});
