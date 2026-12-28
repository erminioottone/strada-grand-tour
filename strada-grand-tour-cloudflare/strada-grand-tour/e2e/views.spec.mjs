import {test,expect} from '@playwright/test';

const layouts=[
  {name:'desktop',viewport:{width:1100,height:690}},
  {name:'phone portrait',viewport:{width:390,height:844},hasTouch:true,isMobile:true},
  {name:'phone landscape',viewport:{width:844,height:390},hasTouch:true,isMobile:true},
];
for(const {name,...layout} of layouts)test('all car, stage, weather, difficulty, mode and camera settings render on '+name,async ({browser,baseURL})=>{
  test.setTimeout(180000);
  const context=await browser.newContext(layout);
  try{
    const page=await context.newPage();
    await page.goto(baseURL);
    const result=await page.evaluate(async useTouch=>{
      const [{CARS,STAGES,WEATHER,DIFFICULTIES,MODES,SEGMENT,buildTrack,startDriver,createRivals,stepPhysics,updateRivals,resolveContacts,cornerNote},{Renderer},{drawHUD}]=await Promise.all([
        import('/data.js'),import('/render.js'),import('/hud.js')
      ]);
      const panorama=new Image();panorama.src='/media/italia.webp';await panorama.decode();
      const renderer=new Renderer(document.createElement('canvas'),panorama);
      const tracks=STAGES.map((_,i)=>buildTrack(i));let checked=0;
      for(const stage of STAGES.keys())for(const weather of WEATHER.keys())
      for(const difficulty of DIFFICULTIES.keys())for(const mode of MODES.keys())
      for(const car of CARS.keys()){
        // Friends retains its existing shared course/conditions.
        if(mode===2&&(stage>=4||weather>=3))continue;
        const settings={stage,weather,difficulty,mode,car};
        const track=tracks[stage];
        // Sweep across gentle straights, tight bends, crests and descents,
        // varying location by setup so the whole course is represented.
        const n=[118,266,487,647,852,1002,1150,1440][(car+mode*3+weather+difficulty+stage)%8];
        const distance=n*SEGMENT;
        const s={...startDriver(-.18),distance,speed:4600+300*weather,elapsed:12};
        const pack=mode===0?[]:mode===2?[{...startDriver(.36),online:true,car:(car+1)%6,distance:distance-800,speed:4600}]:
          createRivals(car).map((a,i)=>({...a,x:[.34,-.53,.61,-.58,.48][i],distance:distance+i*820-800,speed:4450+i*170,jump:0}));
        const input={steer:car%2?.46:-.46,gas:true,brake:car===4,boost:car===1,drift:car===3};
        const state=stepPhysics(s,input,settings,1/30,track,pack);
        if(mode===1||mode===3){
          updateRivals(pack,state,settings,1/30,track);
          resolveContacts(state,pack,new Set(),track.length*SEGMENT,weather);
        }
        if(![state.speed,state.distance,state.x].every(Number.isFinite))throw Error('Non-finite simulation: '+JSON.stringify(settings));
        for(const view of [0,1,2,3]){
          try{
            renderer.resetMotion();
            renderer.render(state,{...settings,view,brake:input.brake},track,pack,13+checked/60);
            drawHUD(renderer.ctx,renderer.w,renderer.h,state,settings,track,pack,null,{
              touch:useTouch,bend:cornerNote(track,state.distance,state.speed,weather),notice:'',countdown:'',
            });
            if(checked%72===0){
              const {width,height}=renderer.canvas;
              const pixel=renderer.ctx.getImageData(Math.floor(width*.5),Math.floor(height*.53),1,1).data;
              if(!pixel[0]&&!pixel[1]&&!pixel[2])throw Error('Black frame');
            }
          }catch(error){throw new Error('Combination '+JSON.stringify({...settings,view})+': '+error.message);}
          checked++;
        }
      }
      return {checked,width:renderer.w,height:renderer.h};
    },!!layout.hasTouch);
    expect(result).toEqual({checked:5184,...layout.viewport});
  }finally{await context.close();}
});

