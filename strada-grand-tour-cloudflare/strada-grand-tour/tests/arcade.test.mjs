import {stampBuild} from '../scripts/build-id.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {Script} from 'node:vm';
import {execFileSync} from 'node:child_process';
import {CARS,STAGES,WEATHER,SEGMENT,POINTS,buildTrack,startDriver,stepPhysics,createRivals,updateRivals,raceOrder,nextRound,formatTime} from '../web/data.js';
import {drawMenu} from '../web/menu.js';
import worker from '../worker/index.js';

const config={car:0,stage:0,difficulty:0,weather:0};
const track=buildTrack(0);

test('All 120 combinations of Explorer driver, stage and weather finish unaided',()=>{
  assert.equal(CARS.length,6);
  assert.equal(new Set(CARS.map(c=>c.no)).size,CARS.length);
  for(const [stage,s] of STAGES.entries()){
    const course=buildTrack(stage);
    for(const car of CARS.keys())for(const weather of WEATHER.keys()){
      let state=startDriver();
      const options={stage,car,weather,difficulty:0};
      for(let n=0;n<150*30&&state.distance<course.length*SEGMENT;n++){
        state=stepPhysics(state,{},options,1/30,course);
      }
      assert.equal(state.distance,s.segments*SEGMENT);
      assert.ok(state.elapsed<150&&state.maxSpeed<=6800);
      assert.ok(state.jumps>0);
    }
  }
});

test('Stars are counted once. Missing the lane gives no reward',()=>{
  const ready={...startDriver(),speed:4800,distance:51*SEGMENT-30,charge:0};
  const collected=stepPhysics(ready,{},config,.06,track);
  assert.equal(collected.stars,1);assert.equal(collected.charge,18);
  assert.equal(stepPhysics(collected,{},config,.055,track).stars,1);
  assert.equal(stepPhysics({...ready,x:.81},{},config,.06,track).stars,0);
});

test('Drifting and drafting replenish turbo. Braking wins over boost',()=>{
  const moving={...startDriver(),speed:5000,charge:0};
  const drift=stepPhysics(moving,{steer:1,drift:true},config,.1,track);
  assert.ok(drift.drifting&&drift.charge>0);
  const draft=stepPhysics(moving,{},config,.1,track,[{distance:1200,x:.05}]);
  assert.ok(draft.drafting&&draft.charge>0);
  const full={...moving,charge:100};
  const boosted=stepPhysics(full,{boost:true},config,.12,track);
  assert.ok(boosted.speed>moving.speed&&boosted.charge<100);
  const braking=stepPhysics(boosted,{boost:true,brake:true},config,.1,track);
  assert.ok(!braking.boosting&&braking.speed<boosted.speed);
  assert.equal(braking.charge,boosted.charge);
});

test('Ramps produce a finite arc, a landing bonus and one jump per pass',()=>{
  let s={...startDriver(),speed:5100,distance:125*SEGMENT-5};
  let peak=0;
  for(let i=0;i<73;i++){
    s=stepPhysics(s,{},config,1/60,track);peak=Math.max(peak,s.jump);
  }
  assert.ok(peak>2.6);assert.equal(s.jump,0);assert.equal(s.jumps,1);
  assert.ok(s.pad>0&&s.charge>50);
  const nearPad={...s,x:0,distance:355*SEGMENT-20,pad:0};
  assert.equal(stepPhysics(nearPad,{},config,.04,track).pad,0);
  s=stepPhysics({...nearPad,x:track[355].item.x},{},config,.04,track);
  assert.ok(s.pad>1);
});

test('Race speed stays compatible with D1 while boosts are held',()=>{
  for(const car of CARS.keys())for(let difficulty=0;difficulty<3;difficulty++){
    let s=startDriver();
    for(let i=0;i<180;i++){
      s=stepPhysics({...s,charge:100},{gas:true,boost:true},{...config,car,difficulty},1/30,track);
      assert.ok(s.speed<=7300&&s.speed>=0&&Math.abs(s.x)<=1.16);
    }
  }
});

test('Rivals, points and tie breaks account for all six drivers',()=>{
  const ai=createRivals(4);
  const s=startDriver();
  updateRivals(ai,s,{...config,car:4},.1,track);
  assert.equal(new Set(raceOrder(ai,s,4)).size,6);
  const first=nextRound({round:0,scores:CARS.map(()=>0)},[0,1,2,3,4,5]);
  assert.deepEqual(first.scores,POINTS);
  const second=nextRound(first,[1,0,2,3,4,5]);
  assert.equal(second.scores[1],second.scores[0]);
  assert.equal(second.standing[0],1);
  assert.equal(second.round,2);assert.equal(first.round,1);
  assert.equal(formatTime(59.99),'01:00.0');
});

test('Menu actions have separate hit areas on phone, tablet and desktop',()=>{
  const noop=()=>{};
  const g=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(obj,key)=>obj[key]||noop});
  for(const [w,h] of [[320,568],[390,844],[844,390],[1024,768],[1280,720],[1920,1080]]){
    const hits=drawMenu(g,w,h,{}, {...config,mode:1});
    for(const key of ['startBtn','garageNav','cupBtn','setupBtn','helpBtn','soundBtn','fullscreenBtn']){
      const [x,y,a,b]=hits[key];
      assert.ok(x>=0&&y>=0&&x+a<=w+.01&&y+b<=h+.01,key);
    }
    const rects=Object.values(hits);
    for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
      const [x,y,a,b]=rects[i],[u,v,c,d]=rects[j];
      assert.ok(x+a<=u+.01||u+c<=x+.01||y+b<=v+.01||v+d<=y+.01);
    }
  }
});

test('Worker serves source assets and stamps the same deterministic build label',async()=>{
  for(const file of readdirSync('web',{recursive:true})){
    if(!file.includes('.'))continue;
    const url='https://strada.test/'+file;
    const response=await worker.fetch(new Request(url),{});
    assert.equal(response.status,200,file);
    const expected=file==='index.html'?Buffer.from(stampBuild(readFileSync('web/index.html','utf8'))):readFileSync('web/'+file);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),expected,file);
    if(file.endsWith('webp'))assert.equal(response.headers.get('Content-Type'),'image/webp');
    const head=await worker.fetch(new Request(url,{method:'HEAD'}),{});
    assert.equal(await head.text(),'');
  }
  const offline=await worker.fetch(new Request('https://strada.test/api/rooms',{method:'POST'}),{});
  assert.equal(offline.status,503);
});

test('Portable HTML has no runtime imports, server assets or external scripts',()=>{
  execFileSync(process.execPath,['scripts/offline.mjs']);
  const html=readFileSync('dist/Strada-Grand-Tour.html','utf8');
  assert.match(html,/data-offline/);
  assert.doesNotMatch(html,/(?:src|href)="\//);
  assert.doesNotMatch(html,/url\('\//);
  const code=html.split('<script>')[1].split('</script>')[0];
  assert.match(code,/img.src=pictures\[name\]/);
  assert.doesNotThrow(()=>new Script(code));
});
