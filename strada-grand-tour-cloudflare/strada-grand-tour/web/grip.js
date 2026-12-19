// Judge demand in the same units as the tire model. Cues observe physics;
// they never alter grip, steering or the race outcome.
const saturate=x=>Math.min(1,Math.max(0,x));
const smooth=(a,b,x)=>{
  const t=saturate((x-a)/(b-a));
  return t*t*(3-2*t);
};

export function gripCue(state,{load=0,curve=0,ratio=0,powerPush=0,weightTransfer=0,steer=0,outward=0,offroad=false}={}){
  if(!(state.speed>0)||state.air||offroad)return {gripWarning:0,tireSqueal:0};
  const speed=smooth(.3,.72,ratio);
  // A small margin lets the indicator come on while there is still time to lift.
  const effort=load+powerPush*.76-weightTransfer*.6;
  const turningIn=curve*steer>0&&Math.abs(curve)>.12&&Math.abs(steer)>.12;
  const turnDemand=turningIn?smooth(.14,.37,Math.abs(outward)):0;
  const gripWarning=state.drifting?0:speed*turnDemand*smooth(.70,1.10,effort);
  const loaded=smooth(.65,1.29,effort);
  const slip=smooth(.10,.62,Math.abs(state.slide||0));
  const tireSqueal=speed*saturate(loaded*.76+slip*.27+(state.drifting?.26:0));
  return {gripWarning,tireSqueal};
}
