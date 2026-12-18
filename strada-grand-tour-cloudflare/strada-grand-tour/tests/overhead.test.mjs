import test from 'node:test';
import assert from 'node:assert/strict';
import {camera} from '../web/render.js';
import {buildTrack,startDriver,createRivals,updateRivals,SEGMENT} from '../web/data.js';

test('road and scenery at the same world location move together through the overhead camera',()=>{
  const track=buildTrack(3), target=track[852];
  for(const [w,h] of [[1100,690],[390,844],[844,390]]){
    const from=camera(track,{...startDriver(),distance:837*SEGMENT},w,h,0,1);
    const to=camera(track,{...startDriver(),distance:847*SEGMENT},w,h,0,1);
    const a=from.project(target),b=to.project(target);
    for(const lane of [-1,.3,2.4,4.6]){
      assert.ok(b.at(lane).every(Number.isFinite));
      assert.ok(b.at(lane)[1]-a.at(lane)[1]>11,
        'terrain or road stopped scrolling: '+[w,h,lane]);
    }
  }
});

test('a rival commits to a clear overtaking lane instead of dodging into nearby traffic',()=>{
  const track=buildTrack(3), settings={difficulty:1,car:0,weather:1};
  const ai=createRivals(0).slice(0,2);
  Object.assign(ai[0],{distance:29000,x:0,speed:5350});
  Object.assign(ai[1],{distance:29300,x:-.49,speed:5400});
  const player={...startDriver(0),distance:29500,speed:4100,elapsed:12};
  updateRivals(ai,player,settings,1/60,track);
  const [chaser]=ai;
  assert.ok(chaser.passLane>.3&&chaser.passHold>0);
  const lane=chaser.passLane;
  ai[1].x=.49;
  updateRivals(ai,player,settings,1/60,track);
  assert.equal(chaser.passLane,lane);
  assert.ok(chaser.turn>0&&chaser.x>0);
});
