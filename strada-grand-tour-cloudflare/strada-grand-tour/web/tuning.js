// The original cast remains intact. These are small, bounded solo handling
// differences. Friends keeps its previous shared physics and no garage bonuses.
export const DRIVER_FEEL=Object.freeze([
  {accel:1,brake:1,response:1,drift:1},
  {accel:1.13,brake:1.04,response:1.10,drift:.95},
  {accel:1.06,brake:.94,response:.92,drift:1.01},
  {accel:.94,brake:.97,response:.89,drift:.95},
  {accel:.99,brake:1.12,response:1.09,drift:.92},
  {accel:1.03,brake:1.01,response:1.02,drift:1.13},
].map(Object.freeze));
export const TYRES=Object.freeze([
  {name:'Road tyres',desc:'Versatile period road tread.'},
  {name:'Rain tread',desc:'More grip on wet roads, less on dry tarmac.'},
  {name:'Touring tread',desc:'More grip on gravel and snow, less on dry tarmac.'},
].map(Object.freeze));
export const SUSPENSION=Object.freeze([
  {name:'Standard',desc:'Balanced spring and damper setup.'},
  {name:'Firm',desc:'Quicker response on smooth roads; less forgiving on rough sections.'},
  {name:'Soft',desc:'More settled on uneven roads; slower steering response on tarmac.'},
].map(Object.freeze));
export const setupIndex=(value,count)=>Number.isInteger(value)&&value>=0&&value<count?value:0;
const neutral=Object.freeze({accel:1,brake:1,response:1,drift:1,grip:1});
export function driverTuning(opts,condition){
  if(opts.mode===2)return neutral;
  const feel=DRIVER_FEEL[opts.car]??DRIVER_FEEL[0];
  const wet=condition.weather===1?1:condition.surface==='Wet patch'?condition.strength:0;
  const rough=condition.surface==='Gravel',snow=condition.weather===3;
  const terrain=rough?condition.strength:0;
  const tyre=setupIndex(opts.tyres,TYRES.length);
  const suspension=setupIndex(opts.suspension,SUSPENSION.length);
  const tyreGrip=tyre===1?(snow?1.06:.96+.16*wet):
    tyre===2?(snow?1.13:rough?.95+.23*terrain:.95+.03*wet):1;
  const springGrip=suspension===1?1.035-.12*terrain:suspension===2?.985+.12*terrain:1;
  return {...feel,grip:tyreGrip*springGrip,brake:feel.brake*Math.sqrt(tyreGrip),
    response:feel.response*(suspension===1?1.08-.19*terrain:suspension===2?.91+.14*terrain:1)};
}
// Keep the previous Nico/standard/static key valid; other profiles now have
// different physics. Compare records only under matching conditions and setup.
export function setupSuffix(opts){
  if(opts.mode===2)return '';
  const tyres=setupIndex(opts.tyres,TYRES.length),suspension=setupIndex(opts.suspension,SUSPENSION.length);
  return opts.car!==0||tyres||suspension||opts.dynamic===1?'-tour2-'+tyres+'-'+suspension+'-'+(opts.dynamic===1?1:0):'';
}
