export function controls({active,pause,close}){
  const $=id=>document.getElementById(id);
  const keys=new Set(),holds=new Map();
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
    const left=keys.has('ArrowLeft')||keys.has('KeyA');
    const right=keys.has('ArrowRight')||keys.has('KeyD');
    return {
      gas:holds.has('gas')||keys.has('ArrowUp')||keys.has('KeyW'),
      brake:holds.has('brake')||keys.has('ArrowDown')||keys.has('KeyS'),
      steer:wheelId===null?Number(right)-Number(left):touchTurn,
      drift:holds.has('drift')||keys.has('ShiftLeft')||keys.has('ShiftRight')||Math.abs(touchTurn)>.88,
      boost:holds.has('boost')||keys.has('Space')
    };
  }
  window.addEventListener('keydown',e=>{
    if(e.code==='Escape'){
      e.preventDefault();
      if($('modal').open)close();else if(active())pause();
      return;
    }
    if(!active()||!/^((Arrow(Left|Right|Up|Down))|Key[WASD]|Shift(Left|Right)|Space)$/.test(e.code))return;
    e.preventDefault();keys.add(e.code);paint(read().steer);
  });
  window.addEventListener('keyup',e=>{keys.delete(e.code);if(active())paint(read().steer);});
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
