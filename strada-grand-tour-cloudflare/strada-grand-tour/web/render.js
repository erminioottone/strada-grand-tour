import {STAGES,CARS,SEGMENT,METRES,HALF_ROAD,clamp,contactView} from './data.js';
import {drawCar} from './cars.js';
import {conditionAt,surfaceAt,dynamicEnabled} from './conditions.js';
import {polygon,oval,gradient,hash,environmentArt,drawGate,drawToken} from './art.js';

const mix=(a,b,t)=>a+(b-a)*t;
const shortestAngle=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
const roadStrip=(g,p,q,left,right,color,height=0,top=height)=>{
  polygon(g,color,[p.at(left,height),p.at(right,height),q.at(right,top),q.at(left,top)]);
};
// The whole road isn't one screen-space ribbon: at a crest it folds back
// toward the foreground. Track the nearest skyline for chase/cockpit, and
// paint individual sections from far to near rather than joining folded edges.
export function roadVisibility(lines,view,height){
  const sections=[],clips=Array(lines.length).fill(Infinity);
  const forward=view===0||view===2;
  let crest=height*1.65;
  for(let i=0;i<lines.length-1;i++){
    const p=lines[i],q=lines[i+1];
    if(Math.min(p.nearDepth,q.nearDepth)<=.8)continue;
    const y=p.center[1],farY=q.center[1];
    if(forward&&y>crest+.6)clips[i]=crest;
    if(Math.min(y,farY)>height*1.65)continue;
    if(forward&&farY>=crest-.01)continue;
    sections.push(i);
    if(forward)crest=Math.min(crest,farY);
  }
  // Following cameras look down the track. TV shots can intersect a road
  // section at an angle; sort that view in camera space rather than by index.
  if(view===3)sections.sort((a,b)=>
    lines[b].depth+lines[b+1].depth-lines[a].depth-lines[a+1].depth);
  else sections.reverse();
  return {sections,clips};
}
function sample(track,u){
  const i=clamp(Math.floor(u),0,track.length-2),t=u-i;
  const a=track[i],b=track[i+1];
  return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),heading:mix(a.heading,b.heading,t)};
}
export function camera(track,state,W,H,boost,view=0,motion={},dt=1/60,shot='pass'){
  const u=state.distance/SEGMENT;
  const road=sample(track,u);
  const ahead=sample(track,u+10);
  let heading=mix(road.heading,ahead.heading,.47)+state.turn*.021;
  let slope=(ahead.y-road.y)/(10*METRES), tilt=0;
  let focal=Math.min(H*.975,W*.849)*(1-.105*boost);
  let height=3.12+state.jump*.53+.16*boost, back=8.65+.66*boost;
  let side=state.x*HALF_ROAD*.92, horizon=H*.396, anchor=road, sector=null;
  if(view===1){
    // A genuinely elevated, downward-looking view rather than a zoomed chase cam.
    height=23+state.jump*.12;back=14;tilt=.93;horizon=H*.58;
    focal=Math.min(H*.94,W*1.15);side=state.x*HALF_ROAD*.60;
    heading=mix(road.heading,ahead.heading,.24);
  }else if(view===2){
    height=1.36+state.jump*.8-.08*state.settle;back=.85;horizon=H*.415;
    focal=Math.min(H*.83,W*.83);side=state.x*HALF_ROAD;
    heading=mix(road.heading,ahead.heading,.17)+state.slide*.09+state.turn*.027;
  }else if(view===3){
    // A continuous tracking shot lasts one highlight. Moving the anchor
    // with the road avoids the old mid-jump cuts at fixed track intervals.
    const rigs={jump:[-12,16,5.7,1.8],pass:[14,13,4.7,2.4],
      crash:[-15,19,7.1,1.2],finish:[11,17,5.0,2.2]};
    const [edge,trail,lift,lead]=rigs[shot]||rigs.pass;
    const behind=sample(track,u-trail/METRES);
    const headingBase=mix(behind.heading,road.heading,.72);
    const lane=state.x*HALF_ROAD;
    anchor={x:behind.x+Math.cos(headingBase)*edge,
      y:behind.y,z:behind.z-Math.sin(headingBase)*edge};
    const look=sample(track,u+lead);
    const dx=look.x-anchor.x+Math.cos(road.heading)*lane*.62;
    const dz=look.z-anchor.z-Math.sin(road.heading)*lane*.62;
    heading=Math.atan2(dx,dz);
    height=lift;back=0;side=0;slope=0;
    tilt=Math.atan2(anchor.y+height-look.y-.78-state.jump*.33,Math.max(9,Math.hypot(dx,dz)));
    focal=Math.min(H*.94,W*1.14);
    horizon=H*.49;
    sector=shot;
  }
  if(motion.view===view&&motion.sector===sector){
    const t=1-Math.exp(-dt*(view===3?15:view===2?21:15));
    heading=motion.heading+shortestAngle(heading,motion.heading)*t;
    height=mix(motion.height,height,t);
    focal=mix(motion.focal,focal,t);
    tilt=mix(motion.tilt,tilt,t);
    side=mix(motion.side,side,t);
  }
  Object.assign(motion,{view,sector,heading,height,focal,tilt,side});
  const cs=Math.cos(heading),sn=Math.sin(heading),ct=Math.cos(tilt),st=Math.sin(tilt);
  function project(p){
    const dx=p.x-anchor.x,dz=p.z-anchor.z;
    const pos=cs*dz+sn*dx;
    const z=pos+back, dir=p.heading-heading;
    const rx=cs*dx-sn*dz-side,ry=height+anchor.y-p.y+slope*pos;
    const depth=ct*z+st*ry;
    const size=focal/Math.max(.32,depth);
    const cos=Math.cos(dir),sin=Math.sin(dir);
    const at=(lane,h=0)=>{
      const x=lane*HALF_ROAD, zz=z-x*sin, yy=ry-h;
      const k=focal/Math.max(.32,ct*zz+st*yy);
      return [W*.5+k*(rx+x*cos),horizon+k*(ct*yy-st*zz)];
    };
    const edgeDepth=ct*Math.abs(1.24*HALF_ROAD*sin);
    return {depth,nearDepth:depth-edgeDepth,size,dir,at,depthAt:(lane,h=0)=>depth-ct*lane*HALF_ROAD*sin-st*h,center:at(0),focal};
  }
  return {project,heading,horizon,slope,focal,u,ct,st};
}

