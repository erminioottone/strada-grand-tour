import {test,expect} from '@playwright/test';

async function instrumentRace(page){
  // Inject only in this test's browser response: the deployed game has no test controls.
  await page.route('**/game.js',async route=>{
    const response=await route.fetch();
    const source=await response.text();
    const marker='function runFrame(now,r){';
    if(source.split(marker).length!==2)throw new Error('Race instrumentation point moved');
    await route.fulfill({response,body:source.replace(marker,marker+`
      const test=window.stradaTest??={};
      test.state={car:r.opts.car,stage:r.opts.stage,weather:r.opts.weather,mode:r.opts.mode,
        difficulty:r.opts.difficulty,tyres:r.opts.tyres,suspension:r.opts.suspension,dynamic:r.opts.dynamic,
        condition:conditionLabel(conditionAt(r.opts,r.state.distance,r.track.length*SEGMENT)),count:r.count,time:r.clock,distance:r.state.distance,ghostTime:r.ghost?.time??null,
        oncoming:r.roadCars?.map(c=>({id:c.trafficId,distance:c.distance}))||[],
        spinning:r.state.spinLeft>0,crash:r.state.crash??null,speed:r.state.speed,x:r.state.x};
      if(test.finishOnce&&r.count<=0){
        test.finishOnce=false;
        Object.assign(r.state,{x:0,distance:r.track.length*SEGMENT-50,speed:3900,air:0,jump:0});
      }
      if(test.jumpOnce&&r.count<=0){
        test.jumpOnce=false;
        Object.assign(r.state,{x:0,distance:124*SEGMENT+190,speed:4600,turn:0,slide:0,lateral:0,air:0,jump:0});
        for(let i=0;i<r.ai.length;i++)r.ai[i].distance=29000+i*900;
      }
      if(test.roadAt&&r.count<=0){
        Object.assign(r.state,{x:0,distance:r.track.length*SEGMENT*test.roadAt,speed:3700});
        test.roadAt=0;
      }
      if(test.trafficAt&&r.count<=0){
        Object.assign(r.state,{x:.46,distance:test.trafficAt,speed:4600});
        test.trafficAt=0;
      }
      if(r.state.crash==='traffic'&&test.crashStart==null)test.crashStart=r.state.elapsed;
      if(test.crashStart!=null&&!r.state.crash&&test.crashEnd==null)test.crashEnd=r.state.elapsed;
      if(test.hitTraffic&&r.traffic&&r.count<=0){
        test.hitTraffic=false;
        Object.assign(r.state,{x:-.53,distance:52000,speed:5950,turn:0,slide:0,lateral:0,air:0,jump:0});
        r.traffic.active=[{car:3,trafficId:'test:crash',oncoming:true,distance:52185,
          speed:2600,cruise:2600,phase:0,x:-.53}];
        r.traffic.nextAt=r.traffic.finish;
        for(let i=0;i<r.ai.length;i++)r.ai[i].distance=61000+i*900;
      }
      if(test.gripOnce&&r.count<=0){
        test.gripOnce=false;
        const bend=r.track.findIndex((s,i)=>i>100&&s.curve>1.3);
        Object.assign(r.state,{x:0,distance:bend*SEGMENT,speed:5700,turn:.70,air:0,jump:0});
      }
      if(test.dropFrame){test.dropFrame=false;throw new Error('Test renderer failure');}
      if(test.crashOnce&&r.count<=0){
        test.crashOnce=false;
        Object.assign(r.state,{x:.79,distance:52000,speed:6500,turn:1,lateral:1.75,air:0,jump:0});
        Object.assign(r.ai[0],{x:1.04,distance:52006,speed:4350,turn:-1,lateral:-.95,air:0,jump:0});
        for(let i=1;i<r.ai.length;i++)r.ai[i].distance=61000+i*900;
      }
    `)});
  });
}
async function startRivalsInRain(page){
  await page.goto('/');
  await expect(page.locator('#buildVersion')).toHaveText(/^Build [a-f0-9]{12}$/);
  await page.locator('#setupBtn').click();
  await page.getByRole('button',{name:'Florence → Brescia'}).click();
  await page.locator('#weatherOptions').getByRole('button',{name:'Rain'}).click();
  await page.locator('#modeOptions').getByRole('button',{name:'Rivals'}).click();
  await page.locator('#difficultyOptions').getByRole('button',{name:'Touring'}).click();
  await page.locator('#driveSetup').click();
  await expect.poll(()=>page.evaluate(()=>window.stradaTest?.state)).toMatchObject({
    stage:3,weather:1,mode:1,difficulty:1,
  });
}
test('Mountain Pass in Rain keeps rendering after a real sideswipe and can be rejoined',async ({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await instrumentRace(page);
  await startRivalsInRain(page);
  await page.evaluate(()=>{window.stradaTest.crashOnce=true;});
  await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.spinning)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.crash)).toBe('steer');
  const before=await page.evaluate(()=>window.stradaTest.state);
  await page.keyboard.down(before.x>0?'a':'d');
  try{await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.crash)).toBeNull();}
  finally{await page.keyboard.up(before.x>0?'a':'d');}
  await page.keyboard.down('w');
  try{await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.distance)).toBeGreaterThan(before.distance+500);}
  finally{await page.keyboard.up('w');}
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('a frame error shows a working restart instead of leaving a frozen screen',async ({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await instrumentRace(page);
  await startRivalsInRain(page);
  await page.evaluate(()=>{window.stradaTest.dropFrame=true;});
  await expect(page.getByRole('heading',{name:'Race interrupted'})).toBeVisible();
  await page.getByRole('button',{name:'Restart race'}).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const clock=await page.evaluate(()=>window.stradaTest.state.time);
  await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.time)).toBeGreaterThan(clock);
  expect(errors).toEqual([]);
});