test('overhead race moves projected scenery instead of drawing the fixed panorama',async ({page})=>{
  await page.addInitScript(()=>{
    window.panoramaDraws=0;window.sceneryDraws=0;
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
      if(this.canvas.id==='gameCanvas'){
        if(source?.src?.includes('/media/italia.webp'))window.panoramaDraws++;
        if(source instanceof HTMLCanvasElement)window.sceneryDraws++;
      }
      return draw.call(this,source,...args);
    };
  });
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('/');
  await page.locator('#startBtn').click();
  await expect.poll(()=>page.evaluate(()=>window.panoramaDraws)).toBeGreaterThan(0);
  await page.locator('#cameraBtn').click();
  await expect(page.locator('#race')).toHaveAttribute('data-camera','overhead');
  const before=await page.evaluate(()=>({sky:window.panoramaDraws,props:window.sceneryDraws}));
  await page.keyboard.down('w');
  try{await expect.poll(()=>page.evaluate(()=>window.sceneryDraws)).toBeGreaterThan(before.props+30);}
  finally{await page.keyboard.up('w');}
  expect(await page.evaluate(()=>window.panoramaDraws)).toBe(before.sky);
  expect(errors).toEqual([]);
});

test('all six traffic bodies remain visible through a close cockpit pass on desktop and phone',async ({browser,baseURL})=>{
  for(const {name,...layout} of layouts){
    const context=await browser.newContext(layout);
    try{
      const page=await context.newPage();
      await page.goto(baseURL);
      const scores=await page.evaluate(async()=>{
        const [{Renderer},{SEGMENT,buildTrack,startDriver}]=await Promise.all([import('/render.js'),import('/data.js')]);
        const canvas=document.createElement('canvas'), panorama=new Image();
        panorama.src='/media/italia.webp';await panorama.decode();
        const renderer=new Renderer(canvas,panorama), track=buildTrack(0);
        const state={...startDriver(-.29),distance:74*SEGMENT,speed:3600};
        const settings={view:2,stage:0,car:0,weather:0};
        const frame=others=>{
          renderer.resetMotion();renderer.render(state,settings,track,others,1);
          return renderer.ctx.getImageData(0,0,canvas.width,canvas.height).data;
        };
        const empty=frame([]), out=[];
        for(let car=0;car<6;car++)for(const gap of [470,840,1800]){
          const pixels=frame([{car,oncoming:true,x:-.53,distance:state.distance+gap,speed:2550}]);
          let changed=0;
          for(let i=0;i<empty.length;i+=4){
            if(Math.abs(empty[i]-pixels[i])+Math.abs(empty[i+1]-pixels[i+1])+Math.abs(empty[i+2]-pixels[i+2])>30)changed++;
          }
          out.push({car,gap,changed,share:changed/(canvas.width*canvas.height)});
        }
        return out;
      });
      for(const row of scores){
        expect(row.changed,name+' '+JSON.stringify(row)).toBeGreaterThan(55);
        expect(row.share,name+' '+JSON.stringify(row)).toBeLessThan(.40);
      }
    }finally{await context.close();}
  }
});

test('TV keeps grounded and airborne cars visible through snowy Dolomite highlights',async ({browser,baseURL})=>{
  for(const {name,...layout} of [layouts[0],layouts[1]]){
    const context=await browser.newContext(layout);
    try{
      const page=await context.newPage();
      await page.goto(baseURL);
      const scores=await page.evaluate(async()=>{
        const [{Renderer,camera,televisionPose},{buildTrack,SEGMENT,startDriver}]=await Promise.all([
          import('/render.js'),import('/data.js')
        ]);
        const canvas=document.createElement('canvas'), panorama=new Image();
        panorama.src='/media/italia.webp';await panorama.decode();
        const renderer=new Renderer(canvas,panorama),track=buildTrack(4),{w:W,h:H}=renderer;
        const out=[];
        for(const [shot,jump] of [['jump',0],['jump',2.4],['pass',0],['crash',0],['finish',0]]){
          const state={...startDriver(-.31),distance:396*SEGMENT,speed:5600,jump,air:jump?.55:0};
          const options={view:3,stage:4,car:3,weather:3,replayShot:shot};
          const pack=[{...startDriver(.4),car:5,distance:state.distance+390,speed:5500}];
          renderer.resetMotion();renderer.render(state,options,track,pack,1.8);
          const cam=camera(track,state,W,H,0,3,{},1/60,shot);
          const p=televisionPose(cam,track,state.distance,state.x,jump,W);
          const q=televisionPose(cam,track,state.distance,state.x,0,W);
          const ctx=renderer.ctx,d=canvas.width/W;
          const sample=ctx.getImageData(Math.round((p.x-28)*d),Math.round((p.y-66)*d),Math.round(56*d),Math.round(68*d)).data;
          let orange=0;
          for(let i=0;i<sample.length;i+=4)if(sample[i]>142&&sample[i]>sample[i+1]+34&&sample[i+1]>sample[i+2]+9)orange++;
          out.push({shot,jump,orange,x:p.x/W,y:p.y/H,separation:q.y-p.y});
        }
        return out;
      });
      for(const row of scores){
        expect(row.orange,name+' '+JSON.stringify(row)).toBeGreaterThan(35);
        expect(row.x).toBeGreaterThan(.10);expect(row.x).toBeLessThan(.90);
        expect(row.y).toBeGreaterThan(.18);expect(row.y).toBeLessThan(.85);
        if(row.jump)expect(row.separation).toBeGreaterThan(25);
      }
    }finally{await context.close();}
  }
});

