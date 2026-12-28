import test from 'node:test';
import assert from 'node:assert/strict';
import {CARS,STAGES,WEATHER,DIFFICULTIES,SEGMENT,POINTS,buildTrack,startDriver,stepPhysics,createRivals,updateRivals} from '../web/data.js';
import {conditionAt,conditionLabel,dynamicEnabled,surfaceAt} from '../web/conditions.js';
import {driverTuning,setupSuffix} from '../web/tuning.js';
import {ghostKey} from '../web/ghost.js';
import {startTour,normalizeTour,loadTour,saveTour,TOUR_STORAGE,LEGACY_TOUR_STORAGE,tourOptions,finishLeg,tourMedal,readTrophies,awardTrophy} from '../web/tour.js';

const settings={car:0,stage:0,weather:0,difficulty:1,mode:1,tyres:0,suspension:0,dynamic:0,traffic:0};
test('five Italian route legs, saved setup, standings and trophies are deterministic and bounded',()=>{
  let cup=startTour({...settings,car:3,tyres:2,suspension:1,dynamic:1,traffic:1});
  assert.equal(cup.total,5);
  for(let i=0;i<5;i++){
    assert.deepEqual(normalizeTour(JSON.parse(JSON.stringify(cup))),cup);
    const opts=tourOptions(cup);
    assert.deepEqual([opts.stage,opts.car,opts.tyres,opts.suspension,opts.dynamic,opts.traffic,opts.tourLeg,opts.tourTotal],[i,3,2,1,1,1,i+1,5]);
    const old=cup;cup=finishLeg(cup,[3,1,2,0,4,5],60+i);
    assert.equal(old.round,i);assert.equal(cup.round,i+1);
    assert.equal(cup.scores[3],12*(i+1));assert.equal(cup.legs[i].time,60+i);
  }
  assert.equal(cup.standing[0],3);
  assert.equal(tourMedal(1),'Gold');assert.equal(tourMedal(6),'Finisher');
  const trophies=awardTrophy([],cup);
  assert.deepEqual(trophies,[{car:3,difficulty:1,place:1,total:5,points:60}]);
  assert.equal(readTrophies([...Array(20).fill(trophies[0]),{car:99}]).length,12);
  assert.equal(finishLeg(cup,[3,1,2,0,4,5],66),null);
  assert.equal(normalizeTour(cup),null);
});
test('existing four-leg progress migrates without extending the race or losing newly logged legs',()=>{
  const legacy={round:2,car:0,difficulty:1,weather:1,scores:POINTS.map(n=>n*2),standing:[0,1,2,3,4,5]};
  const cup=normalizeTour(legacy);
  assert.equal(cup.total,4);assert.equal(cup.round,2);assert.equal(cup.dynamic,0);
  assert.deepEqual(cup.scores,legacy.scores);
  const c=finishLeg(cup,[0,1,2,3,4,5],100);
  assert.deepEqual(normalizeTour(c),c);
  const final=finishLeg(c,[0,1,2,3,4,5],110);
  assert.equal(final.round,4);assert.equal(awardTrophy([],final)[0].total,4);
  assert.equal(normalizeTour({...legacy,scores:[99,0,0,0,0,0]}),null);
  assert.equal(normalizeTour({...legacy,standing:[0,0,2,3,4,5]}),null);
});
test('changing road bands are deterministic, smooth and visible and Friends stays fixed',()=>{
  for(const stage of STAGES.keys())for(const weather of WEATHER.keys()){
    const opts={...settings,stage,weather,dynamic:1};
    const end=STAGES[stage].segments*SEGMENT;
    const features=new Set(),weatherSeen=new Set();
    for(let i=0;i<=200;i++){
      const condition=conditionAt(opts,i/200*end,end);
      assert.deepEqual(condition,conditionAt(opts,i/200*end,end));
      features.add(condition.surface);weatherSeen.add(condition.weather);
      assert.ok(condition.brake>0&&condition.grip>0&&condition.grip<=1&&condition.visibility>=.65&&condition.visibility<=1);
      assert.ok(conditionLabel(condition));
      if(i){
        const previous=conditionAt(opts,(i-1)/200*end,end);
        assert.ok(Math.abs(condition.grip-previous.grip)<.14);
      }
    }
    assert.deepEqual(features,new Set(['Asphalt','Wet patch','Gravel']));assert.ok(weatherSeen.size>1);
    const fixed=conditionAt({...opts,dynamic:0},end*.57,end);
    assert.equal(fixed.grip,WEATHER[weather].grip);assert.equal(fixed.weather,weather);
    assert.deepEqual(conditionAt({...opts,mode:2},end*.57,end),fixed);
    assert.equal(dynamicEnabled({...opts,mode:2}),false);
  }
});
test('period tyre and suspension choices are tradeoffs with distinct real acceleration, braking and drift',()=>{
  const road=conditionAt(settings,0,1000),wet=conditionAt({...settings,weather:1},0,1000);
  const gravel=conditionAt({...settings,dynamic:1},570,1000);
  assert.equal(gravel.surface,'Gravel');
  assert.ok(driverTuning({...settings,tyres:1},wet).grip>driverTuning(settings,wet).grip);
  assert.ok(driverTuning({...settings,tyres:1},road).grip<driverTuning(settings,road).grip);
  assert.ok(driverTuning({...settings,tyres:2},gravel).grip>driverTuning(settings,gravel).grip);
  assert.ok(driverTuning({...settings,suspension:1},road).response>driverTuning({...settings,suspension:2},road).response);
  assert.ok(driverTuning({...settings,suspension:2},gravel).grip>driverTuning({...settings,suspension:1},gravel).grip);
  const track=buildTrack(0),start=startDriver();
  const gas=car=>stepPhysics(start,{gas:true},{...settings,car},.2,track).speed;
  assert.ok(gas(1)>gas(3));assert.ok(new Set(CARS.map((_,i)=>gas(i))).size===6);
  const ready={...start,speed:3900};
  const brake=car=>stepPhysics(ready,{brake:true},{...settings,car},.2,track).speed;
  assert.ok(brake(4)<brake(2));
  assert.ok(driverTuning({...settings,car:5},road).drift>driverTuning({...settings,car:2},road).drift);
});
test('all solo car, stage, difficulty and weather settings keep usable gas and brakes in wet patches and gravel',()=>{
  for(const stage of STAGES.keys())for(const weather of WEATHER.keys())for(const difficulty of DIFFICULTIES.keys())for(const car of CARS.keys()){
    const track=buildTrack(stage),end=track.length*SEGMENT;
    const opts={...settings,stage,weather,difficulty,car,dynamic:1,tyres:(car+stage)%3,suspension:(weather+car)%3};
    for(const fraction of [.21,.56,.73]){
      const ready={...startDriver(),distance:Math.floor(end*fraction),speed:3000};
      const gas=stepPhysics(ready,{gas:true},opts,.10,track);
      const brake=stepPhysics(ready,{gas:true,brake:true,boost:true},opts,.10,track);
      const left=stepPhysics(ready,{gas:true,steer:-1},opts,.10,track),right=stepPhysics(ready,{gas:true,steer:1},opts,.10,track);
      assert.ok(left.x<right.x,JSON.stringify(opts));
      assert.ok(gas.speed>ready.speed&&brake.speed<ready.speed&&!brake.boosting,JSON.stringify(opts));
      const ai=createRivals(car).map((a,i)=>({...a,distance:ready.distance+i*1100,speed:4200}));
      updateRivals(ai,gas,opts,.1,track);
      assert.ok(ai.every(a=>Number.isFinite(a.speed)&&Number.isFinite(a.x)&&a.speed>=0&&a.speed<=7300));
    }
  }
});
test('friends ignore touring settings and old Nico fixed-road records stay compatible',()=>{
  const track=buildTrack(0),ready={...startDriver(),speed:3200};
  const normal={...settings,mode:2,car:4},tuned={...normal,dynamic:1,tyres:2,suspension:2};
  assert.deepEqual(stepPhysics(ready,{gas:true,steer:.6},normal,.2,track),stepPhysics(ready,{gas:true,steer:.6},tuned,.2,track));
  assert.equal(setupSuffix(normal),setupSuffix(tuned));
  assert.equal(setupSuffix(settings),'');
  assert.equal(ghostKey(settings),'0:0:0:1:0');
  for(const change of [{dynamic:1},{tyres:1},{suspension:1},{car:4}])assert.notEqual(ghostKey(settings),ghostKey({...settings,...change}));
});

