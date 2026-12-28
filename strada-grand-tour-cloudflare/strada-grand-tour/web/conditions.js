// Fixed route-distance bands: every driver encounters the same road, even
// after a pause/restart. Never introduce a random hazard into Friends.
const WEATHER_GRIP=[1,.82,1,.58], BRAKE_GRIP=[1,.89,1,.65];
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const band=(p,start,end,fade=.012)=>ease((p-start)/fade)*ease((end-p)/fade);
export const dynamicEnabled=opts=>opts.dynamic===1&&opts.mode!==2;
export function surfaceAt(opts,fraction){
  if(!dynamicEnabled(opts))return {name:'Asphalt',strength:0};
  const p=clamp(fraction),offset=((opts.stage??0)%3-1)*.025;
  const wet=band(p,.16+offset,.28+offset);
  const gravel=band(p,.51-offset,.63-offset);
  return wet>0?{name:'Wet patch',strength:wet}:gravel>0?{name:'Gravel',strength:gravel}:{name:'Asphalt',strength:0};
}
export function conditionAt(opts,distance,finish){
  const base=opts.weather??0,p=clamp(distance/Math.max(1,finish));
  if(!dynamicEnabled(opts))return {weather:base,grip:WEATHER_GRIP[base],brake: BRAKE_GRIP[base],surface:'Asphalt',strength:0,visibility:1,winter:base===3?1:0};
  // A passing weather front along the route, not a time/random roll.
  const shift=((opts.stage??0)%3-1)*.022;
  const front=band(p,.33+shift,.83+shift,.045);
  const changed=base===1||base===3?0:1;
  const mix=(a,b)=>a+(b-a)*front;
  const weather=front>=.5?changed:base;
  const surface=surfaceAt(opts,p);
  const rough=surface.name==='Wet patch'?.13:surface.name==='Gravel'?.20:0;
  const winter=mix(base===3?1:0,changed===3?1:0);
  const damp=mix(base===1?1:0,changed===1?1:0);
  return {weather,grip:mix(WEATHER_GRIP[base],WEATHER_GRIP[changed])*(1-rough*surface.strength),
    brake:mix(BRAKE_GRIP[base],BRAKE_GRIP[changed])*(1-rough*surface.strength*.8),
    surface:surface.name,strength:surface.strength,visibility:1-.26*damp-.33*winter,winter};
}
export function conditionLabel(condition){
  return condition.surface!=='Asphalt'&&condition.strength>.25?condition.surface:
    ['Clear road','Rain front','Evening light','Snow flurries'][condition.weather];
}
