import {CARS,RIVAL_STYLES,STAGES,WEATHER,DIFFICULTIES,MODES,POINTS,SEGMENT,buildTrack,startDriver,createRivals,stepPhysics,updateRivals,raceOrder,formatTime,resolveContacts,cornerNote} from './data.js';
import {Renderer} from './render.js';
import {drawMenu} from './menu.js';
import {drawHUD,place} from './hud.js';
import {Sound} from './audio.js';
import {controls} from './controls.js';
import {FriendRace} from './friends.js';
import {RaceHighlights,REPLAY_LABELS,replayFrame} from './replay.js';
import {createTraffic,updateTraffic} from './traffic.js';
import {conditionAt,conditionLabel,dynamicEnabled} from './conditions.js';
import {TYRES,SUSPENSION,DRIVER_FEEL,setupSuffix} from './tuning.js';
import {TOUR_ARCHIVE,startTour,loadTour,saveTour,tourOptions,finishLeg,tourMedal,readTrophies,awardTrophy} from './tour.js';
import {GHOST_ARCHIVE,GhostRecorder,ghostKey,lookupGhost,saveGhostBest,ghostAt,ghostSplit} from './ghost.js';

const $=id=>document.getElementById(id);
const modal=$('modal'),audio=new Sound();
const standalone=location.protocol==='file:'||document.documentElement.hasAttribute('data-offline');
const coarse=matchMedia('(any-pointer: coarse)');
const touch=()=>coarse.matches||navigator.maxTouchPoints>0;
const read=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem('strada-'+key))??fallback;}catch{return fallback;}};
function save(key,value){
  try{
    if(value===null)localStorage.removeItem('strada-'+key);
    else localStorage.setItem('strada-'+key,JSON.stringify(value));
    return true;
  }catch{return false;}
}
const valid=(n,len)=>Number.isInteger(n)&&n>=0&&n<len;
const config={car:0,stage:0,difficulty:0,weather:0,mode:1,traffic:0,ghost:0,tyres:0,suspension:0,dynamic:0};
const stored=read('settings',{});
for(const [key,n] of Object.entries({car:CARS.length,stage:STAGES.length,weather:WEATHER.length,difficulty:DIFFICULTIES.length,mode:standalone?2:3,traffic:2,ghost:3,tyres:TYRES.length,suspension:SUSPENSION.length,dynamic:2})){
  if(valid(stored[key],n))config[key]=stored[key];
}
function compatibleFriends(){
  if(config.mode===2){if(config.stage>=4)config.stage=3;if(config.weather>=3)config.weather=1;}
}
compatibleFriends();
const tourStorage={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)};
let cup=loadTour(tourStorage);
let trophies=readTrophies(read(TOUR_ARCHIVE,[]));
let race=null,room=null,renderer,frameId,hot='',art,dialogClose,toastTimer;
const views=['Chase','Overhead','Cockpit'];
const REPLAY_VIEW=3;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let view=read('camera',0);
if(!valid(view,views.length))view=0;
function syncCamera(){
  const b=$('cameraBtn');
  $('race').dataset.camera=views[view].toLowerCase();
  b.innerHTML=views[view].toUpperCase()+' <kbd>C</kbd>';
  b.setAttribute('aria-label','Camera: '+views[view]+'. Change camera (C)');
  $('cameraStatus').textContent=views[view]+' camera';
}
function changeCamera(){
  if(!race||race.finished)return;
  view=(view+1)%views.length;
  save('camera',view);syncCamera();
}
$('cameraBtn').onclick=changeCamera;
syncCamera();
const keys=controls({active:()=>race&&!race.finished&&!modal.open,pause,close:closeDialog,changeCamera});
const avatar=id=>'style="--pos:'+((id%3)*50)+'% '+(id>2?100:0)+'%"';
const stageArt=index=>{const i=STAGES[index].art??index;return 'style="--x:'+['16%','17%','78%','61%'][i]+';--y:'+i*100/3+'%"';};
const shot=i=>'<div class="scenic" '+stageArt(i)+'><h3>'+STAGES[i].name+'</h3></div>';
const primary=(id,label)=>'<button class="primary" id="'+id+'">'+label+' &nbsp;›</button>';
const secondary=(id,label)=>'<button class="secondary" id="'+id+'">'+label+'</button>';
const actions=(a,b)=>'<div class="actions">'+a+b+'</div>';
function toast(text){
  $('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,3500);
}
function show(title,kicker,html,onClose=hide,wide=false){
  dialogClose=onClose;
  modal.classList.toggle('wide',wide);
  $('modalContent').innerHTML='<span class="eyebrow">'+kicker+'</span><h2 id="modalTitle">'+title+'</h2>'+html;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  $('closeModal').focus({preventScroll:true});
}
function hide(){
  if(modal.open)modal.close();
  dialogClose=null;
}
function closeDialog(){(dialogClose||hide)();}
$('closeModal').onclick=closeDialog;
modal.addEventListener('cancel',e=>{e.preventDefault();closeDialog();});
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();
});