test('phone portrait is playable and the installed manifest does not lock orientation',async ({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:4173/');
    const manifest=await page.request.get('/manifest.webmanifest');
    expect((await manifest.json()).orientation).toBeUndefined();
    await page.locator('#startBtn').tap();
    await expect(page.getByRole('button',{name:'Pause race'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Hold accelerator'})).toBeVisible();
    await page.locator('#cameraBtn').tap();
    await expect(page.locator('#race')).toHaveAttribute('data-camera','overhead');
  }finally{await context.close();}
});

test('an expired Friends lobby returns to the menu with a useful message',async ({page})=>{
  let polls=0;
  await page.route('**/api/rooms',route=>route.fulfill({status:201,json:{
    code:'ABCD2345',token:'test-token',settings:{stage:3,difficulty:1,weather:1},
  }}));
  await page.route('**/api/rooms/ABCD2345',route=>{
    polls++;
    return polls===1?route.fulfill({json:{status:'waiting',players:[{slot:1}],start:null}}):
      route.fulfill({status:410,json:{error:'This room has expired.'}});
  });
  await page.goto('/');
  await page.locator('#setupBtn').click();
  await page.locator('#modeOptions').getByRole('button',{name:'Friends'}).click();
  await page.locator('#driveSetup').click();
  await page.getByRole('button',{name:'Create room'}).click();
  await expect(page.getByRole('status')).toHaveText(/This room expired\. Create or join a new room/);
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(polls).toBe(2);
});

test('all three driving cameras stay playable in wet mountain racing with reduced motion',async ({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.emulateMedia({reducedMotion:'reduce'});
  await instrumentRace(page);
  await startRivalsInRain(page);
  await page.keyboard.down('w');
  try{
    await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.distance)).toBeGreaterThan(500);
    for(const view of ['overhead','cockpit','chase']){
      await page.keyboard.press('c');
      await expect(page.locator('#race')).toHaveAttribute('data-camera',view);
      const distance=await page.evaluate(()=>window.stradaTest.state.distance);
      await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.distance)).toBeGreaterThan(distance+400);
      await expect(page.getByRole('dialog')).not.toBeVisible();
    }
  }finally{await page.keyboard.up('w');}
  expect(errors).toEqual([]);
});

test('phone accelerates, steers and brakes without losing held touch inputs',async ({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    const page=await context.newPage();
    await instrumentRace(page);
    await page.goto('http://127.0.0.1:4173/');
    await page.locator('#setupBtn').tap();
    await page.locator('#modeOptions').getByRole('button',{name:'Time trial'}).tap();
    await page.locator('#difficultyOptions').getByRole('button',{name:'Touring'}).tap();
    await page.locator('#driveSetup').tap();
    const cdp=await context.newCDPSession(page);
    const point=async(selector,id)=>{
      const b=await page.locator(selector).boundingBox();
      return {id,x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};
    };
    const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const gas=await point('#gas',1),wheel=await point('#steering',2),brake=await point('#brake',3);
    await touch('touchStart',[gas]);
    await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.speed)).toBeGreaterThan(1600);
    await touch('touchStart',[gas,wheel]);
    await touch('touchMove',[gas,{...wheel,x:wheel.x+38}]);
    await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.x)).toBeGreaterThan(.14);
    await touch('touchEnd',[gas]);
    await touch('touchStart',[gas,brake]);
    const speed=await page.evaluate(()=>window.stradaTest.state.speed);
    await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.speed)).toBeLessThan(speed-350);
    await touch('touchEnd',[]);
    await expect(page.getByRole('dialog')).not.toBeVisible();
  }finally{await context.close();}
});

