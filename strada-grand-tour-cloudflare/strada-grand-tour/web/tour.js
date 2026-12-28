import {CARS,STAGES,POINTS,WEATHER,DIFFICULTIES,nextRound} from './data.js';
import {setupIndex,TYRES,SUSPENSION} from './tuning.js';

export const TOUR_ARCHIVE='trophies-v1';
// This key is independent of the four-stage build's save slot, even for
// migrated four-stage tours. A rollback must not corrupt the newer game.
export const TOUR_STORAGE='strada-tour-v2', LEGACY_TOUR_STORAGE='strada-tour-v1';
const decodeTour=raw=>{
  try{return normalizeTour(JSON.parse(raw));}catch{return null;}
};
export function loadTour(storage){
  try{
    const current=storage.getItem(TOUR_STORAGE);
    // 'null' is an intentional empty slot after finishing or restarting.
    // Once present, this slot remains authoritative even if malformed;
    // never fall back to a potentially stale rollback-era save.
    if(current!==null)return decodeTour(current);
    const legacy=decodeTour(storage.getItem(LEGACY_TOUR_STORAGE));
    if(legacy)saveTour(storage,legacy);
    return legacy;
  }catch{return null;}
}
export function saveTour(storage,cup){
  try{storage.setItem(TOUR_STORAGE,JSON.stringify(cup));return true;}catch{return false;}
}

const count=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
export function startTour(config){
  return {version:2,total:STAGES.length,round:0,car:config.car,weather:config.weather,difficulty:config.difficulty,
    tyres:setupIndex(config.tyres,TYRES.length),suspension:setupIndex(config.suspension,SUSPENSION.length),dynamic:config.dynamic===1?1:0,
    traffic:config.traffic===1?1:0,scores:CARS.map(()=>0),standing:CARS.map((_,i)=>i),legs:[]};
}
// Keep an in-progress four-stage tour exactly as it was configured.
export function normalizeTour(value){
  if(!value||typeof value!=='object')return null;
  const {round,car,difficulty,weather,scores,standing}=value;
  const legacy=value.version===undefined||value.version===1;
  const total=legacy?4:STAGES.length;
  if((!legacy&&value.version!==2)||!count(round,total)||!count(car,CARS.length)||!count(difficulty,DIFFICULTIES.length)||
    !count(weather,WEATHER.length)||!Array.isArray(scores)||scores.length!==CARS.length||!scores.every(n=>count(n,total*12+1))||
    scores.reduce((a,b)=>a+b,0)!==round*POINTS.reduce((a,b)=>a+b,0)||
    !Array.isArray(standing)||standing.length!==CARS.length||new Set(standing).size!==CARS.length||!standing.every(n=>count(n,CARS.length)))return null;
  if(standing.some((id,i)=>i>0&&scores[standing[i-1]]<scores[id]))return null;
  const legs=legacy?(value.legs??[]):value.legs;
  if(!Array.isArray(legs)||legs.length>round||(!legacy&&legs.length!==round)||
    !legs.every((leg,i)=>leg&&leg.stage===round-legs.length+i&&count(leg.place-1,6)&&Number.isFinite(leg.time)&&leg.time>=0))return null;
  return {...value,version:legacy?1:2,total,round,car,difficulty,weather,scores,standing,
    tyres:legacy?0:setupIndex(value.tyres,TYRES.length),suspension:legacy?0:setupIndex(value.suspension,SUSPENSION.length),
    dynamic:legacy?0:value.dynamic===1?1:0,traffic:legacy?0:value.traffic===1?1:0,legs};
}
export function tourOptions(cup){
  return {car:cup.car,weather:cup.weather,difficulty:cup.difficulty,mode:3,stage:cup.round,
    tyres:cup.tyres,suspension:cup.suspension,dynamic:cup.dynamic,traffic:cup.traffic,tourLeg:cup.round+1,tourTotal:cup.total};
}
export function finishLeg(cup,order,time){
  if(!cup||cup.round>=cup.total||new Set(order).size!==CARS.length||order.length!==CARS.length||!order.every(n=>count(n,CARS.length))||
    !Number.isFinite(time)||time<0)return null;
  return {...nextRound(cup,order),legs:[...cup.legs,{stage:cup.round,place:order.indexOf(cup.car)+1,time}]};
}
export const tourMedal=position=>['Gold','Silver','Bronze'][position-1]??'Finisher';
export function readTrophies(raw){
  if(!Array.isArray(raw))return [];
  return raw.slice(0,12).filter(r=>r&&count(r.car,CARS.length)&&count(r.difficulty,DIFFICULTIES.length)&&
    count(r.place-1,6)&&[4,STAGES.length].includes(r.total)&&count(r.points,r.total*12+1));
}
export function awardTrophy(archive,cup){
  if(!cup||cup.round!==cup.total)return readTrophies(archive);
  const place=cup.standing.indexOf(cup.car)+1;
  const record={car:cup.car,difficulty:cup.difficulty,place,total:cup.total,points:cup.scores[cup.car]};
  return [record,...readTrophies(archive)].slice(0,12);
}
