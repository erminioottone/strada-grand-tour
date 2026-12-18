import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SEGMENT,STAGES,buildTrack} from '../web/data.js';
import {createTraffic,updateTraffic} from '../web/traffic.js';

test('traffic waits for the opening stretch and enters beyond every camera',()=>{
  const track=buildTrack(0),traffic=createTraffic(track,0);
  assert.equal(updateTraffic(traffic,{distance:500},2,track).length,0);
  const player={distance:19000};
  const active=updateTraffic(traffic,player,1/60,track);
  assert.strictEqual(active,traffic.active);
  assert.equal(active.length,1);
  const before=active[0].distance;
  assert.ok(before-player.distance>25000);
  assert.ok(active[0].oncoming);
  assert.match(active[0].trafficId,/^oncoming:0:0$/);
  updateTraffic(traffic,player,1/60,track);
  assert.ok(active[0].distance<before);
});

test('traffic is deterministic, bounded, and stays in the opposite lane on every track',()=>{
  for(const stage of STAGES.keys()){
    const track=buildTrack(stage),left=createTraffic(track,stage),right=createTraffic(track,stage);
    const seen=new Set();
    for(let n=0;n<4500;n++){
      const dt=1/60, player={distance:n*100};
      const current=updateTraffic(left,player,dt,track);
      assert.deepEqual(current,updateTraffic(right,player,dt,track));
      assert.ok(current.length<=3);
      assert.equal(new Set(current.map(c=>c.trafficId)).size,current.length);
      for(const car of current){
        assert.ok(car.x>-.68&&car.x<-.38);
        assert.ok(Number.isInteger(car.car)&&car.car>=0&&car.car<6);
        assert.ok(car.speed>=2000&&car.speed<=3000);
        assert.ok(car.distance>0&&car.distance<track.length*SEGMENT);
        seen.add(car.trafficId);
      }
    }
    assert.ok(seen.size>=8);
  }
});

test('oncoming cars remain present after passing and new traffic never spawns at the finish',()=>{
  const track=buildTrack(0),traffic=createTraffic(track);
  updateTraffic(traffic,{distance:19000},1/60,track);
  const car=traffic.active[0];
  const player={distance:car.distance+6700};
  assert.ok(updateTraffic(traffic,player,1/60,track).includes(car));
  player.distance=car.distance+9700;
  assert.ok(!updateTraffic(traffic,player,1/60,track).includes(car));
  player.distance=track.length*SEGMENT-200;
  assert.deepEqual(updateTraffic(traffic,player,1/60,track),[]);
});

test('catching up over many spawn points never stacks traffic at a single entrance',()=>{
  const track=buildTrack(0),traffic=createTraffic(track);
  const player={distance:190000};
  assert.equal(updateTraffic(traffic,player,1/60,track).length,1);
  assert.equal(updateTraffic(traffic,player,1/60,track).length,1);
  assert.deepEqual(updateTraffic(traffic,{distance:1e30},1/60,track),[]);
});
