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

  let wheelId=null,startX=0,touchTurn=0;
  const wheel=$('steering'),rim=wheel.querySelector('svg');
  const paint=x=>{
    rim.style.transform='rotate('+x*80+'deg)';
    wheel.setAttribute('aria-valuenow',Math.round(x*100));
  };
  function reset(){
    keys.clear();holds.clear();touchTurn=0;wheelId=null;paint(0);
    for(const b of document.querySelectorAll('#touch .held'))b.classList.remove('held');
  }
  function read(){
    const left=has('ArrowLeft')||has('KeyA');
    const right=has('ArrowRight')||has('KeyD');
    return {
      gas:holds.has('gas')||has('ArrowUp')||has('KeyW'),
      brake:holds.has('brake')||has('ArrowDown')||has('KeyS'),
      steer:wheelId===null?Number(right)-Number(left):touchTurn,
      drift:holds.has('drift')||has('ShiftLeft')||has('ShiftRight'),
      boost:holds.has('boost')||has('Space')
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