function loadPicture(name){
  return new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>resolve(null);
    img.src='/media/'+name+'.webp';
  });
}
function home(){
  if(!art||race)return;
  const screen=$('titleCanvas'),w=innerWidth,h=innerHeight;
  const d=Math.min(devicePixelRatio||1,2,2480/Math.max(w,h));
  if(screen.width!==Math.round(w*d)||screen.height!==Math.round(h*d)){
    screen.width=Math.round(w*d);screen.height=Math.round(h*d);
  }
  const g=screen.getContext('2d');g.setTransform(d,0,0,d,0,0);
  const hits=drawMenu(g,w,h,art,config,{hot,cup,sound:audio.enabled,full:!!document.fullscreenElement});
  const names={startBtn:config.mode===2?'Friends':'Race now',cupBtn:cup?'Resume tour':'Grand Tour',
    currentCar:'Driver, '+CARS[config.car].name,currentTrack:'Stage, '+STAGES[config.stage].name,
    currentMode:'Mode, '+MODES[config.mode],currentPace:'Difficulty, '+DIFFICULTIES[config.difficulty].name,
    soundBtn:audio.enabled?'Turn sound off':'Turn sound on',
    fullscreenBtn:document.fullscreenElement?'Leave fullscreen':'Enter fullscreen'};
  for(const btn of $('menu').children){
    const rect=hits[btn.id];btn.hidden=!rect;
    if(names[btn.id])btn.setAttribute('aria-label',names[btn.id]);
    if(rect){
      const [x,y,w,h]=rect;
      Object.assign(btn.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
    }
  }
  $('loading').hidden=true;
}
for(const btn of $('menu').children){
  for(const type of ['pointerenter','focus'])btn.addEventListener(type,()=>{hot=btn.id;home();});
  for(const type of ['pointerleave','blur'])btn.addEventListener(type,()=>{hot='';home();});
}
function choose(key,value){
  config[key]=value;compatibleFriends();save('settings',config);home();
  audio.chime(450+value*75,.09);
}
function sound(){
  try{audio.toggle();if(!audio.ctx)toast('Sound is unavailable in this browser.');}
  catch{toast('Sound is unavailable in this browser.');}
  home();
}
$('soundBtn').onclick=sound;
$('fullscreenBtn').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
    else toast('Use Add to Home Screen for a full screen view.');
  }catch{toast('Full screen is unavailable here.');}
};
document.addEventListener('fullscreenchange',home);
function choices(key,title,items){
  return '<fieldset><legend>'+title+'</legend><div class="choices" id="'+key+'Options" data-key="'+key+'">'+
    items.map((item,i)=>'<button data-value="'+i+'">'+item.name+'</button>').join('')+'</div></fieldset>';
}
function garage(){
  const cars=CARS.map((c,i)=>`<button class="driver" data-id="${i}" aria-label="Choose ${c.name}">
    <i ${avatar(i)}></i><strong>${c.name}</strong><span>#${c.no}</span></button>`).join('');
  show('Choose your driver','Garage   /   All six unlocked',
    '<div class="roster" id="carOptions">'+cars+'</div><div class="driver-info" id="driverInfo" aria-live="polite"></div>'+
    '<section class="garage-setup"><h3>Touring setup</h3><div class="group">'+
    choices('tyres','Tyres',TYRES)+choices('suspension','Suspension',SUSPENSION)+'</div><p class="hint" id="tuningHelp"></p></section>'+
    actions(secondary('garageBack','Main menu'),primary('driveCar',config.mode===2?'Play together':'Race now')),hide,true);
  function details(){
    for(const b of $('carOptions').children)pressed(b,+b.dataset.id===config.car);
    const c=CARS[config.car],feel=DRIVER_FEEL[config.car];
    const meter=(title,value)=>`<div class="bar">${title}<b><i style="width:${value}%"></i></b></div>`;
    $('driverInfo').innerHTML='<div><h3>'+c.name+' · '+c.role+'</h3><p>“'+c.line+'”</p><p>Rival style: '+RIVAL_STYLES[config.car].name+'</p></div><div>'+
      meter('Speed',Math.round(54+310*(c.pace-.9)))+meter('Grip',Math.round(55+129*(c.grip-.88)))+
      meter('Acceleration',Math.round(63+180*(feel.accel-1)))+meter('Braking',Math.round(63+180*(feel.brake-1)))+
      meter('Drift',Math.round(62+180*(feel.drift-1)))+'</div>';
    for(const key of ['tyres','suspension'])for(const b of $(key+'Options').children){
      pressed(b,+b.dataset.value===config[key]);b.disabled=config.mode===2;
    }
    $('tuningHelp').textContent=config.mode===2?'Friends uses the original shared setup. Your solo touring setup is saved.':
      TYRES[config.tyres].desc+' '+SUSPENSION[config.suspension].desc;
  }
  for(const b of $('carOptions').children)b.onclick=()=>{choose('car',+b.dataset.id);details();};
  for(const key of ['tyres','suspension'])for(const b of $(key+'Options').children)b.onclick=()=>{choose(key,+b.dataset.value);details();};
  details();$('garageBack').onclick=hide;$('driveCar').onclick=quickRace;
}
function pressed(b,val){
  b.classList.toggle('selected',val);
  b.setAttribute('aria-pressed',String(val));
}
$('garageNav').onclick=$('currentCar').onclick=garage;
function setup(){
  const routes=STAGES.map((s,i)=>`<button class="route" ${stageArt(i)} data-value="${i}" aria-label="${s.name}">
    <strong>${s.short}</strong><span>0${i+1}</span></button>`).join('');
  function group(key,title,items){
    const list=items.map((v,i)=>'<button data-value="'+i+'">'+v+'</button>').join('');
    return `<fieldset><legend>${title}</legend><div class="choices" data-key="${key}" id="${key}Options">${list}</div></fieldset>`;
  }
  show('Race setup','Quick race   /   Italy',
    '<div class="routes" id="stageOptions" data-key="stage">'+routes+'</div><p id="routeInfo"></p>'+
    '<div class="group">'+group('weather','Weather',WEATHER.map(w=>w.name))+
    group('mode','Race mode',MODES.slice(0,standalone?2:3))+'</div>'+
    '<div class="group">'+group('difficulty','Difficulty',DIFFICULTIES.map(d=>d.name))+
    group('traffic','Oncoming traffic',['Off','On'])+'</div>'+
    group('dynamic','Road conditions',['Fixed','Changing'])+'<small>Changing: weather fronts, wet patches and gravel sections appear at fixed locations. Available in solo races.</small>'+
    '<div id="ghostSetup">'+group('ghost','Time Trial ghost',['Auto','On','Off'])+'<small>Auto shows your ghost and split on desktop, with a clear road on touchscreens.</small></div>'+
    '<p class="hint" id="difficultyHelp"></p>'+actions(secondary('setupBack','Main menu'),primary('driveSetup','Race now')),hide,true);
  function details(){
    $('ghostSetup').hidden=config.mode!==0;
    for(const list of modal.querySelectorAll('[data-key]')){
      for(const b of list.children){
        const {key}=list.dataset, value=+b.dataset.value;
        pressed(b,value===config[key]);
        b.disabled=config.mode===2&&((key==='stage'&&value>=4)||(key==='weather'&&value>=3)||key==='traffic'||key==='dynamic');
      }
    }
    const s=STAGES[config.stage];
    $('routeInfo').innerHTML='<b>'+s.name+'</b> · '+s.desc;
    $('difficultyHelp').textContent=DIFFICULTIES[config.difficulty].help+
      (config.mode===2?' Snow, Dolomite Switchbacks, traffic and changing road conditions are available in solo races.':
        config.traffic?' Keep right when you see oncoming traffic on the radar.':
        config.weather===3?' Snow reduces braking and corner grip. Lift early and steer gently.':'');
    $('driveSetup').textContent=['Start time trial  ›','Race rivals  ›','Play together  ›'][config.mode];
  }
  for(const list of modal.querySelectorAll('[data-key]')){
    for(const b of list.children)b.onclick=()=>{choose(list.dataset.key,+b.dataset.value);details();};
  }
  details();$('driveSetup').onclick=quickRace;$('setupBack').onclick=hide;
}
for(const id of ['setupBtn','currentTrack','currentMode','currentPace'])$(id).onclick=setup;

