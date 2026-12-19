import test from 'node:test';
import assert from 'node:assert/strict';
import {GhostRecorder,ghostKey,lookupGhost,saveGhostBest,ghostAt,ghostSplit} from '../web/ghost.js';
import {buildTrack,startDriver,stepPhysics,SEGMENT} from '../web/data.js';

function record(end,speed,duration=3){
  const recorder=new GhostRecorder(startDriver());
  for(let t=.125;t<duration;t+=.125)recorder.capture({...startDriver(.2),elapsed:t,distance:end*t/duration,speed});
  return recorder.finish({...startDriver(.4),elapsed:duration,distance:end,speed},end);
}
test('Time Trial archives separate track, car, weather, difficulty and traffic',()=>{
  const opts={stage:4,car:1,weather:3,difficulty:2,traffic:1};
  const key=ghostKey(opts);
  for(const entry of Object.keys(opts))assert.notEqual(key,ghostKey({...opts,[entry]:0}));
  const archive=saveGhostBest([],key,record(10000,5000),10000);
  assert.equal(lookupGhost(archive,key,10000).time,3);
  assert.equal(lookupGhost(archive,ghostKey({...opts,weather:1}),10000),null);
  assert.equal(lookupGhost(archive,key,9000),null);
});
test('only faster complete personal-best recordings replace the ghost; archive size is bounded',()=>{
  const end=10000,key='course',fast=record(end,4900,2.1), slow=record(end,3000,3.8);
  let archive=saveGhostBest([],key,fast,end);
  assert.equal(saveGhostBest(archive,key,slow,end),null);
  assert.equal(saveGhostBest(archive,key,[0,0],end),null);
  for(let i=0;i<30;i++)archive=saveGhostBest(archive,'course:'+i,fast,end);
  assert.equal(archive.length,8);
  assert.equal(lookupGhost(archive,key,end),null);
});
test('the ghost interpolates a drive and reports the first crossing after a backwards bump',()=>{
  const rec=new GhostRecorder(startDriver());
  for(const [elapsed,distance] of [[.25,200],[.5,400],[.75,300],[1,600]]){
    rec.capture({...startDriver(.5),elapsed,distance,speed:3900,jump:.3});
  }
  const ghost=lookupGhost([{key:'run',data:rec.finish({...startDriver(.5),elapsed:1.25,distance:700},700)}],'run',700);
  const mid=ghostAt(ghost,.375,3);
  assert.deepEqual({distance:mid.distance,x:mid.x,jump:mid.jump,car:mid.car}, {distance:300,x:.5,jump:.3,car:3});
  assert.equal(mid.personalGhost,true);
  assert.ok(Math.abs(ghostSplit(ghost,350,.65)-.2125)<1e-8);
  assert.ok(Math.abs(ghostSplit(ghost,500,1.1)-(1.1-(.75+.25*2/3)))<1e-8);
  assert.equal(ghostAt(ghost,1.26,3),null);
});
test('a full run through Dolomite Snow retains its finish, fades after it, and has accurate split times',()=>{
  const track=buildTrack(4), end=track.length*SEGMENT;
  const opts={stage:4,car:0,weather:3,difficulty:0};
  let state=startDriver(),reel=new GhostRecorder(state);
  for(let frame=0;frame<10000&&state.distance<end;frame++){
    state=stepPhysics(state,{},opts,1/60,track);
    reel.capture(state);
  }
  const key=ghostKey(opts),data=reel.finish(state,end);
  assert.ok(data&&data.length>=1000);
  const ghost=lookupGhost(saveGhostBest([],key,data,end),key,end);
  assert.ok(Math.abs(ghost.time-state.elapsed)<.001);
  assert.equal(ghostAt(ghost,ghost.time,0).distance,end);
  assert.ok(ghostSplit(ghost,end,state.elapsed)<.001);
});