test('the personal ghost renders in all three driving cameras without changing the race HUD',async ({page})=>{
  await page.goto('/');
  const visible=await page.evaluate(async()=>{
    const [{Renderer},{buildTrack,SEGMENT,startDriver},{drawHUD}]=await Promise.all([
      import('/render.js'),import('/data.js'),import('/hud.js')
    ]);
    const panorama=new Image();panorama.src='/media/italia.webp';await panorama.decode();
    const canvas=document.createElement('canvas'),renderer=new Renderer(canvas,panorama),track=buildTrack(0);
    const opts={mode:0,car:0,weather:0,stage:0};
    const s={...startDriver(-.29),distance:74*SEGMENT,speed:3600};
    const ghost={...startDriver(.1),car:0,personalGhost:true,distance:s.distance+1000,speed:3700};
    const changed=[];
    for(const view of [0,1,2]){
      const draw=others=>{
        renderer.resetMotion();renderer.render(s,{...opts,view},track,others,1);
        drawHUD(renderer.ctx,renderer.w,renderer.h,s,opts,track,[],null,{touch:false});
        return renderer.ctx.getImageData(0,0,canvas.width,canvas.height).data;
      };
      const a=draw([]),b=draw([ghost]);
      let pixels=0;
      for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>30)pixels++;
      changed.push(pixels);
    }
    return changed;
  });
  expect(visible.every(x=>x>50)).toBe(true);
});

for(const {name,...layout} of layouts)test('changing weather and world-space road patches render across all stages and cameras on '+name,async ({browser,baseURL})=>{
  test.setTimeout(90000);
  const context=await browser.newContext(layout);
  try{
    const page=await context.newPage();await page.goto(baseURL);
    const checked=await page.evaluate(async useTouch=>{
      const [{CARS,STAGES,WEATHER,SEGMENT,buildTrack,startDriver,createRivals,stepPhysics},{Renderer},{drawHUD},{conditionAt}]=await Promise.all([
        import('/data.js'),import('/render.js'),import('/hud.js'),import('/conditions.js')]);
      const panorama=new Image();panorama.src='/media/italia.webp';await panorama.decode();
      const renderer=new Renderer(document.createElement('canvas'),panorama);
      let count=0;
      for(const stage of STAGES.keys())for(const weather of WEATHER.keys()){
        const track=buildTrack(stage),end=track.length*SEGMENT;
        for(const portion of [.21,.56,.73]){
          const car=(count+weather+stage)%CARS.length;
          const settings={stage,weather,car,mode:1,difficulty:count%3,dynamic:1,tyres:stage%3,suspension:weather%3};
          const state={...startDriver(-.15),distance:Math.floor(portion*end),speed:4000,elapsed:12};
          const pack=createRivals(car).map((a,i)=>({...a,distance:state.distance+i*1100-250,speed:4300}));
          const s=stepPhysics(state,{gas:true,steer:.1},settings,1/60,track,pack);
          const condition=conditionAt(settings,s.distance,end);
          if(condition.surface==='Asphalt'&&portion<.7)throw Error('Missing road patch');
          for(const view of [0,1,2,3]){
            renderer.resetMotion();renderer.render(s,{...settings,view},track,pack,13+count/60);
            drawHUD(renderer.ctx,renderer.w,renderer.h,s,settings,track,pack,null,{touch:useTouch,notice:'',countdown:''});
            const pixel=renderer.ctx.getImageData(Math.floor(renderer.canvas.width*.5),Math.floor(renderer.canvas.height*.53),1,1).data;
            if(!pixel[0]&&!pixel[1]&&!pixel[2])throw Error('Black frame');
            count++;
          }
        }
      }
      return count;
    },!!layout.hasTouch);
    expect(checked).toBe(240);
  }finally{await context.close();}
});