function help(){
  show('How to play','Strada   /   Driving school',`
    <div class="facts">
      <div><b>Steer</b>Use ← → or A and D. On a touchscreen, drag the wheel with your right thumb. Lift to straighten.</div>
      <div><b>Gas and brake</b>Use W / ↑ to accelerate and S / ↓ to brake, or hold the pedals. Explorer accelerates for you. Choose Touring or Racer for manual throttle.</div>
      <div><b>Drift and draft</b>Turn while holding Shift or Drift. On touch, hold Drift with a spare finger while turning. Follow close behind a rival for a slipstream.</div>
      <div><b>Boost</b>Hold Space or Boost. Drifting, slipstreaming and gold stars refill your turbo. Blue pads give free speed.</div>
      <div><b>Camera</b>Press C or tap the camera button to cycle Chase, Overhead and Cockpit. TV highlights play after the finish. Portrait and landscape both work.</div>
      <div><b>Oncoming traffic</b>Turn it on in Race Setup for a solo challenge. Orange triangles on the radar mark civilian cars. Keep right when they approach.</div>
      <div><b>Gamepad</b>Use the left stick or D-pad to steer, right trigger for gas, left trigger to brake, A (Cross) to boost and X (Square) to drift.</div>
      <div><b>Read the road</b>Look for the turn arrows below the progress bar. When they say Brake, slow before the bend. A Low Grip cue or tire sound means ease off the gas.</div>
      <div><b>After a big crash</b>Explorer returns your car to a clear lane automatically. In Touring and Racer, steer toward the road, then accelerate. The race clock keeps running.</div>
      <div><b>Chase your best</b>Complete a Time Trial to save a local ghost for that exact setup. Compare live splits or hide it in Race Setup.</div>
      <div><b>Take flight</b>Hit the gold ramps at speed. A clean landing gives you an extra burst of turbo.</div>
      <div><b>Win the tour</b>Score points across five Italian stages, ending in the Dolomites. Each stage is saved on this device; finish to earn a cabinet medal. Press Escape or Ⅱ to pause a solo race.</div>
      <div><b>Touring setup</b>Choose road, rain or touring tread and standard, firm or soft suspension in Garage for solo driving.</div>
      <div><b>Changing road</b>Optional weather fronts, damp patches and stretches of loose gravel affect grip. The same conditions apply to every driver along the route.</div>
    </div>`+primary('helpDone','Got it')+'<button class="text-button" id="parentsBtn">For grown-ups</button>',hide,true);
  $('helpDone').onclick=hide;
  $('parentsBtn').onclick=()=>{
    show('For grown-ups','Strada   /   Family play',
      '<p>All six drivers and all five routes are unlocked. There are no ads, purchases, profiles or chat. Every stage is a fictional closed road.</p>'+
      '<p>Best times, ghosts, the current tour, trophies and your settings stay on this device. Explorer is a good starting point for younger drivers.</p>'+
      (standalone?'<p>This edition works offline. The hosted game also supports private two-player rooms.</p>':
      '<p>Choose Friends in Race setup and share the invitation code only with someone you know. There is no public matching. Online rooms store race positions and expire after 30 minutes. The next room creation clears expired rooms.</p>')+
      '<p>Strada uses original characters and artwork. Barlow Condensed is provided under the SIL Open Font License.</p>'+
      secondary('eraseTimes','Clear best times')+secondary('helpBack','Back to controls'));
    $('helpBack').onclick=help;
    $('eraseTimes').onclick=()=>{
      try{
        Object.keys(localStorage).filter(k=>k.startsWith('strada-best-')).forEach(k=>localStorage.removeItem(k));
        localStorage.removeItem('strada-'+GHOST_ARCHIVE);
        $('eraseTimes').textContent='Best times and ghosts cleared';
      }catch{$('eraseTimes').textContent='Storage unavailable';}
    };
  };
}
$('helpBtn').onclick=help;
function standings(c){
  return '<div class="standings">'+c.standing.map((id,i)=>
    `<div class="${c.car===id?'mine':''}"><b>${i+1}</b><i class="portrait" ${avatar(id)}></i>
    <b>${CARS[id].name}${id===c.car?' · You':''}</b><span class="rank">${c.scores[id]} pts</span></div>`).join('')+'</div>';
}
function startRound(){
  if(!cup){cup=startTour(config);saveTour(tourStorage,cup);}
  startRace(tourOptions(cup));
}
function passport(c){
  return '<ol class="passport" aria-label="Tour route passport">'+STAGES.slice(0,c.total).map((stage,i)=>{
    const leg=c.legs.find(record=>record.stage===i);
    const status=i<c.round?(leg?place(leg.place)+' · '+formatTime(leg.time):'Completed'):
      i===c.round?'NEXT STAGE':'Upcoming';
    return '<li class="'+(i<c.round?'completed':i===c.round?'next':'')+'"><b>0'+(i+1)+'</b><span>'+stage.name+'<small>'+stage.short+'</small></span><strong>'+status+'</strong></li>';
  }).join('')+'</ol>';
}
function trophyCabinet(){
  const cards=trophies.length?trophies.map(t=>'<div class="trophy"><b>'+tourMedal(t.place)+'</b><span>'+
    CARS[t.car].name+' · '+DIFFICULTIES[t.difficulty].name+'</span><small>'+t.total+' stages · '+t.points+' points · '+place(t.place)+'</small></div>').join(''):'<p>No tours completed yet. Finish a Grand Tour to earn your first medal.</p>';
  show('Trophy cabinet','Grand Tour / Honours', '<div class="trophies">'+cards+'</div>'+secondary('backToTour','Back to the tour'),tour);
  $('backToTour').onclick=tour;
}
function tour(){
  const i=cup?.round||0,c=cup||startTour(config);
  show('Grand Tour','Italian tour / Stage '+(i+1)+' of '+c.total,
    shot(i)+'<p><b>'+CARS[c.car].name+'</b> · '+DIFFICULTIES[c.difficulty].name+' · '+WEATHER[c.weather].name+
    (c.dynamic?' / changing conditions':'')+'<br>'+TYRES[c.tyres].name+' · '+SUSPENSION[c.suspension].name+'</p>'+
    primary('startTour',i?'Continue to '+STAGES[i].short:'Start the tour')+
    passport(c)+(cup&&i?standings(cup):'<p>Earn <b>12, 9, 7, 5, 3 or 1 point</b> at each finish. Ties go to the better finish in the latest race. From lakeside roads to the alpine pass, the stages become longer and more technical.</p>')+
    secondary('trophyCabinet','Trophy cabinet')+
    (cup?'<button class="text-button" id="resetTour">Start a new tour</button>':'<p class="hint">Choose a driver and the touring setup in Garage. Set weather, difficulty and road conditions in Race setup. Your choices are fixed for this tour.</p>'));
  $('startTour').onclick=startRound;
  $('trophyCabinet').onclick=trophyCabinet;
  if(cup)$('resetTour').onclick=()=>{
    show('Restart the tour?','Grand Tour','<p>Starting again clears the points from this tour. Your best times and earned trophies stay saved.</p>'+
      actions(secondary('cancelTour','Keep tour'),primary('confirmTour','Restart')),tour);
    $('cancelTour').onclick=tour;$('confirmTour').onclick=()=>{cup=null;saveTour(tourStorage,null);home();tour();};
  };
}
$('cupBtn').onclick=tour;
function quickRace(){if(config.mode===2)friends();else startRace({...config});}
$('startBtn').onclick=quickRace;