test('all 120 changing-condition Explorer races finish at bounded speed with different garage setups',()=>{
  let checked=0;
  for(const stage of STAGES.keys())for(const weather of WEATHER.keys())for(const car of CARS.keys()){
    const opts={...settings,stage,weather,car,mode:0,difficulty:0,dynamic:1,
      tyres:(stage+car)%3,suspension:(weather+car)%3};
    const track=buildTrack(stage),end=track.length*SEGMENT;
    let s=startDriver();
    for(let i=0;i<150*30&&s.distance<end;i++)s=stepPhysics(s,{},opts,1/30,track);
    assert.ok(s.distance===end&&s.elapsed<150&&s.maxSpeed<=6800,JSON.stringify(opts));checked++;
  }
  assert.equal(checked,120);
});

test('a championship save slot cannot be overwritten by rollback-era four-stage storage',()=>{
  const keys=new Map();
  const storage={getItem:k=>keys.get(k)??null,setItem:(k,v)=>keys.set(k,v)};
  const original={round:2,car:3,difficulty:1,weather:1,scores:POINTS.map(n=>n*2),standing:[0,1,2,3,4,5]};
  assert.equal(loadTour(storage),null); // no prior tour: eligible for a real first migration
  assert.ok(!keys.has(TOUR_STORAGE));
  keys.set(LEGACY_TOUR_STORAGE,JSON.stringify(original));
  const migrated=loadTour(storage);
  assert.equal(migrated.total,4);assert.equal(migrated.round,2);
  assert.deepEqual(JSON.parse(keys.get(TOUR_STORAGE)),migrated);
  const resumed=finishLeg(migrated,[3,1,2,0,4,5],92);
  assert.ok(saveTour(storage,resumed));
  // An old build can update its original copy, but never changes our slot.
  keys.set(LEGACY_TOUR_STORAGE,JSON.stringify({...original,round:0,scores:CARS.map(()=>0)}));
  assert.deepEqual(loadTour(storage),resumed);
  let newCup=startTour({...settings,car:2});
  for(let i=0;i<4;i++)newCup=finishLeg(newCup,[2,1,0,3,4,5],60+i);
  assert.ok(saveTour(storage,newCup));
  assert.equal(loadTour(storage).round,4);assert.equal(loadTour(storage).total,5);
  assert.ok(saveTour(storage,null));
  assert.equal(keys.get(TOUR_STORAGE),'null');assert.equal(loadTour(storage),null);
  keys.set(TOUR_STORAGE,'bad data');
  assert.equal(loadTour(storage),null); // malformed new slot never resurrects legacy
});
