import {CARS,STAGES,MODES,WEATHER,DIFFICULTIES} from './data.js';
import {gradient,oval,polygon} from './art.js';
import {label,portrait} from './hud.js';

// The menu's native button hit areas and artwork share this layout at every size.
const ink='#0b1c3e',white='#fffcf1',gold='#ffd337';
function stroke(g,pts,color,width=2){
  g.strokeStyle=color;g.lineWidth=width;g.beginPath();
  pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
}
function icon(g,kind,x,y,r,col){
  g.save();g.translate(x,y);g.scale(r/18,r/18);g.lineCap='round';g.lineJoin='round';
  g.strokeStyle=col;g.lineWidth=3;
  const line=pts=>stroke(g,pts,col,2.7);
  const circle=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();};
  if(kind==='race'){
    line([[-14,15],[-9,-13]]);
    for(let i=0;i<5;i++)for(let j=0;j<3;j++)if((i+j)%2===0){
      const p=(a,b)=>[-9+a*5.4-b*.91,-12+b*5.3+Math.sin(a*1.52)*1.5];
      polygon(g,col,[p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)]);
    }
  }else if(kind==='cup'){
    line([[-10,-13],[-10,-10],[-16,-10],[-15,-4],[-12,0],[-8,1]]);
    line([[10,-13],[10,-10],[16,-10],[15,-4],[12,0],[8,1]]);
    g.beginPath();g.moveTo(-10,-13);g.lineTo(10,-13);g.bezierCurveTo(10,12,-10,12,-10,-13);g.stroke();
    line([[0,6],[0,13]]);line([[-7,14],[7,14]]);
  }else if(kind==='garage'){
    line([[-15,-3],[-11,-11],[10,-11],[15,-3],[15,9],[-15,9],[-15,-3],[15,-3]]);
    for(const s of [-1,1]){oval(g,10*s,3,2.4,2.4,col);line([[12*s,10],[12*s,13]]);}
  }else if(kind==='setup'){
    for(let i=0;i<3;i++){
      const left=i%2?-6:5,h=i*10-10;
      line([[-14,h],[left-3,h]]);line([[left+3,h],[14,h]]);circle(left,h,3.3);
    }
  }else if(kind==='screen'||kind==='shrink'){
    for(const a of [-1,1])for(const b of [-1,1]){
      const n=kind==='screen'?13:5,m=18-n;
      line([[m*a,n*b],[n*a,n*b],[n*a,m*b]]);
    }
  }else if(kind==='mute'||kind==='sound'){
    polygon(g,col,[[-15,-5],[-9,-5],[-1,-12],[-1,12],[-9,5],[-15,5]]);
    if(kind==='mute'){line([[6,-5],[15,5]]);line([[6,5],[15,-5]]);}
    else for(const n of [8,14]){g.beginPath();g.arc(-1,0,n,-.79,.79);g.stroke();}
  }else if(kind==='help'){
    label(g,'?',0,-1,36,col,'center');
  }else if(kind==='sun'){
    circle(0,0,6);for(let i=0;i<8;i++){g.rotate(Math.PI/4);line([[10,0],[14,0]]);}
  }else if(kind==='rain'){
    g.beginPath();g.arc(0,0,14,Math.PI,Math.PI*2);g.stroke();
    line([[-14,0],[14,0]]);line([[0,0],[0,11],[-3,14],[-7,11]]);
  }else if(kind==='snow'){
    for(let i=0;i<6;i++){g.rotate(Math.PI/3);line([[0,0],[0,13]]);line([[-3,8],[0,11],[3,8]]);}
  }else if(kind==='dusk'){
    line([[-15,5],[15,5]]);line([[-10,11],[10,11]]);
    g.beginPath();g.arc(0,5,9,Math.PI,Math.PI*2);g.stroke();
    line([[0,-9],[0,-14]]);
  }else if(kind==='arrow'){
    for(const n of [-10,2])polygon(g,col,[[n-4,-11],[n+3,-11],[n+12,0],[n+3,11],[n-4,11],[n+5,0]]);
  }else if(kind==='gear'){
    circle(0,0,14);circle(0,0,3.5);
    line([[-13,-5],[0,-4],[13,-5]]);line([[0,4],[0,13]]);
  }
  g.restore();
}
export function logo(g,x,y,w){
  g.save();g.translate(x,y);g.scale(w/420,w/420);
  g.rotate(-.061);
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  g.save();g.transform(1.25,0,-.08,1,206,64);
  g.font='129px Grid, sans-serif';
  const face=gradient(g,0,-48,0,94,'#ffffff','#fffef9','#d6eafa','#fff');
  for(const [dy,width,color] of [[11,19,ink],[6,17,'#122c55'],[3,12,'#08619a'],[0,8,'#122043'],[0,3,white]]){
    g.strokeStyle=color;g.lineWidth=width;g.strokeText('STRADA',0,dy,316);
  }
  g.fillStyle=face;g.fillText('STRADA',0,0,316);
  g.restore();
  polygon(g,ink,[[22,119],[396,119],[354,166],[43,166]]);
  for(const s of [-1,1])for(let n=0;n<3;n++){
    const l=211+s*(208-n*12),r=211+s*118;
    polygon(g,['#26c498','#fff9de','#ff533b'][n],[[l,127+n*10],[r,127+n*10],[r-s*3,134+n*10],[l-s*10,134+n*10]]);
  }
  g.save();g.translate(210,140);g.scale(1.21,1);
  label(g,'GRAND TOUR',0,0,43,gold,'center',188);g.restore();g.restore();
}
function button(g,x,y,w,h,kind,name,selected){
  g.save();g.translate(x,y);g.transform(1,0,-.145,1,9,0);
  const play=kind==='race',fg=play?ink:white;
  const fill=play?gradient(g,0,0,0,h,'#ffec70','#ffd432','#ffb816'):
    selected?gradient(g,0,0,0,h,'#215b8a','#0d3a68'):gradient(g,0,0,0,h,'#183563f5','#0b1b38f5');
  for(const [d,color] of [[5,'#0812258c'],[3,play?'#ce6a0a':'#06152c'],[0,fill]]){
    g.beginPath();g.roundRect(0,d,w-10,h,11);g.fillStyle=color;g.fill();
  }
  g.lineWidth=selected?3:1.55;g.strokeStyle=selected?white:play?'#fff5b4':'#d0e7fd6b';g.stroke();
  g.transform(1,0,.145,1,0,0);
  icon(g,kind,30,h*.5,play?22:17,play?ink:'#73e5ee');
  label(g,name,65,h*.5-1,play?42:31,fg,'left',w-129);
  if(play)icon(g,'arrow',w-51,h*.5,20,fg);
  else stroke(g,[[w-51,h*.5-7],[w-44,h*.5],[w-51,h*.5+7]],'#a2bddd',3);
  g.restore();
}
export function drawMenu(g,W,H,art,settings,ui={}){
  const small=W/H<1.09;
  const scale=small?Math.min(W/450,H/770):Math.min(W/1250,H/720);
  const w=W/scale,h=H/scale,hit={};
  const hitbox=(id,x,y,width,height)=>{hit[id]=[x*scale,y*scale,width*scale,height*scale];};
  const hot=id=>ui.hot===id;
  g.save();g.scale(scale,scale);
  const {hero,panorama,crew}=art;
  g.fillStyle=ink;g.fillRect(0,0,w,h);
  if(hero?.width){
    const rw=small?Math.max(w,Math.min(w*1.5,h*.85)):Math.max(w,Math.min(w*1.12,h*1.78));
    const rh=rw*hero.height/hero.width;
    const rx=small?w-rw:(w-rw)*.94;
    const ry=small?Math.max(0,h*.27-rh*.48):Math.min(0,(h-rh)*.54);
    g.fillStyle='#459bde';g.fillRect(0,0,w,h*.58);
    g.drawImage(hero,rx,ry,rw,rh);
    if(ry>0){
      g.fillStyle=gradient(g,0,0,0,ry+rh*.18,ink,ink,'#0b1c3e00');g.fillRect(0,0,w,ry+rh*.18);
    }
    const y=ry+rh;
    if(y<h){
      g.fillStyle=ink;g.fillRect(0,y-1,w,h-y+1);
      g.fillStyle=gradient(g,0,y-rh*.16,0,rh*.16,'#0b1c3e00',ink);g.fillRect(0,y-rh*.16,w,rh*.16+1);
    }
  }
  g.fillStyle=small?gradient(g,0,0,0,h*.79,'#05153352','#05153300','#05153300','#051533de',ink):
    gradient(g,0,0,w*.51,0,'#061b42bb','#09163778','#0b1f4500');
  g.fillRect(0,0,w,h);
  g.fillStyle=gradient(g,0,h*.71,0,h*.3,'#050e2300','#06152a67','#06152af5');
  g.fillRect(0,h*.71,w,h*.31);
  const menuW=small?Math.min(354,w*.82):340;
  const left=small?(w-menuW)*.5:Math.max(66,w*.057);
  const top=small?h-405:h*.5-95;
  if(small)logo(g,15,18,Math.min(254,w*.55));
  else logo(g,left-20,top-201,411);
  const rows=[
    ['startBtn','race',settings.mode===2?'FRIENDS':'RACE NOW',78],
    ['cupBtn','cup',ui.cup?'RESUME TOUR':'GRAND TOUR',57],
    ['garageNav','garage','GARAGE',57],
    ['setupBtn','setup','RACE SETUP',57]
  ];
  let y=top;
  for(const [id,kind,name,height] of rows){
    const x=left+(hot(id)?9:0),width=menuW+(kind==='race'?9:0);
    button(g,x,y,width,height,kind,name,hot(id));hitbox(id,left,y,width+9,height+4);
    y+=height+14;
  }
  const r=small?22:25;
  ['fullscreenBtn','soundBtn','helpBtn'].forEach((id,i)=>{
    const x=w-(small?33:51)-i*(2*r+12),y=small?37:49;
    oval(g,x,y+3,r,r,'#0c193e80');oval(g,x,y,r,r,hot(id)?'#165985':'#0c1c38de');
    g.strokeStyle=hot(id)?gold:'#ffffff94';g.lineWidth=1.6;g.stroke();
    icon(g,[ui.full?'shrink':'screen',ui.sound?'sound':'mute','help'][i],x,y,15,white);
    hitbox(id,x-r,y-r,r*2,r*2);
  });
  const barY=h-(small?86:93);
  g.fillStyle='#05152ccb';g.fillRect(0,barY,w,h-barY);
  g.fillStyle='#c1e7ff59';g.fillRect(0,barY,w,1.3);
  const c=CARS[settings.car],s=STAGES[settings.stage];
  const cy=barY+(h-barY)/2;
  const groups=small?2:4;
  const groupW=small?w/2:Math.min(w*.23,300);
  const startX=(w-groupW*groups)*.5;
  for(let i=0;i<groups;i++){
    const x=startX+i*groupW;
    const id=['currentCar','currentTrack','currentMode','currentPace'][i];
    hitbox(id,x,barY,groupW,h-barY);
    if(hot(id)){g.fillStyle='#3b8bd93b';g.fillRect(x,barY,groupW,h-barY);}
    if(i>0)stroke(g,[[x+5,cy-24],[x-3,cy+24]],'#b9d1ed47',2);
    const cx=x+(small?42:64);
    if(i===0){
      g.save();g.beginPath();g.arc(cx,cy,30,0,Math.PI*2);g.clip();
      portrait(g,crew,settings.car,cx-30,cy-30,60);g.restore();
      g.lineWidth=2.5;g.strokeStyle='#ffdd52';g.stroke();
    }else if(i===1){
      if(panorama?.width){
        g.save();g.beginPath();g.roundRect(cx-30,cy-23,60,46,8);g.clip();
        panoramaCrop(g,panorama,s.art??settings.stage,cx-30,cy-23,60,46);g.restore();
      }
    }else icon(g,i===2?'race':'gear',cx,cy,21,'#61e4df');
    const tx=cx+(small?41:46);
    const caption=['DRIVER  /  '+c.no,'STAGE  0'+(settings.stage+1),'RACE MODE','DIFFICULTY'][i];
    label(g,caption,tx,cy-16,16,'#a5bfdf');
    label(g,[c.name,s.short,MODES[settings.mode],DIFFICULTIES[settings.difficulty].name][i].toUpperCase(),tx,cy+10,small?25:29,white,'left',groupW-(tx-x)-18);
    if(i===1&&!small)icon(g,WEATHER[settings.weather].icon,x+groupW-34,cy,14,gold);
  }
  g.restore();
  return hit;
}
function panoramaCrop(g,p,stage,x,y,w,h){
  const fh=p.height/4;
  g.drawImage(p,p.width*.13,stage*fh+2,fh*w/h,fh-4,x,y,w,h);
}