export function televisionPose(cam,track,distance,lane,jump,width){
  const u=distance/SEGMENT,road=sample(track,u);
  const pt=cam.project(road),[x,y]=pt.at(lane,jump);
  const grade=(sample(track,u+1).y-sample(track,u-1).y)/(2*METRES);
  return {x,y,depth:pt.depthAt(lane,jump),dir:pt.dir,
    tvPose:{x:(x-width*.5)/pt.focal,y:(y-cam.horizon)/pt.focal,ct:cam.ct,st:cam.st,
      grade,roadSin:Math.sin(pt.dir),roadCos:Math.cos(pt.dir)}};
}
function airPitch(air){
  const u=air/1.13;
  return air?.13*Math.sin(Math.PI*u)*(2*u-1):0;
}
export function televisionLineup(cam,track,state,others,width,height){
  // A rival is often still in frame well after dropping behind on the
  // leaderboard. Cull against the TV camera, not the narrow live chase window.
  return [state,...others].filter(c=>c.distance>state.distance-6200&&c.distance<state.distance+19500)
    .map(car=>({car,pose:televisionPose(cam,track,car.distance,car.x,car.oncoming?0:car.jump||0,width)}))
    .filter(({pose})=>{
      const size=cam.focal/pose.depth;
      return pose.depth>=3&&pose.x>=-size*2.7&&pose.x<=width+size*2.7&&
        pose.y>=-size*2.7&&pose.y<=height+size*2.7;
    })
    .sort((a,b)=>b.pose.depth-a.pose.depth);
}
export class Renderer {
  constructor(canvas,panorama){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.art=environmentArt();
    this.panorama=panorama;
    this.motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.resetMotion();this.resize();
  }
  resetMotion(){this.boost=0;this.last=0;this.motion={};}
  resize(){
    this.motion={};
    this.w=window.innerWidth;this.h=window.innerHeight;
    const d=Math.min(window.devicePixelRatio||1.0,1.65,2050/Math.max(this.w,this.h));
    this.canvas.width=Math.round(this.w*d);this.canvas.height=Math.round(this.h*d);
    this.ctx.setTransform(d,0,0,d,0,0);
  }
  sky(cam,stage,weather){
    const g=this.ctx,W=this.w,H=this.h;
    const h=H*.54;
    const bottom=cam.horizon+H*(.10+clamp(cam.slope*.45,-.08,.04));
    g.fillStyle=gradient(g,0,0,0,H*.5,'#1891ef','#a9e3ff','#e0f1f1');
    g.fillRect(-W*.1,-H*.1,W*1.2,H*1.2);
    const p=this.panorama;
    if(p?.width){
      const size=Math.max(h*4,W*1.28);
      const shift=(size-W)*.395*Math.sin(cam.heading*1.35);
      const fh=p.height/4;
      g.drawImage(p,1,fh*stage+1,p.width-2,fh-2,(W-size)*.5-shift,bottom-h,size,h+1);
    }
    const s=STAGES[stage];
    g.fillStyle=weather===3?'#acbfca':stage===0?'#229cca':s.ground;
    g.fillRect(-W*.1,bottom,W*1.2,H);
    if(weather===2){
      g.save();g.globalCompositeOperation='multiply';
      g.fillStyle=gradient(g,0,0,0,H*.47,'#ad78d4','#ff8961','#ffbe65');
      g.fillRect(-W*.1,-H*.1,W*1.2,H*.75);
      g.globalCompositeOperation='screen';
      const x=W*(.68-.24*Math.sin(cam.heading)),y=H*.256;
      const sun=g.createRadialGradient(x,y,0,x,y,H*.43);
      sun.addColorStop(0,'#ffffff');sun.addColorStop(.125,'#ffec92');sun.addColorStop(.132,'#ff9933ee');sun.addColorStop(1,'#ff651400');
      g.fillStyle=sun;g.fillRect(-W*.1,-H*.1,W*1.2,H*.7);
      g.restore();
    }
    if(weather===1||weather===3){
      g.fillStyle=weather===3?gradient(g,0,0,0,H*.55,'#8ba3bde8','#b5cadaf0','#dce9eff5'):gradient(g,0,0,0,H*.5,'#253950e8','#839aafd6','#d1dfe384');
      g.fillRect(-W*.1,-H*.1,W*1.2,H*.77);
    }
  }
  overheadTerrain(lines,stage,weather){
    const g=this.ctx,W=this.w,H=this.h,lake=stage===0;
    const shades=weather===3?['#c4d2d7','#d6e0e3','#adbfc9','#edf3f4']:[
      ['#538957','#477d4c','#689c60','#80a766'],
      ['#ad823e','#b89551','#c6a450','#9e783c'],
      ['#688d4b','#799a50','#8eb165','#587d47'],
      ['#375e47','#487358','#5e875e','#709261'],
    ][stage];
    g.fillStyle=shades[0];g.fillRect(-W*.12,-H*.12,W*1.24,H*1.24);
    // These parcels are track coordinates, not a screen-space panorama.
    // The lake, fields and road all move through the very same projection.
    for(let i=lines.length-6;i>=0;i--){
      const p=lines[i],q=lines[i+5];
      if(p.index<0||p.index%5!==0||Math.min(p.depth,q.depth)<2)continue;
      for(const [a,b] of [[-8.8,-5.7],[-5.7,-3.0],[-3.0,-1.2],[1.2,3.8],[3.8,6.2],[6.2,9.1]]){
        if(Math.min(p.depthAt(a),p.depthAt(b),q.depthAt(a),q.depthAt(b))<1.6)continue;
        const key=Math.floor(p.index/15)*13+Math.floor(a)*19+stage;
        const pick=Math.floor(hash(key)*shades.length);
        const water=lake&&b<0;
        const tone=water&&weather!==3?['#328c9d','#3996a6','#3a92a4','#3691a2'][pick]:shades[pick];
        roadStrip(g,p,q,a,b,tone);
        const lane=a+(b-a)*(.22+.56*hash(key+2));
        if(water){
          const width=.22+.55*hash(key+89);
          roadStrip(g,p,lines[i+1],lane,lane+width,'#a5e8eb36');
        }else if(stage===1||stage===2){
          for(let n=1;n<4;n++){
            const start=mix(a,b,n/4);
            roadStrip(g,p,q,start,start+.045,stage===1?'#e7cb6b52':'#b4ce7652');
          }
        }
      }
    }
  }
  ground(lines,stage,weather,cam,end,visibility,view,settings){
    const g=this.ctx,W=this.w,H=this.h,s=STAGES[stage],wet=weather===1,snow=weather===3;
    const road=gradient(g,0,H*.385,0,H*.66,...(snow?['#cbd2d6','#a5b1bd','#7a8998','#607084']:wet?['#c8d6e5','#657a97','#45516e','#2f415d']:['#bcb7b3','#827e83','#5c5b67','#454557']));
    const u=cam.u;
    if(stage===0&&view!==1){
      const edge=cam.horizon+H*(.10+clamp(cam.slope*.45,-.08,.04));
      const far=lines[visibility.sections[0]+1];
      g.fillStyle=s.ground;g.fillRect(far?.center[0]??W*.5,edge,W*1.3,H);
      g.fillStyle='#bcf5ff99';
      for(let i=0;i<60;i++){
        const d=(i+1)*.008;
        g.fillRect(W*hash(i+201)*.69,edge+H*d,W*(.003+d*.088),.75+d*2);
      }
    }
    const clipTo=y=>{g.save();g.beginPath();g.rect(-W*.2,-H*.2,W*1.4,y+H*.2);g.clip();};
    const band=(group,left,right,color)=>{
      // Fill neighboring visible quads as one path to avoid hairline seams.
      // The path never joins disconnected sections across a crest.
      g.beginPath();
      for(const index of group){
        const p=lines[index],q=lines[index+1];
        g.moveTo(...p.at(left));g.lineTo(...p.at(right));
        g.lineTo(...q.at(right));g.lineTo(...q.at(left));g.closePath();
      }
      g.fillStyle=color;g.fill();
    };
    const groups=[];
    for(const n of visibility.sections){
      const last=groups.at(-1),prev=last?.at(-1);
      if(prev===n+1&&!Number.isFinite(visibility.clips[n])&&!Number.isFinite(visibility.clips[prev])){
        last.push(n);
      }else groups.push([n]);
    }
    for(const group of groups){
      const limit=visibility.clips[group[0]];
      if(Number.isFinite(limit))clipTo(limit);
      band(group,stage===0?-1.31:-3.2,3.8,snow?'#c6d6de':s.ground);
      band(group,-1.23,1.23,snow?'#edf4f6':'#d7bd93');
      band(group,-1.124,1.124,'#fffae5');
      band(group,-.985,.985,road);
      for(const n of group){
        const p=lines[n],q=lines[n+1],i=p.index;
        if(i-u>90)continue;
        if(dynamicEnabled(settings)){
          const surface=surfaceAt(settings,i/end);
          if(surface.strength>.015){
            const alpha=Math.round(surface.strength*195).toString(16).padStart(2,'0');
            roadStrip(g,p,q,-.985,.985,(surface.name==='Gravel'?'#9c8565':'#3e5a72')+alpha);
            for(const lane of [-.80,-.22,.37,.79])if((i+Math.round(lane*13))%3===0)
              roadStrip(g,p,q,lane,lane+.05,(surface.name==='Gravel'?'#e4d7b6':'#b8e4f4')+'62');
          }
        }
        for(const lane of [-.89,.8])roadStrip(g,p,q,lane,lane+.1,'#2d293817');
        if(Math.floor(i/3)%2!==0){
          roadStrip(g,p,q,-1.124,-1.012,'#ee4538');
          roadStrip(g,p,q,1.012,1.124,'#ee4538');
        }
        if(i%6<3)for(const d of [-.333,.333])roadStrip(g,p,q,d-.009,d+.009,'#fff6dbcd');
        if(!wet&&i%43<5&&i%43>1)roadStrip(g,p,q,-1.05,1.05,'#23254312');
        if(wet&&i%3===0)roadStrip(g,p,q,-.95,.95,'#bad7ff10');
        if((i>=21&&i<23)||(i>=end-2&&i<end)){
          for(let j=0;j<20;j++)roadStrip(g,p,q,-1+j*.1,-.9+j*.1,(i+j)%2?'#fffbea':'#202034');
        }
        if(p.item?.kind==='ramp'||p.item?.kind==='pad'){
          const ramp=p.item.kind==='ramp',x=p.item.x;
          const l=x-.33,r=x+.33;
          const far=lines[n+4];
          if(!far||far.nearDepth<=.8)continue;
          const top=ramp?.76:.03;
          roadStrip(g,p,far,l,r,ramp?'#5c322a':'#195d8d',0,top);
          for(const lane of [l,r-.025])roadStrip(g,p,far,lane,lane+.025,'#fff6cd',0,top);
          for(let j=0;j<3;j++){
            const a=lines[n+j],b=lines[n+j+1],v=j*top/4;
            polygon(g,ramp?'#ffbf2f':'#22fafa',[a.at(l+.04,v),b.at(x,v+top/4),a.at(r-.04,v),
              a.at(r-.04,v-.18),b.at(x,v+top/4-.18),a.at(l+.04,v-.18)]);
          }
        }
      }
      if(Number.isFinite(limit))g.restore();
    }
  }
  scenery(lines,settings,cam,clock,track,others,state,visibility){
    const g=this.ctx,W=this.w,H=this.h,stage=STAGES[settings.stage].art??settings.stage,art=this.art;
    const overhead=settings.view===1,tv=settings.view===3;
    const actors=tv?[]:others.filter(o=>o.distance>state.distance-(overhead?4250:850)&&o.distance<state.distance+19500);
    if(overhead)actors.push(state);
    actors.sort((a,b)=>b.distance-a.distance);
    let playerDrawn=false;
    const focus=settings.view===3?cam.project(sample(track,cam.u)):null;
    const target=focus?.at(state.x,.95+state.jump);
    let next=0;
    for(let j=lines.length-2;j>=0;j--){
      const p=lines[j],i=p.index,m=p.size;
      if(p.depth<1||p.depth>190)continue;
      const limit=visibility.clips[j];
      if(Number.isFinite(limit)){
        g.save();g.beginPath();g.rect(-W*.2,-H*.2,W*1.4,limit+H*.2);g.clip();
      }
      g.globalAlpha=clamp((190-p.depth)/66,0,1);
      const put=(img,lane,height,mirror=false)=>{
        const [x,y]=p.at(lane),h=m*height,w=h*img.width/img.height;
        if(x+w*.5<0||x-w*.5>W||y<0||y-h>H)return;
        if(focus&&p.depth<focus.depth){
          // A tripod can sit right next to a tree or sign. Don't let a
          // foreground billboard fill the shot or cover the car it tracks.
          const clearance=Math.max(24,W*.105);
          if(h>H*.84||(x+w*.5>target[0]-clearance&&x-w*.5<target[0]+clearance&&
            y>target[1]-H*.11&&y-h<target[1]+H*.10))return;
        }
        if(mirror){g.save();g.translate(x,y);g.scale(-1,1);g.drawImage(img,-w/2,-h,w,h);g.restore();}
        else g.drawImage(img,x-w/2,y-h,w,h);
      };
      for(const d of [-1,1]){
        const lake=stage===0&&d===-1;
        if(!lake){
          const h=hash(i+stage+d*11);
          if((i+d*7)%29===0)put(art.houses[((i+stage)%3+3)%3],d*(2.44+h*1.5),6+h*5);
          const interval=[6,11,7,5][stage];
          if((i+d*2)%interval===0){
            const tree=stage===3?2:(h>.57?1:0);
            const lane=d*(1.68+h*.78);
            const [x,y]=p.at(lane);
            if(x>-m*4&&x<W+m*4)oval(g,x-m,y,m*3,m*.26,'#16312442');
            put(art.trees[tree],lane,5.6+h*5.4);
          }
          if(stage===1&&i%3===0)put(art.flowers,d*1.59,1.28);
        }
        // Continuous stone parapets along the water and elevated steel rails.
        const h=lake?.75:.62,lane=d*1.215;
        // Beyond the first few metres, combine sections of rail into a single
        // draw. Keep signs and cars at their exact positions.
        const span=Number.isFinite(limit)||j<15?1:j<45?2:4;
        const q=lines[Math.min(lines.length-1,j+span)];
        if((j<15||(j<45?(j-15)%2===0:(j-45)%4===0))&&
          (p.at(lane)[0]>-120&&p.at(lane)[0]<W+120)){
          const rail=(a,b,c)=>polygon(g,c,[p.at(lane,a),q.at(lane,a),q.at(lane,b),p.at(lane,b)]);
          if(lake){
            rail(0,h,i%2?'#c29878':'#cda584');rail(.41,.44,'#866758');
            rail(.62,h,'#efd5ae');
          }else{
            if(span>1||i%2===0)roadStrip(g,p,p,lane-.018,lane+.018,'#465167',0,.6);
            rail(.29,.64,'#657689');rail(.46,.61,'#b1c2ce');rail(.56,.62,'#eef5ef');
          }
          roadStrip(g,p,q,lane-.034,lane+.034,'#fff3d4',h,h);
          if(i%7===0)roadStrip(g,p,q,lane-.05,lane+.05,'#f35239',h+.025,h+.025);
        }
        if(i%11===0&&i%140<63)put(art.flags[((i+stage)%3+3)%3],d*1.285,4.2,d===1);
        if(i%7===0&&p.curve*d<-.56)put(art.arrow,d*1.275,4.18,d===1);
      }
      if(i===22||i===track.length||i>0&&i%460===0&&i<track.length-120){
        drawGate(g,p.at(-1.19),p.at(1.19),i===track.length?'FINISH':i===22?'STRADA':'GRAND TOUR',m);
      }
      if(p.item?.kind==='star'&&i>cam.u){
        const [x,y]=p.at(p.item.x);
        oval(g,x,y,.55*m,.13*m,'#291c3940');
        drawToken(g,x,y,m,clock+i*.035);
      }
      while(next<actors.length&&actors[next].distance/SEGMENT>=i){
        const other=actors[next++];
        if(other===state){
          g.globalAlpha=1;
          this.player(cam,state,track,settings,clock);
          playerDrawn=true;
          continue;
        }
        const pt=cam.project(sample(track,other.distance/SEGMENT));
        const depth=other.oncoming?pt.depthAt(other.x):pt.depth;
        if(depth<2.8)continue;
        const distance=other.distance/SEGMENT;
        const jumpT=clamp((distance%460-125)/31,0,1);
        const ramp=track[Math.floor(distance/460)*460+125]?.item;
        const air=other.oncoming?0:other.jump??(ramp&&Math.abs(other.x-ramp.x)<.355?4*jumpT*(1-jumpT)*2.65:0);
        const [x,y]=pt.at(other.x,air), size=pt.focal/depth;
        const cockpitTraffic=other.oncoming&&settings.view===2;
        if(x< -size*2||x>W+size*2||(cockpitTraffic&&(y< -size*2.7||y>H+size*2.7)))continue;
        const cockpitRay=cockpitTraffic?{x:(x-W*.5)/pt.focal,y:(y-cam.horizon)/pt.focal}:null;
        if(!other.personalGhost)oval(g,x,y+size*(air+.075),size*1.4,size*.59,'#140f295e');
        drawCar(g,{x,y,depth,focal:pt.focal,car:other.car,angle:pt.dir+(other.oncoming?Math.PI:0),turn:other.turn||0,
          speed:other.speed,spin:other.distance*.022,headingImpact:contactView(other),clock,ghost:other.personalGhost?'personal':other.online,civilian:other.oncoming,cockpitRay});
        if(!overhead&&!other.oncoming&&pt.depth<36&&pt.depth>9){
          const color=other.personalGhost?'#90e9ff':CARS[other.car].color;
          const h=pt.size*2.35;
          polygon(g,'#112038',[ [x-10,y-h-10],[x+10,y-h-10],[x,y-h+1] ]);
          polygon(g,color,[ [x-7,y-h-9],[x+7,y-h-9],[x,y-h-2] ]);
        }
      }
      if(Number.isFinite(limit))g.restore();
    }
    g.globalAlpha=1;
    if(overhead&&!playerDrawn)this.player(cam,state,track,settings,clock);
  }
  overheadRaceMarkers(cam,state,track,settings,others){
    const g=this.ctx,W=this.w,H=this.h;
    const own=cam.project(sample(track,cam.u));
    const [x,y]=own.at(state.x,.42);
    // One high-contrast marker identifies the player even in a tight pack.
    const tip=y+Math.max(14,own.size*.62);
    polygon(g,'#0b192c',[[x,tip-6],[x-11,tip+10],[x+11,tip+10]]);
    polygon(g,'#ffde5c',[[x,tip-3],[x-8,tip+8],[x+8,tip+8]]);
    const pack=others.filter(o=>Math.abs(o.distance-state.distance)<6800)
      .sort((a,b)=>Math.abs(a.distance-state.distance)-Math.abs(b.distance-state.distance));
    const used=[[x,tip]];
    g.textAlign='center';g.textBaseline='middle';g.font='800 10px Arial,sans-serif';
    for(const o of pack){
      const p=cam.project(sample(track,o.distance/SEGMENT));
      if(p.depth<4)continue;
      const [rx,ry]=p.at(o.x,2.4+(o.jump||0));
      if(rx<14||rx>W-14||ry<86||ry>H-85||used.some(([a,b])=>Math.abs(a-rx)<25&&Math.abs(b-ry)<16))continue;
      used.push([rx,ry]);
      const car=CARS[o.car];
      g.fillStyle='#10213bdc';g.fillRect(rx-11,ry-8,22,15);
      g.fillStyle=o.personalGhost?'#90e9ff':car.color;g.fillRect(rx-11,ry-8,3,15);
      g.fillStyle='#fff';g.fillText(o.personalGhost?'PB':o.oncoming?'!':car.no,rx+1,ry);
    }
  }
  player(cam,state,track,settings,clock){
    const g=this.ctx,car=settings.car;
    const pt=cam.project(sample(track,cam.u));
    const [x,base]=pt.at(state.x);
    const f=pt.size;
    const rough=Math.abs(state.x)>1;
    const motion=state.speed/6800;
    const smoke=state.drifting||state.skid>0||rough||settings.weather===1;
    const bob=Math.sin(state.distance*.007)*motion*(rough?.045:.012);
    const y=base-(state.jump+bob)*f+state.settle*.10*f;
    if(!state.air&&motion>.25&&smoke){
      for(const d of [-1,1])for(let i=0;i<18;i++){
        const t=(clock*2.1+i/18)%1;
        const k=x+f*(d*(1.08+hash(i)*.64*t)-state.slide*t*1.44);
        g.globalAlpha=.46*(1-t);
        oval(g,k,base+f*(.36+t*.72-hash(i+80)*t),f*(.16+.68*t),f*(.11+.45*t),rough?'#e1ba7f':'#f1f9ff');
      }
      g.globalAlpha=1;
    }
    g.save();g.translate(x,base+.14*f);g.scale(1,.48);
    const sh=g.createRadialGradient(0,0,.67*f,0,0,1.87*f);
    sh.addColorStop(0,'#111122d4');sh.addColorStop(.42,'#171229a8');sh.addColorStop(1,'#10142a00');
    g.globalAlpha=1-state.jump*.19;oval(g,0,0,f*1.9,f*1.9,sh);g.restore();
    if(settings.weather===1)oval(g,x,base+.67*f,f*1.8,f*.3,CARS[car].color+'44');
    drawCar(g,{x,y,depth:pt.depth,focal:pt.focal,car,turn:state.turn,slide:state.slide,angle:pt.dir,
      roll:state.turn*.035+state.slide*.066+state.jump*.024,pitch:state.air?(state.air-.57)*.22:-.075*state.settle,
      speed:state.speed,spin:state.distance*.022,headingImpact:contactView(state),brake:settings.brake,boosting:state.boosting,clock});
  }
  televisionCars(cam,state,track,settings,others,clock){
    const g=this.ctx,entries=televisionLineup(cam,track,state,others,this.w,this.h);
    for(const {car,pose} of entries){
      const size=cam.focal/pose.depth,pt=cam.project(sample(track,car.distance/SEGMENT));
      const [x,y]=pt.at(car.x);
      oval(g,x,y+size*.095,size*1.28,size*.32,'#141a2e82');
    }
    for(const {car,pose} of entries){
      const player=car===state;
      drawCar(g,{...pose,focal:cam.focal,car:player?settings.car:car.car,
        angle:pose.dir+(car.oncoming?Math.PI:0),turn:car.turn||0,slide:car.slide||0,pitch:airPitch(car.air||0),
        speed:car.speed,spin:car.distance*.022,headingImpact:contactView(car),clock,
        brake:player&&settings.brake,boosting:player&&car.boosting,ghost:car.online,civilian:car.oncoming});
    }
  }
  dashboard(state,settings){
    const g=this.ctx,W=this.w,H=this.h,c=CARS[settings.car];
    const y=H*.79;
    polygon(g,c.dark,[[0,H*.68],[W*.19,y],[W*.81,y],[W,H*.68],[W,H],[0,H]]);
    polygon(g,c.color,[[W*.13,H*.84],[W*.34,H*.76],[W*.66,H*.76],[W*.87,H*.84]]);
    polygon(g,'#101620',[[0,H*.84],[W*.30,H*.82],[W*.70,H*.82],[W,H*.84],[W,H],[0,H]]);
    const r=Math.min(W*.16,H*.155),cx=W*.50,cy=H*.965;
    g.save();g.translate(cx,cy);g.rotate(state.turn*.83);
    g.strokeStyle='#59636d';g.lineWidth=r*.16;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
    g.strokeStyle='#20262e';g.lineWidth=r*.105;g.stroke();
    g.beginPath();g.moveTo(-r*.86,-r*.36);g.lineTo(0,0);g.lineTo(r*.86,-r*.36);g.moveTo(0,0);g.lineTo(0,r*.86);g.stroke();
    oval(g,0,0,r*.27,r*.23,c.dark);g.restore();
  }
  render(state,settings,track,others,clock){
    const g=this.ctx,W=this.w,H=this.h;
    const condition=conditionAt(settings,state.distance,track.length*SEGMENT);
    // Keep base options for projected road sections; the local weather is
    // calculated from the recorded road position, including in TV replays.
    const roadSettings=settings;
    settings={...settings,weather:condition.weather};
    const dt=clamp(clock-this.last,0,.1);this.last=clock;
    this.boost+=((state.boosting?1:0)-this.boost)*(1-Math.exp(-dt*5));
    const reduce=this.motionPreference?.matches;
    const cam=camera(track,state,W,H,reduce?0:this.boost,settings.view,this.motion,dt,settings.replayShot);
    const jolt=reduce||settings.view===3?0:Math.min(W,H)*.005*(state.impactPulse||0);
    const start=Math.floor(cam.u)-(settings.view===3?54:settings.view===1?17:5);
    const lines=[];
    for(let i=start;i<=start+125;i++){
      const seg=track[i]||sample(track,i);
      const pt=cam.project(seg);
      lines.push({...pt,index:i,item:seg.item,curve:seg.curve||0});
    }
    g.save();
    g.translate(W*.5+Math.sin(clock*65)*jolt,H*.5+Math.cos(clock*53)*jolt*.6);
    if(!settings.view&&!reduce)g.rotate((state.turn*.008+state.slide*.014)*state.speed/6800);
    g.translate(-W*.5,-H*.5);
    const visibility=roadVisibility(lines,settings.view,H);
    const scenery=STAGES[settings.stage].art??settings.stage;
    if(settings.view===1)this.overheadTerrain(lines,scenery,settings.weather);
    else this.sky(cam,scenery,settings.weather);
    this.ground(lines,settings.stage,settings.weather,cam,track.length,visibility,settings.view,roadSettings);
    this.scenery(lines,settings,cam,clock,track,others,state,visibility);
    if(settings.view===3)this.televisionCars(cam,state,track,settings,others,clock);
    if(settings.weather!==0){
      g.fillStyle=settings.weather===3?'#dcebf044':settings.weather===1?'#24437842':'#ed65312d';g.fillRect(-W*.1,-H*.1,W*1.2,H*1.2);
    }
    if(dynamicEnabled(roadSettings)&&condition.visibility<1){
      // Distant mist softens the view but keeps the immediate driving line
      // and the HUD clear. All scenery remains projected from track space.
      const haze=Math.round((1-condition.visibility)*210).toString(16).padStart(2,'0');
      g.fillStyle=gradient(g,0,0,0,H*.76,'#d7e4ea'+haze,'#d7e4ea'+haze,'#d7e4ea00');
      g.fillRect(-W*.1,-H*.1,W*1.2,H*1.2);
    }
    if(settings.view===1)this.overheadRaceMarkers(cam,state,track,settings,others);
    else if(settings.view===0)this.player(cam,state,track,settings,clock);
    g.restore();
    if(settings.view===2)this.dashboard(state,settings);
    if(settings.weather===1){
      g.strokeStyle='#e6fbff80';g.lineWidth=1.2;g.beginPath();
      for(let i=0;i<130;i++){
        const x=(hash(i)*W+clock*50)%W,y=(hash(i+131)*H+clock*620)%H;
        g.moveTo(x,y);g.lineTo(x+(x-W*.5)*state.speed/170000,y+17);
      }
      g.stroke();
    }
    if(settings.weather===3&&!reduce){
      g.fillStyle='#f7fcffcc';g.beginPath();
      for(let i=0;i<85;i++){
        const x=(hash(i)*W+clock*(12+hash(i+81)*32))%W;
        const y=(hash(i+131)*H+clock*(19+hash(i+215)*29))%H;
        const radius=.8+hash(i+45)*1.6;
        g.moveTo(x+radius,y);g.arc(x,y,radius,0,Math.PI*2);
      }
      g.fill();
    }
    if(settings.view!==3&&!reduce&&(this.boost>.035||state.drafting)){
      g.save();g.translate(W*.5,H*.43);g.lineCap='round';
      g.globalAlpha=Math.max(this.boost,.15);
      for(let i=0;i<44;i++){
        const angle=i*2.4,r=.28+((clock*1.5+hash(i))%1)*.43;
        const x=Math.cos(angle)*W,y=Math.sin(angle)*H;
        g.strokeStyle=i%3?'#fffaf574':'#4beeffb2';g.lineWidth=1+hash(i)*3;
        g.beginPath();g.moveTo(x*r,y*r);g.lineTo(x*r*1.26,y*r*1.26);g.stroke();
      }
      g.restore();
    }
    const vignette=gradient(g,0,0,0,H,'#06153352','#06153300','#06153300','#06153300','#06153366');
    g.fillStyle=vignette;g.fillRect(0,0,W,H);
  }
}
