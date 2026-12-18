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

test('TV tyre contact points follow the same road projection across uphill and downhill grades',async()=>{
  const [{camera,televisionPose},{televisionCarPoint},{METRES,SEGMENT,startDriver}]=await Promise.all([
    import('../web/render.js'),import('../web/cars.js'),import('../web/data.js')
  ]);
  const width=1280,u=34,lane=.45;
  for(const grade of [-.21,0,.24])for(const shot of ['jump','pass','crash','finish']){
    const track=Array.from({length:110},(_,i)=>({x:0,z:i*METRES,y:i*METRES*grade,heading:0,curve:0}));
    const state={...startDriver(lane),distance:u*SEGMENT,speed:5600};
    const cam=camera(track,state,width,720,0,3,{},1/60,shot);
    const origin=televisionPose(cam,track,state.distance,lane,0,width);
    for(const axle of [-1.17,1.17]){
      const x=axle*origin.tvPose.roadSin,z=axle*origin.tvPose.roadCos;
      const [px,py]=televisionCarPoint(x,0,z,origin.depth,origin.tvPose);
      const screen=[origin.x+px*cam.focal/origin.depth,origin.y+py*cam.focal/origin.depth];
      const contact=cam.project({x:0,z:u*METRES+axle,y:(u*METRES+axle)*grade,heading:0}).at(lane);
      assert.ok(Math.hypot(screen[0]-contact[0],screen[1]-contact[1])<1e-7,[grade,shot,axle]);
    }
  }
});

test('TV tracking stays continuous across the former 44-segment cuts',async()=>{
  const [{camera},{buildTrack,SEGMENT,startDriver}]=await Promise.all([import('../web/render.js'),import('../web/data.js')]);
  const track=buildTrack(4),motion={},W=1100,H=690;
  let previous=null;
  for(let u=345;u<448;u+=.25){
    const state={...startDriver(.38),distance:u*SEGMENT,speed:6100};
    const cam=camera(track,state,W,H,0,3,motion,1/60,'jump');
    const idx=Math.floor(u), p=cam.project(track[idx]).at(state.x);
    assert.ok(p[0]>W*.25&&p[0]<W*.77&&p[1]>H*.25&&p[1]<H*.82);
    if(previous)assert.ok(Math.hypot(p[0]-previous[0],p[1]-previous[1])<30);
    previous=p;
  }
});

test('smooth replay motion never overshoots a planted axle or rewinds a speeding car',()=>{
  const reel=new RaceHighlights();
  for(const [i,x] of [.1,.4,.37,.31,.22].entries()){
    reel.sample(i*.1,{x,distance:[0,80,170,295,390][i],jump:[0,0,.45,.2,0][i]},[],new Set(i===4?['finish']:[]));
  }
  const {frames}=reel.clips.get('finish');
  let previous=0;
  for(let t=0;t<=.4;t+=.002){
    const f=replayFrame(frames,t).state;
    assert.ok(f.distance>=previous&&f.x>=.1&&f.x<=.4&&f.jump>=0&&f.jump<=.45);
    previous=f.distance;
  }
});

test('TV keeps rivals in the rear of a passing shot and paints the nearer car last',async()=>{
  const [{camera,televisionLineup},{buildTrack,SEGMENT,startDriver}]=await Promise.all([
    import('../web/render.js'),import('../web/data.js')
  ]);
  const track=buildTrack(4),state={...startDriver(-.2),distance:396*SEGMENT,speed:5600};
  const W=1280,H=720;
  const cam=camera(track,state,W,H,0,3,{},1/60,'pass');
  const passed={...startDriver(.34),car:4,distance:state.distance-1200,speed:5100};
  const side={...startDriver(.22),car:5,distance:state.distance+120,speed:5500};
  const lineup=televisionLineup(cam,track,state,[passed,side],W,H);
  assert.ok(lineup.some(({car})=>car===passed));
  assert.ok(lineup.findIndex(({car})=>car===side)>lineup.findIndex(({car})=>car===state));
});
