import test from 'node:test';
import assert from 'node:assert/strict';
import {RaceHighlights,replayFrame} from '../web/replay.js';

test('a reel keeps bounded snapshots before and after each moment',()=>{
  const reel=new RaceHighlights();
  const driver={distance:0,x:0}, rival={car:3,distance:50,x:.5};
  for(let i=0;i<=2000;i++){
    const t=i*.05;
    driver.distance=i*200;rival.distance=driver.distance+50;
    const event=({400:'pass',700:'jump',1000:'crash',2000:'finish'})[i];
    reel.sample(t,driver,[rival],new Set(event?[event]:[]));
  }
  assert.ok(reel.ring.length<=35);
  const clips=reel.reel();
  assert.deepEqual(clips.map(c=>c.kind),['pass','jump','crash','finish']);
  for(const clip of clips){
    assert.ok(clip.frames.length<=67);
    assert.ok(clip.frames[0].time<=clip.time-1.6);
    assert.ok(clip.frames.at(-1).time<=clip.time+1.45);
    assert.ok(clip.frames[0].cars[0].distance<rival.distance);
  }
  assert.equal(clips.at(-1).frames.at(-1).state.distance,400000);
});
test('a busy finish always keeps the finish and omits overlapping clips',()=>{
  const reel=new RaceHighlights();
  for(let i=0;i<=300;i++){
    const kind=({30:'jump',60:'crash',290:'pass',300:'finish'})[i];
    reel.sample(i*.05,{distance:i},[],new Set(kind?[kind]:[]));
  }
  assert.deepEqual(reel.reel().map(c=>c.kind),['crash','finish']);
});
test('a clean pass needs an actual change in position with clearance',()=>{
  const reel=new RaceHighlights(), car={car:5,distance:1300,x:.6,speed:4000};
  const player={distance:1000,x:0,speed:4900,elapsed:12};
  assert.equal(reel.overtook(player,[car]),false);
  assert.equal(reel.overtook({...player,distance:1330,elapsed:12.4},[car]),false);
  assert.equal(reel.overtook({...player,distance:1600,elapsed:12.9},[car]),true);
  assert.equal(reel.overtook({...player,distance:1610,elapsed:13},[car]),false);
});
test('playback interpolates from snapshots without changing them or blending the start of a spin',()=>{
  const reel=new RaceHighlights();
  reel.sample(2,{x:-.5,distance:1000},[{car:4,x:.2,distance:1200}],new Set());
  reel.sample(2.1,{x:.5,distance:1600,spinLeft:1.08},[{car:4,x:.4,distance:1800}],new Set(['crash']));
  const frames=reel.clips.get('crash').frames;
  const shot=replayFrame(frames,2.025);
  assert.ok(Math.abs(shot.state.x+.25)<1e-8);
  assert.ok(Math.abs(shot.cars[0].distance-1350)<1e-8);
  assert.equal(shot.state.spinLeft,0);
  assert.equal(replayFrame(frames,3).state.spinLeft,1.08);
  assert.equal(frames[0].state.distance,1000);
});
