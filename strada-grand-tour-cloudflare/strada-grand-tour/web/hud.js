import {CARS,STAGES,SEGMENT,formatTime,clamp} from './data.js';
import {gradient,oval,polygon} from './art.js';
import {conditionAt,conditionLabel,dynamicEnabled} from './conditions.js';

export function label(g,value,x,y,px,fill='#fff',align='left',max=900){
  g.fillStyle=fill;g.textAlign=align;g.textBaseline='middle';
  g.font=px+'px Grid, "Arial Narrow", sans-serif';
  g.fillText(value,x,y,max);
}
export function portrait(g,crew,car,x,y,d){
  if(!crew?.width)return;
  const sz=crew.width/3;
  g.drawImage(crew,sz*(car%3)+2,Math.floor(car/3)*sz+2,sz-4,sz-4,x,y,d,d);
}
export function place(n){return n+(['ST','ND','RD'][n-1]||'TH');}
function tile(g,x,y,w,h,fill='#0a1934ec'){
  polygon(g,fill,[[x+9,y],[x+w,y],[x+w-9,y+h],[x,y+h]]);
}
function medal(g,x,y,r){
  const pts=Array.from({length:10},(_,i)=>{
    const a=i*Math.PI/5,k=i%2?r*.54:r;
    return [x+Math.sin(a)*k,y-Math.cos(a)*k];
  });
  polygon(g,'#ffce32',pts);
}
function radar(g,track,u,others,state,settings,x,y){
  const heading=track[Math.floor(u)]?.heading??0;
  const origin=track[Math.floor(u)]||track.at(-1);
  const pts=[];
  const point=index=>{
    const a=track[clamp(index,0,track.length-1)];
    const dx=a.x-origin.x,dz=a.z-origin.z;
    return [(Math.cos(heading)*dx-Math.sin(heading)*dz)*.55+x,y-(index-u)*.74];
  };
  for(let i=0;i<158&&Math.floor(u)+i<track.length;i+=2)pts.push(point(Math.floor(u)+i));
  if(pts.length<2)return;
  g.lineJoin='round';g.lineCap='round';
  g.beginPath();pts.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));
  for(const [w,color] of [[15,'#0c1937a3'],[7,'#ffffffc0']]){
    g.strokeStyle=color;g.lineWidth=w;g.stroke();
  }
  for(const a of others){
    const j=a.distance/SEGMENT;
    if(j<u||j>u+156)continue;
    const [cx,cy]=point(Math.floor(j));
    if(a.oncoming){
      polygon(g,'#14223a',[[cx-7,cy-5],[cx+7,cy-5],[cx,cy+8]]);
      polygon(g,'#ff9348',[[cx-5,cy-3],[cx+5,cy-3],[cx,cy+5]]);
    }else{
      oval(g,cx,cy,6,6,'#16223a');oval(g,cx,cy,4.5,4.5,CARS[a.car].color);
    }
  }
  polygon(g,'#13223c',[[x,y-14],[x-11,y+12],[x,y+8],[x+11,y+12]]);
  polygon(g,'#ffd437',[[x,y-9],[x-7,y+9],[x,y+5],[x+7,y+9]]);
}
export function drawHUD(g,W,H,s,settings,track,others,crew,display){
  const zoom=Math.min(Math.max(W/1280,H/770),H/520,W/700);
  const w=W/zoom,h=H/zoom,compact=w<930,touch=display.touch;
  g.save();g.scale(zoom,zoom);
  const racers=others.filter(o=>!o.oncoming);
  const pos=1+racers.filter(o=>o.distance>s.distance).length;
  const car=settings.car;
  const u=s.distance/SEGMENT,progress=u/track.length;
  const speed=Math.round(s.speed/6800*190);
  tile(g,23,22,compact?150:184,70);
  g.save();g.beginPath();g.arc(61,56,30,0,Math.PI*2);g.clip();
  portrait(g,crew,car,31,26,60);g.restore();
  g.beginPath();g.arc(61,56,30,0,Math.PI*2);g.lineWidth=3;g.strokeStyle='#ffdc43';g.stroke();
  if(racers.length){
    label(g,pos,104,53,56,'#ffdc43');
    label(g,'/ '+(racers.length+1),136,60,compact?22:30,'#f8f8ec');
  }else label(g,settings.mode===0?'SOLO':'DUO',105,55,29);
  tile(g,24,96,95,37,'#0b1730da');medal(g,48,114,13);label(g,String(s.stars).padStart(2,'0'),68,113,26);
  const pw=clamp(w*.3,210,432);
  const left=(w-pw)*.5;
  tile(g,left-16,20,pw+32,57,'#0e203ad9');
  label(g,STAGES[settings.stage].short.toUpperCase(),left+6,38,22,'#ffffff','left',pw-62);
  label(g,Math.floor(progress*100)+'%',left+pw-5,38,21,'#ffdf42','right');
  g.fillStyle='#06132c';g.fillRect(left+5,57,pw-10,8);
  g.fillStyle='#28dece';g.fillRect(left+5,57,(pw-10)*progress,8);
  oval(g,left+5+(pw-10)*progress,61,6,6,'#ffffff');
  if(settings.tourLeg){
    label(g,'STAGE '+settings.tourLeg+'/'+settings.tourTotal,left+6,76,13,'#fff0c7','left');
  }
  if(dynamicEnabled(settings)){
    const road=conditionAt(settings,s.distance,track.length*SEGMENT);
    label(g,conditionLabel(road).toUpperCase(),left+pw-5,76,14,road.surface==='Asphalt'?'#dceefa':'#ffe6a1','right',pw-(settings.tourLeg?85:12));
  }
  const timerY=Math.max(22,((display.pauseBottom||0)+5)/zoom);
  tile(g,w-compactWidth(compact),timerY,compact?129:161,54);
  label(g,formatTime(s.elapsed),w-(compact?147:168),timerY+26,compact?30:37,'white','center');
  if(Number.isFinite(display.ghostDelta)){
    const delta=display.ghostDelta;
    const x=w-compactWidth(compact),y=timerY+57;
    const sign=Math.abs(delta)<.05?'±':delta<0?'−':'+';
    tile(g,x+5,y,compact?123:153,27,'#0c2940e8');
    label(g,'PB '+sign+Math.abs(delta).toFixed(1)+'s',x+(compact?66:80),y+13,18,delta<=0?'#99ebf5':'#ffdba2','center');
  }
  const boostWidth=touch?Math.min(219,w*.26):Math.min(300,w*.31);
  const bx=(w-boostWidth)*.5,by=h-(touch?53:64);
  tile(g,bx-16,by-4,boostWidth+32,38);
  const count=16;
  if(display.effect==='+ STAR'){
    for(let i=0;i<5;i++){
      const a=i*1.257+display.spark;
      medal(g,w*.5+Math.cos(a)*(66+92*display.spark),h*.682+Math.sin(a)*(51+63*display.spark),11*(1-display.spark));
    }
  }
  for(let n=0;n<count;n++){
    const step=boostWidth/count;
    const k=clamp(s.charge/100*count-n,0,1);
    const x=bx+n*step+3;
    polygon(g,'#283e5f',[[x,by+4],[x+step-2,by+4],[x+step-6,by+26],[x-4,by+26]]);
    if(k)polygon(g,s.charge>98?'#ffcd2a':'#24eadc',[[x,by+4],[x+k*(step-2),by+4],[x+k*(step-2)-4,by+26],[x-4,by+26]]);
  }
  const action=s.boosting?'TURBO!':s.air?'AIR TIME!':s.drifting?'DRIFT +':s.drafting?'SLIPSTREAM +':display.effect||'BOOST';
  const fx=action!=='BOOST';
  const message=fx||touch?action:'SPACE  •  BOOST';
  g.shadowColor='#030c2b';g.shadowBlur=5;g.shadowOffsetY=2;
  label(g,message,w/2,by-20,fx?32:22,fx?'#ffeb53':'white','center');
  g.shadowBlur=0;g.shadowOffsetY=0;
  const hazard=others.some(o=>o.oncoming&&o.distance>s.distance&&o.distance-s.distance<9200);
  if(hazard){
    const y=touch?by-101:h-190;
    tile(g,touch?w/2-83:24,y,166,32,'#522914ec');
    label(g,'ONCOMING',touch?w/2:103,y+16,20,'#ffe085','center');
  }
  if(s.gripWarning>=.08&&!display.countdown&&!s.crash&&!s.air){
    const x=touch?w/2-92:w-220,y=touch?by-(hazard?140:105):h-136;
    const strength=clamp(s.gripWarning,0,1);
    tile(g,x,y,185,28,'#432a20ee');
    g.fillStyle=strength>.57?'#ff8e5c':'#ffe071';
    g.fillRect(x+12,y+23,Math.max(7,155*strength),2);
    label(g,'LOW GRIP  •  LIFT',x+94,y+11,17,'#ffe7ac','center');
  }
  if(!touch){
    tile(g,w-220,h-98,188,68);
    label(g,speed,w-113,h-66,58,'white','right');
    label(g,'KM/H',w-103,h-57,21,'#48eadc');
    radar(g,track,u,others,s,settings,104,h-58);
  }else{
    tile(g,w/2-57,by-77,114,31);
    label(g,speed+' KM/H',w/2,by-62,22,'white','center');
  }
  if(display.notice&&display.speaker!=null){
    const who=display.speaker;
    const left=w/2-198;
    tile(g,left,86,396,64,'#091a36f2');
    g.save();g.beginPath();g.arc(left+37,117,27,0,Math.PI*2);g.clip();
    portrait(g,crew,who,left+10,90,54);g.restore();
    g.strokeStyle='#ffda47';g.lineWidth=2;g.stroke();
    label(g,CARS[who].name.toUpperCase(),left+78,103,19,'#ffde47');
    label(g,display.notice,left+78,129,23,'#fff','left',292);
  }else if(display.notice){
    tile(g,w/2-187,90,374,38);
    label(g,display.notice,w/2,109,23,'#fff','center',337);
  }
  // Keep the next turn visible while driving, but yield the same space to
  // recovery and connection instructions. Shape and text both carry meaning.
  const bend=display.bend;
  if(bend&&(!display.notice||display.speaker!=null)){
    const y=display.speaker!=null?156:85;
    const title=(bend.brake?'BRAKE  ':bend.tight?'TIGHT  ':'')+bend.direction;
    const width=title.length>8?225:188;
    const x=w/2-width/2, sign=bend.direction==='LEFT'?-1:1;
    tile(g,x,y,width,34,bend.brake?'#71331ef5':'#0a1c35ec');
    const cx=x+31,cy=y+17,color=bend.brake?'#ffe174':'#9ef8ed';
    polygon(g,color,[[cx+sign*11,cy],[cx-sign*2,cy-9],[cx-sign*2,cy-4],
      [cx-sign*10,cy-4],[cx-sign*10,cy+4],[cx-sign*2,cy+4],[cx-sign*2,cy+9]]);
    label(g,title,x+53,cy,20,'#fff','left',width-64);
  }
  if(display.countdown){
    g.shadowColor='#061328b8';g.shadowOffsetY=6;g.shadowBlur=6;
    g.font='110px Grid, sans-serif';g.lineJoin='round';g.textAlign='center';g.textBaseline='middle';
    g.lineWidth=14;g.strokeStyle='#14223c';g.strokeText(display.countdown,w/2,h*.33);
    g.shadowBlur=0;g.shadowOffsetY=0;label(g,display.countdown,w/2,h*.33,110,'#ffdb3a','center');
  }
  g.restore();
}
function compactWidth(compact){return compact?214:249;}
