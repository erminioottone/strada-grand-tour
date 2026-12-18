import test from 'node:test';
import assert from 'node:assert/strict';
import {FriendRace} from '../web/friends.js';
import {readFileSync} from 'node:fs';

const reply=(body,status=200)=>new Response(body,{status});
const active={players:[{slot:1},{slot:2}],status:'racing',start:1};
const json=(body,status)=>reply(JSON.stringify(body),status);

async function withResponses(replies,fn){
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async()=>{
    assert.ok(calls<replies.length,'unexpected fetch');
    return replies[calls++]();
  };
  try{await fn(()=>calls);}
  finally{globalThis.fetch=original;}
}
function room(callback=()=>{}){
  const race=new FriendRace(callback);
  Object.assign(race,{slot:1,code:'ABCD2345',token:'test-session'});
  return race;
}

test('Friends retries a transient HTML error and clears reconnecting on success',async()=>{
  await withResponses([()=>reply('<h1>Retry later</h1>',503),()=>json(active)],async calls=>{
    const race=room();await race.poll();assert.equal(race.offline,true);assert.equal(race.closed,false);
    await race.poll();assert.equal(race.offline,false);assert.equal(race.other.slot,2);assert.equal(calls(),2);
  });
});

test('Friends stops retries for expired, missing, and invalid established rooms',async()=>{
  for(const [status,reason] of [[410,'expired'],[404,'missing'],[401,'session'],[403,'session']]){
    await withResponses([()=>json({error:'Room ended.'},status)],async calls=>{
      let notifications=0;const race=room(()=>notifications++);
      await race.poll();assert.equal(race.closed,true);assert.equal(race.closeReason,reason);
      assert.equal(race.offline,false);assert.equal(notifications,1);
      await race.poll();race.share({finished:true});race.leave();assert.equal(calls(),1);
    });
  }
});
test('An actual room close stays distinct from expired access',async()=>{
  await withResponses([()=>json({...active,status:'closed'})],async()=>{
    const race=room();await race.poll();assert.equal(race.closeReason,'left');
  });
});
test('Installed game no longer forces an orientation',()=>{
  const manifest=JSON.parse(readFileSync('web/manifest.webmanifest','utf8'));
  assert.ok(!manifest.orientation||manifest.orientation==='any');
});