test('TV is replay-only: real ramp and finish produce highlights, then skip returns to saved results',async ({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.addInitScript(()=>localStorage.setItem('strada-camera','3'));
  await instrumentRace(page);
  await startRivalsInRain(page);
  const race=page.locator('#race');
  await expect(race).toHaveAttribute('data-camera','chase');
  for(const view of ['overhead','cockpit','chase']){
    await page.locator('#cameraBtn').click();
    await expect(race).toHaveAttribute('data-camera',view);
  }
  await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.time)).toBeGreaterThan(3.2);
  await page.evaluate(()=>{window.stradaTest.jumpOnce=true;});
  await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.distance)).toBeGreaterThan(25000);
  // Let the real ramp play through and leave a distinct finish clip.
  const jumpStart=await page.evaluate(()=>window.stradaTest.state.time);
  await expect.poll(()=>page.evaluate(()=>window.stradaTest.state.time)).toBeGreaterThan(jumpStart+2.8);
  await page.evaluate(()=>{window.stradaTest.finishOnce=true;});
  await expect(page.locator('#replayTitle')).toHaveText('Big jump');
  await expect(page.locator('#replayCount')).toHaveText('1 / 2');
  await expect(race).toHaveAttribute('data-camera','tv');
  await expect(page.locator('#cameraBtn')).not.toBeVisible();
  await expect(page.locator('#pauseBtn')).not.toBeVisible();
  await expect(page.locator('#replayTitle')).toHaveText('Finish line',{timeout:8000});
  await page.getByRole('button',{name:'Skip highlights'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog')).toContainText('1 jumps');
  expect(await page.evaluate(()=>Number(localStorage.getItem('strada-best-v2-3-0-1-1-1')))).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Watch TV highlights'}).click();
  await expect(page.locator('#replayTitle')).toHaveText('Big jump');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button',{name:'Race again'}).click();
  await expect(race).toHaveAttribute('data-camera','chase');
  await expect(page.locator('#replay')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('reduced motion goes straight to results with optional TV highlights',async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await instrumentRace(page);
  await startRivalsInRain(page);
  await page.evaluate(()=>{window.stradaTest.finishOnce=true;});
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#replay')).not.toBeVisible();
  await page.getByRole('button',{name:'Watch TV highlights'}).click();
  await expect(page.locator('#replayTitle')).toHaveText('Finish line');
  await expect(page.getByRole('dialog')).toBeVisible({timeout:8000});
});

test('selecting Dolomite snow and traffic spawns an oncoming car without affecting the race controls',async ({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await instrumentRace(page);
  await page.goto('/');
  await page.locator('#setupBtn').click();
  await page.getByRole('button',{name:'Cortina → Falzarego'}).click();
  await page.locator('#weatherOptions').getByRole('button',{name:'Snow'}).click();
  await page.locator('#trafficOptions').getByRole('button',{name:'On',exact:true}).click();
  await page.locator('#modeOptions').getByRole('button',{name:'Time trial'}).click();
  await page.locator('#difficultyOptions').getByRole('button',{name:'Touring'}).click();
  await page.locator('#driveSetup').click();
  const state=()=>page.evaluate(()=>window.stradaTest?.state);
  await expect.poll(state).toMatchObject({stage:4,weather:3,mode:0,difficulty:1,oncoming:[]});
  await page.evaluate(()=>{window.stradaTest.trafficAt=19400;});
  await expect.poll(async()=> (await state()).oncoming.length).toBe(1);
  const before=await state();
  await page.keyboard.down('w');
  try{
    await expect.poll(async()=> (await state()).distance).toBeGreaterThan(before.distance+500);
    await expect.poll(async()=> (await state()).oncoming[0]?.distance).toBeLessThan(before.oncoming[0].distance);
  }finally{await page.keyboard.up('w');}
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(errors).toEqual([]);
});

for(const difficulty of ['Explorer','Touring','Racer']){
  test('a hard traffic crash automatically rejoins in '+difficulty+' without steering or restarting',async ({page})=>{
    const errors=[];
    page.on('pageerror',error=>errors.push(String(error)));
    await instrumentRace(page);
    await page.goto('/');
    await page.locator('#setupBtn').click();
    await page.getByRole('button',{name:'Cortina → Falzarego'}).click();
    await page.locator('#weatherOptions').getByRole('button',{name:'Snow'}).click();
    await page.locator('#trafficOptions').getByRole('button',{name:'On',exact:true}).click();
    await page.locator('#difficultyOptions').getByRole('button',{name:difficulty}).click();
    await page.locator('#driveSetup').click();
    const snapshot=()=>page.evaluate(()=>window.stradaTest);
    await expect.poll(async()=> (await snapshot())?.state.count).toBeLessThan(0);
    await page.evaluate(()=>{window.stradaTest.hitTraffic=true;});
    await expect.poll(async()=> (await snapshot()).state.crash,{intervals:[30,70,100]}).toBe('traffic');
    const before=(await snapshot()).state;
    await expect.poll(async()=> (await snapshot()).crashEnd??0,{timeout:2400,intervals:[50,100]}).toBeGreaterThan(0);
    const after=await snapshot();
    expect(after.crashEnd-after.crashStart).toBeGreaterThanOrEqual(1);
    expect(after.crashEnd-after.crashStart).toBeLessThan(2);
    expect(after.state.x).toBeGreaterThan(0);
    expect(after.state.time).toBeGreaterThan(before.time+1);
    await page.keyboard.down('w');
    try{await expect.poll(async()=> (await snapshot()).state.distance).toBeGreaterThan(after.state.distance+400);}
    finally{await page.keyboard.up('w');}
    await expect(page.getByRole('dialog')).not.toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('Time Trial records a ghost, tracks its live split, and respects Off',async ({page})=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    window.ghostHUD=[];
    const original=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      if(this.canvas.id==='gameCanvas'&&/^PB [−+±]/.test(String(text))){
        window.ghostHUD.push(text);
        if(window.ghostHUD.length>10)window.ghostHUD.shift();
      }
      return original.call(this,text,...args);
    };
  });
  await instrumentRace(page);
  await page.goto('/');
  const start=async off=>{
    await page.locator('#setupBtn').click();
    await page.locator('#modeOptions').getByRole('button',{name:'Time trial'}).click();
    if(off)await page.locator('#ghostOptions').getByRole('button',{name:'Off',exact:true}).click();
    await page.locator('#driveSetup').click();
  };
  const state=()=>page.evaluate(()=>window.stradaTest?.state);
  await start(false);
  await expect.poll(async()=> (await state())?.distance??0,{timeout:8000,intervals:[100]}).toBeGreaterThan(1700);
  expect((await state()).ghostTime).toBeNull();
  await page.evaluate(()=>{window.stradaTest.finishOnce=true;});
  await expect(page.locator('#ghostSaved')).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('strada-ghost-v1')).length)).toBe(1);
  await page.locator('#againBtn').click();
  await expect.poll(async()=> (await state())?.ghostTime??0).toBeGreaterThan(0);
  await expect.poll(()=>page.evaluate(()=>window.ghostHUD.length),{timeout:8000,intervals:[100]}).toBeGreaterThan(0);
  await page.locator('#pauseBtn').click();
  await page.locator('#quitRace').click();
  await start(true);
  await page.evaluate(()=>{window.ghostHUD=[];});
  await expect.poll(async()=> (await state())?.distance??0,{timeout:8000,intervals:[100]}).toBeGreaterThan(2200);
  expect(await page.evaluate(()=>window.ghostHUD.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('the snowy Dolomite hairpin gives a visible low-grip warning on turn-in',async ({page})=>{
  await page.addInitScript(()=>{
    window.gripSeen=false;
    const original=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      if(this.canvas.id==='gameCanvas'&&String(text).startsWith('LOW GRIP'))window.gripSeen=true;
      return original.call(this,text,...args);
    };
  });
  await instrumentRace(page);
  await page.goto('/');
  await page.locator('#setupBtn').click();
  await page.getByRole('button',{name:'Cortina → Falzarego'}).click();
  await page.locator('#weatherOptions').getByRole('button',{name:'Snow'}).click();
  await page.locator('#modeOptions').getByRole('button',{name:'Time trial'}).click();
  await page.locator('#difficultyOptions').getByRole('button',{name:'Touring'}).click();
  await page.locator('#driveSetup').click();
  await expect.poll(()=>page.evaluate(()=>window.stradaTest?.state.count??3)).toBeLessThan(-.8);
  await page.keyboard.down('d');
  try{
    await page.evaluate(()=>{window.stradaTest.gripOnce=true;});
    await expect.poll(()=>page.evaluate(()=>window.gripSeen)).toBe(true);
  }finally{await page.keyboard.up('d');}
});

test('Grand Tour passport survives reload and cancellation, completes five stages and saves the trophy',async ({page})=>{
  test.setTimeout(100000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.emulateMedia({reducedMotion:'reduce'});await instrumentRace(page);
  await page.goto('/');
  await page.locator('#garageNav').click();
  await page.getByRole('button',{name:'Choose Enzo'}).click();
  await page.getByRole('button',{name:'Rain tread'}).click();
  await page.getByRole('button',{name:'Firm',exact:true}).click();
  await page.locator('#garageBack').click();
  await page.locator('#setupBtn').click();
  await page.getByRole('button',{name:'Changing',exact:true}).click();
  await page.locator('#setupBack').click();
  await page.locator('#cupBtn').click();
  await expect(page.getByRole('dialog')).toContainText('Stage 1 of 5');
  await expect(page.locator('.passport li')).toHaveCount(5);
  await page.locator('#startTour').click();
  const state=()=>page.evaluate(()=>window.stradaTest?.state);
  await expect.poll(state).toMatchObject({stage:0,car:5,weather:0,dynamic:1,tyres:1,suspension:1,mode:3});
  await page.evaluate(()=>{window.stradaTest.finishOnce=true;});
  await expect(page.locator('#againBtn')).toBeVisible();
  await expect(page.locator('#againBtn')).toHaveText(/Next stage/);
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('strada-tour-v2')));
  expect(await saved()).toMatchObject({round:1,car:5,total:5,dynamic:1,tyres:1,suspension:1});
  await page.locator('#garageBtn').click();
  await page.reload();
  await page.locator('#cupBtn').click();
  await expect(page.getByRole('dialog')).toContainText('Stage 2 of 5');
  await page.locator('#resetTour').click();
  await page.locator('#cancelTour').click();
  expect((await saved()).round).toBe(1);
  await page.locator('#startTour').click();
  await expect.poll(state).toMatchObject({stage:1,dynamic:1,tyres:1,suspension:1});
  await page.locator('#pauseBtn').click();
  await page.locator('#quitRace').click();
  expect((await saved()).round).toBe(1);
  await page.locator('#cupBtn').click();await page.locator('#startTour').click();
  for(let stage=1;stage<5;stage++){
    await expect.poll(state).toMatchObject({stage,dynamic:1,tyres:1,suspension:1});
    await page.evaluate(()=>{window.stradaTest.finishOnce=true;});
    if(stage<4){
      await expect.poll(async()=> (await saved())?.round).toBe(stage+1);
      await expect(page.locator('#againBtn')).toBeVisible();
      await expect(page.locator('#againBtn')).toHaveText(/Next stage/);
      await page.locator('#againBtn').click();
    }
  }
  await expect(page.locator('#earnedTrophy')).toContainText('Saved in your trophy cabinet');
  expect(await saved()).toBeNull();
  expect(await page.evaluate(()=>localStorage.getItem('strada-tour-v2'))).toBe('null');
  const earned=await page.evaluate(()=>JSON.parse(localStorage.getItem('strada-trophies-v1')));
  expect(earned[0]).toMatchObject({car:5,place:1,points:60,total:5});
  await page.locator('#garageBtn').click();await page.reload();await page.locator('#cupBtn').click();
  await page.locator('#trophyCabinet').click();
  await expect(page.getByRole('dialog')).toContainText('Gold');
  await expect(page.getByRole('dialog')).toContainText('60 points');
  expect(errors).toEqual([]);
});

test('changing road conditions are visible in every driving camera, pause and replay reuse the route location',async ({page})=>{
  test.setTimeout(65000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.emulateMedia({reducedMotion:'reduce'});await instrumentRace(page);
  await page.goto('/');
  await page.locator('#setupBtn').click();
  await page.getByRole('button',{name:'Cortina → Falzarego'}).click();
  await page.getByRole('button',{name:'Changing',exact:true}).click();
  await page.locator('#trafficOptions').getByRole('button',{name:'On',exact:true}).click();
  await page.locator('#modeOptions').getByRole('button',{name:'Time trial'}).click();
  await page.locator('#driveSetup').click();
  const state=()=>page.evaluate(()=>window.stradaTest?.state);
  await expect.poll(state).toMatchObject({stage:4,dynamic:1});
  await page.evaluate(()=>{window.stradaTest.roadAt=.23;});
  await expect.poll(state).toMatchObject({condition:'Wet patch',dynamic:1});
  for(const view of ['overhead','cockpit','chase']){
    await page.locator('#cameraBtn').click();
    await expect(page.locator('#race')).toHaveAttribute('data-camera',view);
    await expect.poll(state).toMatchObject({condition:'Wet patch'});
  }
  await page.locator('#pauseBtn').click();
  const paused=await state();
  await page.waitForTimeout(300);
  expect((await state()).distance).toBe(paused.distance);
  await page.locator('#resumeBtn').click();
  await page.evaluate(()=>{window.stradaTest.roadAt=.56;});
  await expect.poll(state).toMatchObject({condition:'Gravel'});
  await page.evaluate(()=>{window.stradaTest.roadAt=.73;});
  await expect.poll(state).toMatchObject({condition:'Rain front'});
  await page.evaluate(()=>{window.stradaTest.finishOnce=true;});
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(()=>Number(localStorage.getItem('strada-best-v2-4-0-0-0-0-traffic-tour2-0-0-1')))).toBeGreaterThan(0);
  await page.locator('#watchHighlights').click();
  await expect(page.locator('#race')).toHaveAttribute('data-camera','tv');
  await page.getByRole('button',{name:'Skip highlights'}).click();
  expect(errors).toEqual([]);
});


test('legacy tour migration, rollback save writes and intentional restart preserve the newer slot',async ({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const old={round:2,car:3,difficulty:1,weather:1,scores:[24,18,14,10,6,2],standing:[0,1,2,3,4,5]};
  await page.goto('/');
  await page.evaluate(c=>localStorage.setItem('strada-tour-v1',JSON.stringify(c)),old);
  await page.reload();await page.locator('#cupBtn').click();
  await expect(page.getByRole('dialog')).toContainText('Stage 3 of 4');
  const current=()=>page.evaluate(()=>localStorage.getItem('strada-tour-v2'));
  expect(JSON.parse(await current())).toMatchObject({total:4,round:2,car:3});
  await page.locator('#resetTour').click();await page.locator('#confirmTour').click();
  // Explicit restart is authoritative even though the old slot still exists.
  expect(await current()).toBe('null');
  await page.reload();await page.locator('#cupBtn').click();
  await expect(page.getByRole('dialog')).toContainText('Stage 1 of 5');
  const fifth={version:2,total:5,round:4,car:5,weather:1,difficulty:1,tyres:2,suspension:1,dynamic:1,traffic:1,
    scores:[36,28,20,12,4,48],standing:[5,0,1,2,3,4],legs:Array.from({length:4},(_,stage)=>({stage,place:1,time:90+stage}))};
  await page.evaluate(c=>localStorage.setItem('strada-tour-v2',JSON.stringify(c)),fifth);
  await page.reload();await page.locator('#cupBtn').click();
  await expect(page.getByRole('dialog')).toContainText('Stage 5 of 5');
  // Simulate the old build starting a brand new four-leg tour after rollback.
  const legacyStart={round:0,car:0,weather:0,difficulty:0,scores:[0,0,0,0,0,0],standing:[0,1,2,3,4,5]};
  await page.evaluate(c=>localStorage.setItem('strada-tour-v1',JSON.stringify(c)),legacyStart);
  await page.reload();await page.locator('#cupBtn').click();
  await expect(page.getByRole('dialog')).toContainText('Stage 5 of 5');
  expect(JSON.parse(await current())).toEqual(fifth);
  await page.locator('#resetTour').click();await page.locator('#confirmTour').click();
  await page.reload();await page.locator('#cupBtn').click();
  await expect(page.getByRole('dialog')).toContainText('Stage 1 of 5');
  expect(await current()).toBe('null');
  expect(errors).toEqual([]);
});
