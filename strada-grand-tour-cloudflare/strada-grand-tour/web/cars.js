import {CARS,clamp} from './data.js';

// Local car coordinates in metres, +z forward, axle centres at ±1.17.
// Project the panels, trim and turning wheels through the same perspective
// camera. Curved panels use projected Bézier control points.
export function cockpitCarPoint(x,y,z,depth,ray){
  const k=depth/Math.max(.35,depth+z);
  // Project around the actual camera origin, not around the car's own
  // screen center. This matters when an oncoming car is close and off-axis.
  return [(x-ray.x*z)*k,(y-ray.y*z)*k];
}
export function televisionCarPoint(x,y,z,depth,pose){
  const height=y+pose.grade*(x*pose.roadSin+z*pose.roadCos);
  return cockpitCarPoint(x,-pose.ct*height-pose.st*z,pose.ct*z-pose.st*height,depth,pose);
}
const roadPaint=[
  ['#5a9daf','#1c5368'],['#dcac55','#79521f'],['#8988b7','#45426d'],
  ['#be755b','#6d433b'],['#81a992','#345944'],['#809bc4','#3b5178']
];
export function drawCar(g,{x,y,depth,focal,car,turn=0,slide=0,angle=0,roll=0,pitch=0,
  boosting=false,brake=false,speed=0,clock=0,spin=0,headingImpact=0,ghost=false,civilian=false,cockpitRay=null,tvPose=null}){
  const c=civilian?{color:roadPaint[car][0],dark:roadPaint[car][1],accent:'#e5eef0'}:CARS[car];
  const coupe=car===0, mini=car===1, sport=car===2, truck=car===3, retro=car===4, rally=car===5;
  const scale=focal/depth;
  const yaw=angle+clamp(turn*.16+slide*.45,-.62,.62)+headingImpact;
  const co=Math.cos(yaw),si=Math.sin(yaw), side=si<0?-1:1, sideOn=Math.abs(si)>.075;
  const wide=truck?1.08:mini?.89:sport?1.09:1;
  const len=mini?.82:retro?.93:1;
  const high=truck?1.33:mini?1.1:sport?.81:retro?1.1:.99;
  g.save();
  g.translate(x,y);
  g.rotate(roll);
  g.scale(scale,scale);
  if(ghost)g.globalAlpha*=ghost==='personal'?.43:.78;
  const cp=Math.cos(pitch),sp=Math.sin(pitch);
  const P=tvPose?(u,v,w)=>{
    u*=wide;v*=high;w*=len;
    const h=v*cp+w*sp;
    w=w*cp-v*sp;
    return televisionCarPoint(u*co+w*si,h,w*co-u*si,depth,tvPose);
  }:(u,v,w)=>{
    u*=wide;v*=high;w*=len;
    const d=w*co-u*si,x=u*co+w*si;
    if(cockpitRay)return cockpitCarPoint(x,-v,d,depth,cockpitRay);
    const k=depth/Math.max(.35,depth+d);
    return [x*k,-(v+d*(.346+pitch))*k];
  };
  function path(fill,pts,stroke,width=.01){
    g.beginPath();
    for(let i=0;i<pts.length;i++){
      const p=pts[i];
      if(i===0)g.moveTo(...p);
      else if(p.length===2)g.lineTo(...p);
      else if(p.length===4)g.quadraticCurveTo(...p);
      else g.bezierCurveTo(...p);
    }
    if(fill){g.closePath();g.fillStyle=fill;g.fill();}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
  }
  function grad(v1,v2,...colors){
    const fill=g.createLinearGradient(0,-v1,0,-v2);
    colors.forEach((v,i)=>fill.addColorStop(i/(colors.length-1),v));
    return fill;
  }
  function panel(u,v,w,a,b,z,fill,stroke,width){
    path(fill,[P(u,v,w),P(a,v,w),P(a,b,z),P(u,b,z)],stroke,width);
  }
  function rim(cx,cy,cz,rx,ry,fill,stroke,width=.011){
    const [a,b]=P(cx,cy,cz);
    const k=depth/Math.max(.35,depth+cz*len*co-cx*wide*si);
    g.beginPath();
    if(tvPose){
      for(let j=0;j<=16;j++){
        const theta=Math.PI*j/8,q=P(cx+rx*Math.cos(theta),cy+ry*Math.sin(theta),cz);
        if(j===0)g.moveTo(...q);else g.lineTo(...q);
      }
    }else g.ellipse(a,b,Math.abs(rx*co*k),Math.abs(ry*k),-si*.24,0,Math.PI*2);
    g.fillStyle=fill;g.fill();
    if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke();}
  }
  const rubber='#11111c', chrome=grad(-.68,.74,'#141829','#636980','#effaff','#536070','#f7ffff');
  const paint=grad(-.66*high,.88*high,'#13152b',c.dark,c.dark,c.color,c.color,'#c7ffff',c.color);
  const glass=grad(.16,1.66,'#10172c','#24334b','#366380','#abecff');
  const wheels=(s,z)=>{
    const r=(truck?.439:mini?.325:.37)/high,u=s*.91;
    const steer=z>0?turn*.32:0;
    const edge=(a,R=r,offset=.17)=>P(u+s*offset+Math.sin(steer)*R*Math.sin(a),r+R*Math.cos(a),z+R*Math.sin(a));
    const disk=(R,off)=>Array.from({length:18},(_,i)=>edge(i*Math.PI/9,R,off));
    const skin=grad(-.52,.83,'#141420','#272637','#11121c','#343043');
    if(scale<16){
      path(rubber,disk(r,.17));return;
    }
    path(rubber,disk(r,-.13));
    const outer=disk(r,.17),inner=disk(r,-.13);
    // A convex tyre sleeve drawn in one pass instead of 18 separate patches.
    const bottom=9;
    path(skin,[inner[0],outer[0],outer[bottom],inner[bottom]]);
    path(skin,[...outer.slice(bottom),outer[0],inner[0],...inner.slice(bottom).reverse()]);
    for(let i=0;i<3;i++)path(null,disk(r,-.07+i*.077).slice(9),rubber,.019);
    path(rubber,disk(r,.17),'#414157',.009);
    if(scale<24)return;
    const trim=retro?'#fff5d5':coupe?'#f4af62':'#abb3bd';
    path('#232438',disk(r*.72,.18),trim,retro?.057:.026);
    const spokes=truck?6:9;
    for(let j=0;j<spokes;j++){
      const a=j*(Math.PI*2/spokes)+spin;
      path(null,[edge(a,r*.1,.19),edge(a+.28,r*.66,.19)],trim,.025);
    }
    path('#68738b',disk(r*.18,.2),trim);
  };
  for(const s of [-1,1]){
    if(s!==side||!sideOn)wheels(s,co<-.24?1.17:-1.17);
  }
  path(c.dark,[P(-.93,.55,-1.66),P(.93,.55,-1.66),P(.96,.77,.9),P(.74,1.37,.45),P(-.74,1.37,.45),P(-.96,.77,.9)]);
  // Side rail with recessed door and rear fender.
  const a=side;
  path(paint,[P(a*.9,.27,-1.75),P(a*.94,.28,1.84),P(a*.94,.9,1.68),
    [...P(a,1.1,.38),...P(a*.94,1.01,-1.39)],P(a*.92,.75,-1.79)]);
  path(c.accent,[P(a*1.01,.36,-1.53),P(a*1.01,.42,1.59),P(a*1.01,.48,1.59),P(a*1.01,.47,-1.53)]);
  if(sideOn){
    wheels(a,1.17);wheels(a,-1.17);
    for(const z of [-1.17,1.17]){
      path(null,[P(a*1.065,.36,z-.42),[...P(a*1.065,.89/high,z-.35),...P(a*1.065,.89/high,z+.37),...P(a*1.065,.37,z+.43)]],truck?rubber:c.color,.044);
    }
    if(!civilian){
    const p=P(a*1.018,.63,-.01);
    g.save();g.translate(...p);g.rotate(-.16*a);g.scale(Math.max(.12,Math.abs(si)),1);
    g.fillStyle='#fffbec';g.beginPath();g.arc(0,0,.222,0,Math.PI*2);g.fill();
    g.scale(.01,.01);g.fillStyle='#13182d';g.font='900 23px Arial';g.textAlign='center';g.fillText(c.no,0,8);g.restore();
    }
  }
  // Cabin, wing mirrors and chrome roofline.
  const roof=mini?1.58:retro?1.55:truck?1.49:1.45;
  const back=truck?-.12:mini||rally?-1.42:-1.35;
  const top=truck?.02:mini||rally?-1.04:-.59;
  for(const s of [-1,1]){
    panel(s*.74,.91,.86,s*1.13,1.03,.86,c.dark);
    rim(s*1.115,1.05,.82,.13,.076,coupe?'#ff6020':rally?c.accent:c.color,c.dark,.019);
    rim(s*1.116,1.055,.81,.095,.049,glass);
  }
  path(glass,[P(a*.83,.91,back),P(a*.71,roof,top),P(a*.64,roof-.04,.64),
    P(a*.81,.96,1.18)],c.dark,.037);
  path(retro||mini?c.accent:c.color,[P(-.72,roof-.09,top),P(-.63,roof-.035,.65),
    [...P(0,roof+.05,.88),...P(.63,roof-.035,.65)],P(.72,roof-.09,top),
    [...P(0,roof+.1,top),...P(-.72,roof-.09,top)]],'#ffffffa6',.018);
  const stripes=civilian?[]:coupe?[[-.29,-.055],[.055,.29]]:sport?[[-.49,-.29],[.29,.49]]:rally?[[.18,.39]]:[];
  for(const [u,v] of stripes) panel(u,roof+.016,top,v,roof+.01,.73,c.accent);
  if(truck&&!civilian) {
    for(let i=-1;i<2;i++)rim(i*.39,roof+.14,.45,.154,.135,'#202535','#b6c4cd',.028);
    panel(-.77,roof+.02,.44,.77,roof+.07,.44,rubber);
  }
  // An original number roundel keeps each driver's identity readable from
  // overhead without putting a face on the rear-facing glass.
  if(scale>=12&&!civilian){
    const R=(u,w)=>P(u,roof+.028,w);
    const center=.28, rx=.29, rz=.29;
    path('#fff3d4',Array.from({length:16},(_,i)=>{
      const theta=i*Math.PI/8;
      return R(rx*Math.cos(theta),center+rz*Math.sin(theta));
    }),c.dark,.026);
    const [nx,ny]=R(0,center);
    const [ax,ay]=R(.21,center);
    const [bx,by]=R(0,center+.21);
    const flatten=clamp(Math.abs((ax-nx)*(by-ny)-(ay-ny)*(bx-nx))/.044,.29,1.1);
    g.save();g.translate(nx,ny);
    g.rotate(Math.atan2(ay-ny,ax-nx)+(co<0?Math.PI:0));
    g.scale(.01,.01*flatten);g.fillStyle='#182339';
    g.font='900 30px Arial';g.textAlign='center';g.textBaseline='middle';
    g.fillText(c.no,0,1,44);g.restore();
  }
  if(co>-.22){
    function rearWindow(k,inset){
      return [P(-.88*k,.92+inset,back),P(-.73*k,roof-.15-inset,top),
        [...P(-.69*k,roof+.06-inset,top),...P(.69*k,roof+.06-inset,top),...P(.73*k,roof-.15-inset,top)],
        P(.88*k,.92+inset,back),[...P(0,.84+inset,back),...P(-.88*k,.92+inset,back)]];
    }
    path(retro||mini?c.accent:c.color,rearWindow(1,0),c.dark,.024);
    path(glass,rearWindow(.88,.057),'#12243c',.024);
    path('#b3e8fa55',[P(-.62,roof-.123,top),P(-.15,roof-.05,top),
      P(-.4,.985,back),P(-.72,1.02,back)]);
    if(scale>25)for(let i=1;i<4;i++){
      const t=i*.21,h=1+(roof-1.11)*t, z=back+(top-back)*t;
      path(null,[P(-.7,h,z),P(.7,h,z)],'#9fd4e338',.009);
    }
    const tail=truck?-.37:-1.27;
    // Boot lid, trunk stripes and haunches.
    path(truck?'#303043':grad(.1,1.18,c.dark,c.color,'#f1ffff',c.color),[
      P(-.86,.945,tail),P(.86,.945,tail),P(.98,.88,-1.68),
      P(.81,.8,-1.85),P(-.81,.8,-1.85),P(-.98,.88,-1.68)]);
    for(const [u,v] of stripes)panel(u,.93,tail,v,.82,-1.83,c.accent);
    for(const s of [-1,1]){
      path(paint,[P(.73*s,.85,-1.82),P(.78*s,1.02,-.59),
        [...P(1.07*s,1.02,-.8),...P(1.06*s,.85,-1.71)],P(.97*s,.52,-1.81)]);
      path(null,[P(s*.98,.86,-1.7),P(s*.91,1,-.82)],'#ffffff95',.016);
      if(truck){
        for(const h of [1,1.12])path(null,[P(.92*s,h,-1.8),P(.92*s,h,-.16)],'#a26438',.073);
        for(const z of [-1.62,-.52])panel(.9*s,.92,z,.95*s,1.19,z,rubber);
      }
    }
    const Z=-1.85;
    const Q=(u,v)=>P(u,v,Z+.14*u*u);
    path(paint,[Q(-.97,.25),[...Q(-1.17,.77),...Q(-.89,.91)], [...Q(0,.78),...Q(.89,.91)],
      [...Q(1.17,.77),...Q(.97,.25)], [...Q(0,.11),...Q(-.97,.25)]],c.dark,.012);
    for(const [u,v] of stripes)path(c.accent,[Q(u,.86),Q(v,.86),Q(v,.24),Q(u,.24)]);
    path(null,[Q(-.92,.885),[...Q(0,.763),...Q(.92,.885)]],'#ffffffa1',.018);
    path(truck||retro||mini?chrome:'#172032',[Q(-.98,.37),[...Q(0,.26),...Q(.98,.37)],
      Q(.93,.21),[...Q(0,.07),...Q(-.93,.21)]],'#10152c',.014);
    for(const s of [-1,1]){
      if(rally||sport||truck){
        const h=truck?.48:.613;
        const lights=(dx,dy)=>[Q(s*(.48+dx),h+dy),Q(s*(.96-dx),h+.06+dy),Q(s*(.96-dx),.83-dy),Q(s*(.45+dx),.8-dy)];
        path('#55132b',lights(0,0),'#14192b',.025);
        path(brake?'#fff4d2':'#ff343c',lights(.026,.034),'#ff5955',.014);
      }else{
        for(const u of (coupe?[.62,.83]:[.775])){
          const r=coupe?.087:.129;
          rim(s*u,.676,Z+.14*u*u,r+.028,r+.026,'#331325','#ddced3',.014);
          rim(s*u,.676,Z+.14*u*u,r,r,'#ad0721','#ff623d',.021);
          rim(s*u,.688,Z+.14*u*u,r*.73,r*.72,brake?'#fffadc':'#ff382d');
          rim(s*u,.72,Z+.14*u*u,r*.6,r*.14,'#ffd9a8');
        }
      }
      if(brake&&scale>20){
        const p=Q(s*.74,.68),glow=g.createRadialGradient(...p,0,...p,.48);
        glow.addColorStop(0,'#ff4400bb');glow.addColorStop(1,'#ff000000');
        g.fillStyle=glow;g.fillRect(p[0]-.48,p[1]-.48,.96,.96);
      }
      rim(s*.64,.231,-1.895,.108,.073,'#040815','#a0a4b4',.025);
      if(boosting){
        const l=.76+.12*Math.sin(clock*65+s);
        const jet=(size,color)=>path(color,[P(s*.64-size,.245,-1.91),P(s*.64,.2,-1.91-10*l*size),P(s*.64+size,.245,-1.91)]);
        jet(.16,'#00cbff80');jet(.11,'#22eeff');jet(.072,'#fffce2');
      }
    }
    panel(-.29,.388,Z-.02,.29,.585,Z-.02,'#12182c','#8395a9',.013);
    const [tx,ty]=P(0,.485,Z-.023);
    if(scale>17&&!civilian){
      g.save();g.translate(tx,ty);g.rotate(-si*.3);g.scale(.01*co,.01);
      g.fillStyle='#ffedb9';g.font='19px Grid, Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';
      g.fillText(c.name.toUpperCase(),0,0,52);g.restore();
    }
    rim(0,.69,Z,.076,.073,chrome,'#374055');
    rim(0,.69,Z,.057,.055,c.dark);
    if(!civilian&&(coupe||sport||rally)){
      const wh=coupe?1.075:sport?1.365:1.54;
      for(const s of [-1,1])panel(.64*s,.88,-1.52,.73*s,wh,-1.694,rubber);
      panel(-1.055,wh,-1.74,1.055,wh+.085,-1.74,rubber);
      panel(-1.063,wh+.08,-1.74,1.063,wh+.073,-1.48,'#323851','#b4c6cb',.009);
      for(const s of [-1,1])panel(s*.996,wh-.026,-1.74,s*1.066,wh+.123,-1.74,sport?c.accent:c.color);
    }
  }
  if(co<.04){
    // Windshield eyes and a curved bumper expression belong only on the
    // front. Ease them in at profile; the rear window remains plain glass.
    const facing=clamp((.04-co)*2.65,0,1);
    const W=(u,t)=>P(u*(1-.15*t),.96+(roof-.99)*t,1.19-.53*t);
    const N=(u,v)=>P(u,v,1.91-.17*u*u);
    const iris=['#358193','#9a612c','#6563a8','#68743d','#4b8c67','#376dbe'][car];
    const tilt=[.015,.057,-.080,-.01,.028,-.045][car];
    const smile=[.11,.16,.03,.075,.12,.07][car];
    g.save();g.globalAlpha*=facing;
    path(paint,[P(-.95,.79,1.73),P(-.74,.96,1.17),P(.74,.96,1.17),
      P(.95,.79,1.73),[...N(.91,.70),...N(0,.69),...N(-.91,.70)]],c.dark,.022);
    path(glass,[W(-.82,0),W(-.72,1),[...W(0,1.09),...W(.72,1)],
      W(.82,0),[...W(0,-.07),...W(-.82,0)]],c.dark,.034);
    const nose=grad(.16,1.05,c.dark,c.color,'#d7f7ff',c.color);
    path(nose,[N(-1,.43),[...N(-1.04,.80),...N(-.78,.81)],
      [...N(0,.70),...N(.78,.81)],[...N(1.04,.80),...N(1,.43)],
      N(.92,.20),[...N(0,.065),...N(-.92,.20)]],c.dark,.028);
    for(const s of [-1,1]){
      const headlight=(a,b)=>[N(s*.52,.64+b),N(s*.89-a,.73),
        [...N(s*.95-a,.60),...N(s*.83-a,.54+b)],N(s*.57,.53+b)];
      path(c.dark,headlight(0,0),'#1c344b',.021);
      path('#f9efcb',headlight(.029,.035),'#c4ebee',.015);
    }
    const half=civilian?.34:mini?.44:sport?.34:.41;
    path('#162035',[N(-half,.41),[...N(0,.35),...N(half,.45)],
      [...N(half*.56,.24-smile*.58),...N(-half*.5,.25-smile*.58),...N(-half,.41)]],c.dark,.018);
    if(scale>=18&&!civilian)path('#fff0d3',[N(-half*.76,.397),[...N(0,.358),...N(half*.76,.419)],
      [...N(0,.29),...N(-half*.76,.397)]]);
    if(civilian&&scale>=17){
      // A silver bumper and distinct white headlamps identify traffic
      // without changing the race crew's number roundels or liveries.
      path(null,[N(-.77,.25),[...N(0,.15),...N(.77,.25)]],'#b8cbd3',.023);
      const wash=[W(-.69,.55),W(-.54,.9),W(-.30,1),W(-.62,.31)];
      path('#bbebff50',wash);
    }
    if(scale>=10&&facing>.30){
      const look=clamp(turn*.05+slide*.038,-.069,.069);
      const shape=(mx,my,rx,ry)=>Array.from({length:14},(_,i)=>{
        const angle=i*Math.PI/7;
        return W(mx+rx*Math.cos(angle),my+ry*Math.sin(angle));
      });
      for(const s of [-1,1]){
        const mid=s*.354, top=.82+tilt*s;
        path('#fff5df',[W(mid-.265,.245),
          [...W(mid-.32,top-.08),...W(mid+.21,top+.11),...W(mid+.268,top-.03)],
          [...W(mid+.325,.21),...W(mid+.19,.15),...W(mid-.22,.18)]],'#203248',.018);
        path(iris,shape(mid+look,.474+tilt*.5,.131,.219));
        path('#18243b',shape(mid+look,.46+tilt*.5,.068,.136));
        if(scale>=20)path('#fff5df',shape(mid+look-.031,.535+tilt*.5,.038,.061));
        path(null,[W(mid-.22,top+.045),[...W(mid,top+.19),...W(mid+.21,top+.015)]],
          c.dark,sport?.051:.040);
      }
    }
    g.restore();
  }
  g.restore();
}
