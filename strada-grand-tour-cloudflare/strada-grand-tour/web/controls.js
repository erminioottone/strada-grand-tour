export function gamepadInput(pad){
  if(!pad?.connected||pad.mapping!=='standard')return null;
  const pressed=i=>!!pad.buttons?.[i]?.pressed||Number(pad.buttons?.[i]?.value)>.22;
  const axis=Math.max(-1,Math.min(1,Number(pad.axes?.[0])||0));
  const stick=Math.abs(axis)<=.16?0:Math.sign(axis)*(Math.abs(axis)-.16)/.84;
  const dpad=Number(pressed(15))-Number(pressed(14));
  return {steer:dpad||stick,gas:pressed(7),brake:pressed(6),boost:pressed(0),drift:pressed(2)};
}

function firstGamepad(){
  try{
    const pads=globalThis.navigator?.getGamepads?.();
    if(pads)for(const pad of pads)if(pad?.connected&&pad.mapping==='standard')return pad;
  }catch{
    // Embedded previews may deny the Gamepad API. Keyboard and touch still work.
  }
  return null;
}

export function controls({active,pause,close,changeCamera}){
  const $=id=>document.getElementById(id);
  // Key labels, not US physical positions: a French AZERTY W key reports KeyZ.
  // Keep the action under its physical identifier so keyup also works after
  // a modifier changes the printable value reported by the keyboard.
  const keys=new Map(),holds=new Map();
  const validCode=/^(?:Arrow(?:Left|Right|Up|Down)|Key[WASDC]|Shift(?:Left|Right)|Space|Escape)$/;
  const stateFor=e=>{
    const key=e.key;
    if(typeof key==='string'&&key.length===1){
      if(key===' ')return 'Space';
      const letter=key.toUpperCase();
      return /^[WASDC]$/.test(letter)?'Key'+letter:'';
    }
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Escape'].includes(key))return key;
    if(key==='Shift')return e.code==='ShiftRight'?'ShiftRight':'ShiftLeft';
    return validCode.test(e.code||'')?e.code:'';
  };
  const idFor=e=>e.code&&e.code!=='Unidentified'?e.code:stateFor(e);
  const has=code=>[...keys.values()].includes(code);
  const editable=el=>!!(el?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName||''));

  let wheelId=null,startX=0,touchTurn=0,padReady=true;
  const wheel=$('steering'),rim=wheel.querySelector('svg');
  const paint=x=>{
    rim.style.transform='rotate('+x*80+'deg)';
    wheel.setAttribute('aria-valuenow',Math.round(x*100));
  };
  function reset(){
    keys.clear();holds.clear();touchTurn=0;wheelId=null;padReady=false;paint(0);
    for(const b of document.querySelectorAll('#touch .held'))b.classList.remove('held');
  }
  function read(){
    const left=has('ArrowLeft')||has('KeyA');
    const right=has('ArrowRight')||has('KeyD');
    let control=gamepadInput(firstGamepad());
    // Don't carry a held trigger into a restart or resume. Briefly releasing
    // the pad arms it again, without affecting keyboard or touch controls.
    if(!control||!Object.values(control).some(Boolean))padReady=true;
    if(!padReady)control=null;
    return {
      gas:holds.has('gas')||has('ArrowUp')||has('KeyW')||!!control?.gas,
      brake:holds.has('brake')||has('ArrowDown')||has('KeyS')||!!control?.brake,
      steer:wheelId===null?(left||right?Number(right)-Number(left):control?.steer||0):touchTurn,
      drift:holds.has('drift')||has('ShiftLeft')||has('ShiftRight')||!!control?.drift,
      boost:holds.has('boost')||has('Space')||!!control?.boost
    };
  }
  window.addEventListener('keydown',e=>{
    const action=stateFor(e);
    if(action==='Escape'){
      if(!$('modal').open&&!active())return;
      e.preventDefault();
      if(e.repeat)return;
      if($('modal').open)close();else pause();
      return;
    }
    if(!active()||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||editable(e.target))return;
    if(action==='KeyC'){e.preventDefault();if(!e.repeat)changeCamera();return;}
    if(!action)return;
    e.preventDefault();
    keys.set(idFor(e),action);paint(read().steer);
  });
  window.addEventListener('keyup',e=>{keys.delete(idFor(e));if(active())paint(read().steer);});
  for(const id of ['gas','brake','drift','boost']){
    const el=$(id);
    el.addEventListener('pointerdown',e=>{
      if(!active())return;
      e.preventDefault();el.setPointerCapture(e.pointerId);holds.set(id,e.pointerId);el.classList.add('held');
    });
    const up=e=>{if(holds.get(id)===e.pointerId){holds.delete(id);el.classList.remove('held');}};
    for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,up);
  }
  function steer(e){
    if(e.pointerId!==wheelId)return;
    touchTurn=Math.max(-1,Math.min(1,(e.clientX-startX)/(wheel.offsetWidth*.44)));paint(touchTurn);
  }
  wheel.addEventListener('pointerdown',e=>{
    if(!active()||wheelId!==null)return;
    e.preventDefault();wheelId=e.pointerId;startX=e.clientX;wheel.setPointerCapture(wheelId);steer(e);
  });
  wheel.addEventListener('pointermove',steer);
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    wheel.addEventListener(event,e=>{if(e.pointerId===wheelId){wheelId=null;touchTurn=0;paint(0);}});
  }
  return {reset,read};
}