function leave(){
  if(room)room.leave();
  room=null;hide();
}
function friends(){
  if(standalone)return setup();
  show('Play together','Friends   /   Two drivers',
    '<p>Create a room or enter your friend’s code. The host chooses the stage, weather and difficulty. Share your code only with someone you know.</p>'+
    primary('createRoom','Create room')+'<p>Already have a code?</p>'+
    '<label class="eyebrow" for="joinCode">Invitation code</label><input id="joinCode" class="room-input" maxlength="8" autocomplete="off" placeholder="ABCD2345" spellcheck="false">'+
    secondary('joinRoom','Join room')+'<p class="error-text" id="roomError" role="status"></p>',leave);
  async function enter(code){
    if(room)return;
    $('createRoom').disabled=$('joinRoom').disabled=true;
    const current=room=new FriendRace(roomChanged);
    try{
      await current.enter(config,code);
      if(room!==current||race)return;
      show(current.slot===1?'Invite a friend':'On the grid','Friends   /   Invitation code',
        '<div class="room-code">'+current.code+'</div>'+actions(secondary('copyCode','Copy code'),secondary('leaveRoom','Leave room'))+
        '<p id="lobbyState" class="room-state" role="status"></p>'+shot(current.settings.stage)+
        (current.slot===1?primary('launchRoom','Start race'):'')+'<p class="error-text" id="roomError"></p>',leave);
      $('copyCode').onclick=async()=>{
        try{await navigator.clipboard.writeText(current.code);$('copyCode').textContent='Copied!';}
        catch{if($('roomError'))$('roomError').textContent='Select the code above to copy it.';}
      };
      $('leaveRoom').onclick=leave;
      if($('launchRoom'))$('launchRoom').onclick=async()=>{
        $('launchRoom').disabled=true;
        try{await current.launch();}catch(e){if($('roomError'))$('roomError').textContent=e.message;}
      };
      roomChanged(current);
    }catch(e){
      if(room!==current)return;
      room=null;
      $('roomError').textContent=e.message;
      $('createRoom').disabled=$('joinRoom').disabled=false;
    }
  }
  $('createRoom').onclick=()=>enter('');
  $('joinRoom').onclick=()=>{
    const code=$('joinCode').value.trim().toUpperCase();
    if(!/^[A-HJ-NP-Z2-9]{8}$/.test(code)){$('roomError').textContent='Enter the eight-character invitation code.';return;}
    enter(code);
  };
  $('joinCode').onkeydown=e=>{if(e.key==='Enter')$('joinRoom').click();};
}
function roomClosedText(current){
  if(current.closeReason==='expired')return 'This room expired. Create or join a new room.';
  if(current.closeReason==='missing')return 'This room is no longer available. Create or join a new room.';
  if(current.closeReason==='session')return 'Your room session ended. Create or join a new room.';
  return 'Your friend left the room.';
}
function roomChanged(current){
  if(current!==room)return;
  if(current.closed&&!race){leave();toast(roomClosedText(current));return;}
  if(current.start&&!race){
    startRace({...current.settings,car:config.car,mode:2});
    return;
  }
  if(!race&&$('lobbyState')){
    $('lobbyState').textContent=current.offline?'Reconnecting…':!current.other?'Waiting for one more driver…':
      current.slot===1?'Both drivers are ready.':'Waiting for the host to start…';
    if($('launchRoom'))$('launchRoom').disabled=!current.other||current.offline;
  }
  if(race?.finished&&$('onlineResult')){
    const {mine,other}=current;
    let message='Waiting for your friend to finish…';
    if(mine?.finished&&other?.finished){
      const delta=mine.elapsed-other.elapsed;
      message=Math.abs(delta)<.15?'Photo finish!':(delta<0?'You won by ':'Your friend won by ')+Math.abs(delta).toFixed(1)+' seconds.';
    }else if(current.closed)message=roomClosedText(current)+' Your local time is shown.';
    else if(current.offline)message='Reconnecting… Your local time is shown.';
    $('onlineResult').textContent=message;
  }
}

