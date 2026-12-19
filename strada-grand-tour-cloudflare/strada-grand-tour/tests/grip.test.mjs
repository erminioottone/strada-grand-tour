import test from 'node:test';
import assert from 'node:assert/strict';
import {gripCue} from '../web/grip.js';
import {Sound} from '../web/audio.js';
import {buildTrack, WEATHER, CARS, DIFFICULTIES} from '../web/data.js';

function dolomiteCue(weather,ratio){
  const curve=buildTrack(4).reduce((max,s)=>Math.max(max,Math.abs(s.curve)),0);
  const traction=CARS[0].grip*WEATHER[weather].grip*DIFFICULTIES[1].grip;
  const outward=curve*ratio*ratio*.54/Math.sqrt(traction);
  const steer=.55*(.89+.11*.55)*ratio*(2.27-.64*ratio);
  const load=(Math.abs(outward)+Math.abs(steer)*.24)/(.76*traction);
  return {...gripCue({speed:ratio*6000},{load,curve,ratio,steer,outward}),load};
}

test('the same Dolomite bend warns first in snow, then rain, then dry, below max load',()=>{
  const threshold=weather=>{
    for(let n=30;n<=100;n++){
      const cues=dolomiteCue(weather,n/100);
      if(cues.gripWarning>=.08){assert.ok(cues.load<1);return n;}
    }
    assert.fail('warning missing');
  };
  const [dry,rain,snow]=[0,1,3].map(threshold);
  assert.ok(snow<rain&&rain<dry,[dry,rain,snow].join(','));
  assert.ok(dolomiteCue(3,.68).tireSqueal>dolomiteCue(1,.68).tireSqueal);
  assert.ok(dolomiteCue(1,.68).tireSqueal>dolomiteCue(0,.68).tireSqueal);
});
test('lifting delays the warning; no warnings while airborne, idle, off-road or countersteering',()=>{
  const input={load:.9,curve:1.5,ratio:.8,steer:.6,outward:.6};
  const state={speed:5000,slide:.3};
  const powered=gripCue(state,{...input,powerPush:.12});
  const lifted=gripCue(state,{...input,weightTransfer:.058});
  assert.ok(powered.gripWarning>lifted.gripWarning);
  assert.ok(powered.tireSqueal>lifted.tireSqueal);
  for(const [s,i] of [[{...state,air:1},input],[{...state,speed:0},input],[state,{...input,offroad:true}]]){
    assert.deepEqual(gripCue(s,i),{gripWarning:0,tireSqueal:0});
  }
  assert.equal(gripCue(state,{...input,steer:-input.steer}).gripWarning,0);
});
test('tire audio is subtle, drops to zero when airborne or idle, and stop silences it',()=>{
  const param=()=>({setTargetAtTime(value){this.target=value;}});
  const node=()=>({gain:param(),frequency:param()});
  const sound=Object.assign(new Sound(),{enabled:true,ctx:{currentTime:0},parts:[],motor:node(),wind:node(),tire:node(),tireBand:node()});
  sound.drive({speed:4900,tireSqueal:.5}); const moderate=sound.tire.gain.target;
  sound.drive({speed:4900,tireSqueal:1}); assert.ok(moderate>0&&moderate<sound.tire.gain.target&&sound.tire.gain.target<.05);
  sound.drive({speed:4900,tireSqueal:1,air:1}); assert.equal(sound.tire.gain.target,0);
  sound.drive({speed:0,tireSqueal:1}); assert.equal(sound.tire.gain.target,0);
  sound.drive({speed:4900,tireSqueal:1}); sound.stop(); assert.equal(sound.tire.gain.target,0);
});
