import test from 'node:test';
import assert from 'node:assert/strict';
import {roadVisibility} from '../web/render.js';
import {startDriver,stepPhysics} from '../web/data.js';

test('hill crests hide folded road bands in chase and cockpit views',()=>{
  const lines=[420,365,293,319,351,281,262].map((y,i)=>({
    center:[480,y],depth:10+i*7,nearDepth:8+i*7,
  }));
  for(const view of [0,2]){
    const {sections,clips}=roadVisibility(lines,view,600);
    assert.deepEqual(sections,[5,4,1,0]);
    assert.equal(clips[3],293);
    assert.equal(clips[4],293);
    assert.equal(clips[2],Infinity);
  }
  assert.ok(roadVisibility(lines,1,600).sections.includes(2));
});

test('road pairs with a clipped camera edge never create a foreground strip',()=>{
  const lines=[
    {center:[480,600],depth:4,nearDepth:-.2},
    {center:[480,400],depth:10,nearDepth:3},
    {center:[480,350],depth:18,nearDepth:12},
  ];
  for(const view of [0,1,2,3])assert.deepEqual(roadVisibility(lines,view,600).sections,[1]);
});

test('moderate manual steering holds a dry bend and lifting restores wet turn-in on either side',()=>{
  for(const direction of [-1,1]){
    const track=Array.from({length:90},()=>({curve:1.18*direction}));
    const run=(weather,gas)=>{
      const settings={difficulty:2,car:0,weather};
      let state={...startDriver(),speed:5700};
      for(let i=0;i<30;i++)state=stepPhysics(state,{steer:.60*direction,gas},settings,1/60,track);
      return state.x*direction;
    };
    const dry=run(0,true),wet=run(1,true),lift=run(1,false);
    assert.ok(dry>.015&&wet>-.02&&dry>wet);
    assert.ok(lift>.045&&lift-wet>.05);
  }
});