function layout(){
  if(!race){home();return;}
  renderer.resize();
  race.pauseBottom=$('pauseBtn').getBoundingClientRect().bottom;
  $('touch').hidden=!touch()||!!race.replay;
  $('race').classList.toggle('touch-race',touch());
}
window.addEventListener('resize',layout);
coarse.addEventListener?.('change',layout);
function startRace(opts){
  hide();keys.reset();cancelAnimationFrame(frameId);
  $('garage').hidden=true;$('race').hidden=false;
  $('gameCanvas').focus({preventScroll:true});
  $('pauseBtn').innerHTML=room?'<span class="pause-icon" aria-hidden="true">×</span> Leave':'<span class="pause-icon pause-bars" aria-hidden="true"></span> Pause';
  $('pauseBtn').setAttribute('aria-label',room?'Leave friend race':'Pause race');
  const rivals=opts.mode===1||opts.mode===3;
  const ai=rivals?createRivals(opts.car):[];
  if(!renderer)renderer=new Renderer($('gameCanvas'),art.panorama);
  renderer.resetMotion();syncCamera();
  const t=performance.now();
  const track=buildTrack(opts.stage);
  const state=startDriver(room?(room.slot===1?-.46:.46):opts.traffic===1?.46:rivals?-.46:0);
  const trial=opts.mode===0;
  race={opts,ai,track,state,ghost:trial?lookupGhost(read(GHOST_ARCHIVE,[]),ghostKey(opts),track.length*SEGMENT):null,
    ghostRecord:trial?new GhostRecorder(state):null,
    count:3,clock:0,last:t,paused:false,finished:false,prevCount:0,position:ai.length||1,
    effect:'',effectUntil:0,notice:'',noticeUntil:0,speaker:null,chatAfter:5,contacts:new Set(),highlights:new RaceHighlights(),moments:new Set(),traffic:opts.traffic===1&&!room?createTraffic(track,opts.stage):null,roadCars:[]};
  layout();
  if(audio.enabled)audio.ctx.resume().catch(()=>{});
  frameId=requestAnimationFrame(frame);
}
function pause(){
  if(!race||race.finished||race.paused||modal.open)return;
  keys.reset();audio.stop();
  if(room){
    show('Leave this race?','Friends','<p>The race clock keeps running for both drivers.</p>'+
      actions(secondary('quitRace','Leave race'),primary('resumeBtn','Keep driving')));
    $('resumeBtn').onclick=hide;
  }else{
    race.paused=true;
    show('Pit stop','Race paused',shot(race.opts.stage)+
      '<p>Hold Shift as you turn to drift. Hold Space to use your boost.</p>'+
      (race.opts.mode===3?'<p>Quit or restart this stage safely. Completed stages and points remain saved.</p>':'')+
      primary('resumeBtn','Resume')+actions(secondary('retryBtn','Restart'),secondary('quitRace','Quit race'))+
      '<button class="text-button" id="raceSound">Sound '+(audio.enabled?'on':'off')+'</button>',resume);
    $('resumeBtn').onclick=resume;$('retryBtn').onclick=()=>startRace(race.opts);
    $('raceSound').onclick=()=>{sound();$('raceSound').textContent='Sound '+(audio.enabled?'on':'off');};
  }
  $('quitRace').onclick=returnHome;
}
function resume(){
  hide();
  if(!race)return;
  race.last=performance.now();race.paused=false;
  $('gameCanvas').focus({preventScroll:true});
}
$('pauseBtn').onclick=pause;
function blurGame(){
  keys.reset();audio.stop();
  if(race&&!room&&!race.finished)pause();
}
window.addEventListener('blur',blurGame);
document.addEventListener('visibilitychange',()=>{if(document.hidden)blurGame();else if(race)race.last=performance.now();});
function returnHome(){
  cancelAnimationFrame(frameId);keys.reset();audio.stop();leave();race=null;
  $('race').hidden=true;$('garage').hidden=false;hot='';
  try{screen.orientation?.unlock?.();}catch{}
  home();$('startBtn').focus({preventScroll:true});
}
function announce(text,seconds=1.7,speaker=null){
  race.notice=text;race.noticeUntil=race.clock+seconds;race.speaker=speaker;
}
function say(id,line){
  if(race.clock<race.chatAfter||race.noticeUntil>race.clock)return;
  announce(line,2.4,id);
  race.chatAfter=race.clock+9;
}
function advance(dt,inp,remote){
  const r=race;
  const before=r.state;
  const oncoming=r.roadCars=r.traffic?updateTraffic(r.traffic,before,dt,r.track):[];
  const others=room?remote:oncoming.length?[...r.ai,...oncoming]:r.ai;
  const s=r.state=stepPhysics(before,inp,r.opts,dt,r.track,others);
  if(s.event==='ramp')r.moments.add('jump');
  if(r.ai.length)updateRivals(r.ai,s,r.opts,dt,r.track,oncoming);
  if(others.length&&!room){
    const condition=conditionAt(r.opts,s.distance,r.track.length*SEGMENT);
    const impact=resolveContacts(s,others,r.contacts,r.track.length*SEGMENT,condition.surface!=='Asphalt'&&condition.strength>.25&&condition.weather!==3?1:condition.weather);
    if(impact===2)r.moments.add('crash');
    if(impact&&!s.event){
      r.effect=impact===2?(s.spinLeft>0?'SPIN OUT':'HARD HIT'):'CONTACT';
      r.effectUntil=r.clock+.6;
      audio.chime(impact===2?98:140,.14);
    }
  }
  if(s.event){
    r.effect={ramp:'LIFT OFF!',star:'+ STAR',pad:'TURBO PAD',land:'NICE LANDING!',rejoin:'BACK ON TRACK'}[s.event];
    r.effectUntil=r.clock+.72;
    audio.chime(s.event==='star'?784+52*(s.stars%4):523);
    if(s.event==='land'){
      audio.chime(784,.2,.08);
      say(r.opts.car,['I could see the finish from up there!','Did you see me fly?','That counts as a shortcut.','Now THAT was a bump!','Four wheels down. Perfect!','Next time, sideways!'][r.opts.car]);
    }
  }
  if(r.highlights.overtook(s,room?remote:r.ai))r.moments.add('pass');
  if(s.boosting&&!before.boosting)audio.chime(330,.22);
  if(r.ai.length){
    const rank=1+r.ai.filter(o=>o.distance>s.distance).length;
    if(rank>r.position&&s.elapsed>4){
      const passer=r.ai.find(a=>a.distance>s.distance&&a.distance-s.distance<100);
      if(passer)say(passer.car,CARS[passer.car].line);
    }
    if(rank<r.position&&r.noticeUntil<r.clock&&s.elapsed>3&&rank<=3){
      announce(rank===1?'You took the lead!':'Up to '+place(rank)+'!',1.25);
    }
    r.position=rank;
  }
}
function frame(now){
  const r=race;
  if(!r||r.finished)return;
  try{
    runFrame(now,r);
  }catch(error){
    console.error('Race interrupted',error);
    r.paused=true;keys.reset();audio.stop();
    cancelAnimationFrame(frameId);
    const heading=room?'Friend race interrupted':'Race interrupted';
    const buttons=room?primary('recoverMenu','Main menu'):
      actions(primary('recoverRestart','Restart race'),secondary('recoverMenu','Main menu'));
    show(heading,'Game recovery','<p>Something went wrong while running this race. Your saved results are unchanged.</p>'+buttons,returnHome);
    $('recoverMenu').onclick=returnHome;
    if($('recoverRestart'))$('recoverRestart').onclick=()=>{renderer=null;startRace(r.opts);};
  }
}
function runFrame(now,r){
  const dt=Math.max(0,Math.min(.15,(now-r.last)/1000));
  r.last=now;
  if(r.paused){frameId=requestAnimationFrame(frame);return;}
  r.clock+=dt;
  const remote=room?.remote(r.track.length*SEGMENT)||[];
  const left=r.count;
  r.count=room?(room.start-Date.now()-room.offset)/1000:r.count-dt;
  const tick=Math.ceil(r.count);
  if(tick!==r.prevCount&&tick>=0){audio.chime(tick?440:880,tick?.11:.32);r.prevCount=tick;}
  const inp=keys.read();
  if(r.count<=0){
    // Split slow frames for consistent steering and ramp pickups.
    let remaining=left>0?Math.min(dt,-r.count):dt;
    while(remaining>0&&r.state.distance<r.track.length*SEGMENT){
      const delta=Math.min(remaining,1/60);
      advance(delta,inp,remote);remaining-=delta;
    }
    if(room)r.state.elapsed=Math.max(0,-r.count);
    if(r.state.distance>=r.track.length*SEGMENT){
      r.finished=true;r.state.finished=true;r.moments.add('finish');
    }
    if(!modal.open)audio.drive(r.state);
  }
  if(room)room.share(r.state);
  const waiting=r.count>0;
  const recovery=r.state.crash;
  const side=Math.abs(r.state.x)>.82?(r.state.x>0?'LEFT':'RIGHT'):'';
  const recoveryHint=recovery==='steer'
    ?(touch()?(side?'Turn the wheel '+side.toLowerCase()+' to rejoin':'Turn the wheel to rejoin'):side==='LEFT'?'Steer left (A / ←) to rejoin':side==='RIGHT'?'Steer right (D / →) to rejoin':'Steer (A / D or ← / →) to rejoin')
    :recovery==='traffic'?'Traffic hit · rejoining automatically…':recovery==='auto'?'Waiting for a clear lane…':recovery==='settling'?'Recovering from impact…':'';
  const condition=conditionAt(r.opts,r.state.distance,r.track.length*SEGMENT);
  if(dynamicEnabled(r.opts)&&!waiting&&!recovery){
    const future=conditionAt(r.opts,r.state.distance+8500,r.track.length*SEGMENT);
    const next=conditionLabel(future),current=conditionLabel(condition);
    if(next!==current&&next!==r.roadWarning&&r.noticeUntil<r.clock){
      announce(next+' ahead · adjust speed',2.2);r.roadWarning=next;
    }
    if(next===current)r.roadWarning=null;
  }
  const message=room?.closed?(room.closeReason==='left'?'Your friend left. Finish this run!':'Online room ended. Finish this run locally!'):room?.offline?'Connection lost. Reconnecting…':
    waiting?(DIFFICULTIES[r.opts.difficulty].auto?'Explorer · Auto gas on':touch()?'Hold GAS to go':'Hold W / ↑ to accelerate'):
    recoveryHint||(r.clock<r.noticeUntil?r.notice:'');
  const display={touch:touch(),pauseBottom:r.pauseBottom,notice:message,spark:Math.max(0,1-(r.effectUntil-r.clock)/.72),speaker:message===r.notice?r.speaker:null,effect:r.clock<r.effectUntil?r.effect:'',
    bend:!waiting&&!recovery&&r.count<-.65?cornerNote(r.track,r.state.distance,r.state.speed,condition.weather,condition.grip/(WEATHER[condition.weather].grip)):null,
    countdown:waiting?String(tick):r.count>-.65?'VIA!':''};
  const others=room?remote:r.roadCars.length?[...r.ai,...r.roadCars]:r.ai;
  if(!waiting){
    r.highlights.sample(r.clock,r.state,others,r.moments);r.moments.clear();
    r.ghostRecord?.capture(r.state);
  }
  const ghostVisible=r.opts.ghost===1||((r.opts.ghost??0)===0&&!display.touch);
  let rivalGhost=null;
  if(!waiting&&r.ghost&&ghostVisible){
    if(r.state.distance>1200)display.ghostDelta=ghostSplit(r.ghost,r.state.distance,r.state.elapsed);
    const candidate=ghostAt(r.ghost,r.state.elapsed,r.opts.car);
    // Avoid painting the ghost over the player's car on the grid or during
    // an exact overlap. It's visual only and never enters physics or results.
    if(candidate&&(Math.abs(candidate.distance-r.state.distance)>330||Math.abs(candidate.x-r.state.x)>.35))rivalGhost=candidate;
  }
  renderer.render(r.state,{...r.opts,view,brake:inp.brake},r.track,rivalGhost?[...others,rivalGhost]:others,r.clock);
  drawHUD(renderer.ctx,renderer.w,renderer.h,r.state,r.opts,r.track,others,art.crew,display);
  if(r.finished){finish();return;}
  frameId=requestAnimationFrame(frame);
}
function finish(){
  const {state:s,opts:o,ai}=race;
  keys.reset();audio.finish();
  const bestKey=['best-v2',o.stage,o.car,o.weather,o.difficulty,o.mode].join('-')+(o.traffic===1?'-traffic':'')+setupSuffix(o);
  const old=Number(read(bestKey))||Infinity;
  if(s.elapsed<old)save(bestKey,s.elapsed);
  const order=raceOrder(ai,s,o.car),pos=order.indexOf(o.car)+1;
  let title=ai.length?place(pos)+' place!':!room&&s.elapsed<old?'New best time!':'Finish line!';
  let summary='',done=false;
  if(race.ghostRecord){
    const end=race.track.length*SEGMENT,data=race.ghostRecord.finish(s,end);
    const archive=read(GHOST_ARCHIVE,[]),next=data&&saveGhostBest(archive,ghostKey(o),data,end);
    if(next)summary=save(GHOST_ARCHIVE,next)?
      '<p id="ghostSaved">Ghost saved for your next run with these settings.</p>':
      '<p>Your ghost could not be saved to this browser.</p>';
    else if(race.ghost)summary='<p>Ghost best: '+formatTime(race.ghost.time)+'</p>';
  }
  if(o.mode===3){
    cup=finishLeg(cup,order,s.elapsed);
    done=cup.round===cup.total;
    if(done)title=cup.standing[0]===o.car?'Grand Tour champion!':place(cup.standing.indexOf(o.car)+1)+' overall!';
    summary='<p>'+place(pos)+' at '+STAGES[o.stage].short+' · +'+POINTS[pos-1]+' points</p>'+standings(cup)+passport(cup);
    if(done){
      const medal=tourMedal(cup.standing.indexOf(o.car)+1);
      trophies=awardTrophy(trophies,cup);
      const kept=save(TOUR_ARCHIVE,trophies);
      summary='<div class="trophy earned" id="earnedTrophy"><b>'+medal+' medal</b><span>'+cup.scores[o.car]+' points across '+cup.total+' stages</span><small>'+
        (kept?'Saved in your trophy cabinet':'Trophy available until this page is closed')+'</small></div>'+summary;
      cup=null;
    }
    if(!saveTour(tourStorage,cup)&&!done)summary+='<p>Tour progress is available until this page is closed.</p>';
  }
  const facts='<div class="driver-result"><i class="portrait" '+avatar(o.car)+'></i><div><h3>'+CARS[o.car].name+'</h3><span>'+STAGES[o.stage].name+'</span></div></div>'+
    '<div class="stats"><div><small>Your time</small><span class="score">'+formatTime(s.elapsed)+'</span></div>'+
    '<div><small>Personal best</small><span class="score">'+formatTime(Math.min(old,s.elapsed))+'</span></div></div>'+
    '<p>★ '+s.stars+' stars &nbsp; · &nbsp; '+s.jumps+' jumps &nbsp; · &nbsp; '+Math.round(s.maxSpeed/6800*190)+' km/h peak</p>';
  const again=room||done?'':primary('againBtn',o.mode===3?'Next stage':'Race again');
  const clips=race.highlights.reel();
  const results=()=>{
    show(title,MODES[o.mode]+'  /  '+STAGES[o.stage].short,
      facts+summary+(room?'<p class="room-state" id="onlineResult">Checking the finish…</p>':'')+
      actions(secondary('garageBtn','Main menu'),again)+
      (clips.length?secondary('watchHighlights','Watch TV highlights'):''),returnHome);
    $('garageBtn').onclick=returnHome;
    if(again)$('againBtn').onclick=o.mode===3?startRound:()=>startRace(o);
    if(clips.length)$('watchHighlights').onclick=()=>playHighlights(clips,results);
    if(room)roomChanged(room);
  };
  if(clips.length&&!reducedMotion.matches)playHighlights(clips,results);
  else results();
}
function playHighlights(clips,results){
  const r=race, overlay=$('replay'), skip=$('skipReplay');
  hide();cancelAnimationFrame(frameId);
  r.replay=true;$('race').dataset.camera='tv';
  overlay.hidden=false;layout();
  skip.focus({preventScroll:true});
  let index=0, time=0, last, hold=0, clock=0;
  function end(){
    if(!r.replay)return;
    r.replay=false;cancelAnimationFrame(frameId);
    overlay.hidden=true;skip.onclick=null;
    document.removeEventListener('keydown',onKey);
    syncCamera();layout();results();
  }
  function onKey(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();end();}}
  function shot(){
    const clip=clips[index];
    $('replayTitle').textContent=REPLAY_LABELS[clip.kind];
    $('replayCount').textContent=(index+1)+' / '+clips.length;
    time=clip.frames[0].time;hold=0;clock=0;renderer.resetMotion();
  }
  function draw(now){
    if(race!==r||!r.replay)return;
    try{
      const dt=last===undefined||document.hidden?0:Math.min(.08,(now-last)/1000);
      last=now;clock+=dt;
      let clip=clips[index];
      const finish=clip.frames.at(-1).time;
      const nearMoment=(clip.kind==='jump'||clip.kind==='crash')&&time>clip.time-.16&&time<clip.time+.67;
      if(time>=finish)hold+=dt;
      else time=Math.min(finish,time+dt*(nearMoment?.69:.96));
      if(hold>.43){
        if(++index>=clips.length){end();return;}
        shot();clip=clips[index];
      }
      const f=replayFrame(clip.frames,time);
      renderer.render(f.state,{...r.opts,view:REPLAY_VIEW,replayShot:clip.kind},r.track,f.cars,clock);
      frameId=requestAnimationFrame(draw);
    }catch(error){
      console.warn('Replay unavailable',error);end();
    }
  }
  skip.onclick=end;document.addEventListener('keydown',onKey);
  shot();frameId=requestAnimationFrame(draw);
}
async function boot(){
  const [hero,crew,panorama]=await Promise.all([loadPicture('tour'),loadPicture('crew'),loadPicture('italia'),
    document.fonts?.load('24px Grid').catch(()=>{})]);
  art={hero,crew,panorama};
  home();
  if(!hero||!crew||!panorama)toast('Some artwork could not load. Refresh to try again.');
}
boot();
