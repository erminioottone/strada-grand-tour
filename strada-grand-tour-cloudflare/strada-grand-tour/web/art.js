// Paint small roadside details once, then project them on the course.
export function polygon(g,fill,points){
  g.beginPath();
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.closePath();g.fillStyle=fill;g.fill();
}
export function oval(g,x,y,w,h,fill){
  g.fillStyle=fill;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
}
export function gradient(g,x,y,w,h,...colors){
  const grad=g.createLinearGradient(x,y,x+w,y+h);
  colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
  return grad;
}
export function hash(i){
  let x=(i+11)*7919|0; x=Math.imul(x^x>>>15,0x45d9f3b);
  return ((x^x>>>16)>>>0)/4294967296;
}
export function sprite(w,h,paint){
  const out=document.createElement('canvas');
  out.width=w;out.height=h;
  const g=out.getContext('2d');
  paint(g);
  return out;
}
function tree(type){
  return sprite(320,480,g=>{
    const cypress=type===0,pine=type===2;
    const trunk=gradient(g,138,0,43,0,'#3b2733','#735044','#ae7952','#765342');
    polygon(g,trunk,[[136,480],[152,106],[163,70],[172,291],[187,480]]);
    if(type===1){
      for(const s of [-1,1]) polygon(g,trunk,[[151,333],[157+s*90,160],[175+s*80,168],[164,352]]);
    }
    const leaves=(x,y,w,h,i)=>{
      const colors=type===1?['#203f32','#3d732e','#8bac29','#ccdf63']:
        pine?['#0b3440','#145449','#328053','#81b953']:['#0e383b','#185540','#407e32','#98b937'];
      const m=gradient(g,x-w*.66,y+h*.63,w*1.35,-h*1.36,...colors);
      oval(g,x,y,w,h,m);
      for(let j=0;j<90;j++){
        const a=hash(i*41+j)*Math.PI*2,r=hash(i*35+j+90);
        const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
        const rad=w*(.03+.16*hash(i*7+j+120));
        const col=colors[Math.max(0,Math.min(3,Math.floor(1.3+dx-dy+hash(j)*.7)))];
        oval(g,x+w*dx,y+h*dy,rad,rad*(cypress?1.7:1.04),col+'a6');
      }
    };
    if(cypress){
      for(let i=0;i<11;i++)leaves(159+4*Math.sin(i),364-31*i,50-3.74*i,55,i);
      polygon(g,'#739a39',[[151,65],[163,1],[170,67]]);
    }else if(pine){
      for(let i=0;i<9;i++){
        const y=398-39*i,r=147-15*i;
        polygon(g,gradient(g,160-r,0,r*2,0,'#0e3341','#145344','#428642'),[[160,Math.max(3,y-117)],[160-r,y],[161,y+11],[160+r,y-4]]);
        for(let j=-2;j<3;j++)leaves(160+j*r*.37,y-6-Math.abs(j)*2,r*.23,18,i*6+j);
      }
    }else {
      for(let i=0;i<10;i++)leaves(158+Math.sin(i*1.79)*82,175+Math.cos(i*1.79)*67,66,79,i);
      leaves(166,109,91,92,34);
    }
  });
}
function villa(id){
  return sprite(420,370,g=>{
    const facade=['#ffaf58','#ffc997','#fae6b2'][id];
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    const shutter=id===1?'#195756':'#2c5b50';
    rect(45,99,264,271,facade);rect(309,99,95,271,'#b36352');
    rect(262,22,32,55,'#cc7a5a');rect(257,16,43,9,'#824135');
    polygon(g,'#8a403a',[[23,105],[129,21],[287,33],[420,106]]);
    polygon(g,'#ee6c37',[[23,101],[133,19],[330,105]]);
    rect(36,101,292,10,'#863935');
    rect(45,111,264,14,'#dc8758');
    for(let i=0;i<3;i++){
      for(let j=0;j<2;j++){
        const x=72+i*85,y=146+j*125;
        rect(x-12,y+5,64,66,shutter);rect(x,y,38,77,'#fff3ca');
        rect(x+3,y+4,32,69,'#3a3541');
        rect(x+8,y+7,9,60,'#6a8583');rect(x+19,y+6,3,68,'#f1bc86');
        rect(x-4,y+73,47,10,'#ae6944');
        for(let k=0;k<16;k++)oval(g,x-4+hash(k+8)*47,y+66+hash(k+11)*12,5,4,k%3===0?'#26633c':'#f03c6c');
      }
    }
    rect(44,238,265,8,'#ffecbd');rect(44,348,265,22,'#bb7359');
    for(const y of [146,269])rect(337,y,27,64,'#532e37');
  });
}
function banner(color,turn){
  return sprite(144,320,g=>{
    g.fillStyle='#18273d';g.fillRect(22,4,7,316);
    if(turn){
      g.fillStyle='#ffda47';g.fillRect(1,75,142,134);
      polygon(g,'#152140',[[16,85],[77,85],[133,142],[77,200],[16,200],[70,142]]);
    }else{
      polygon(g,color,[[22,4],[97,17],[128,53],[97,256],[22,219]]);
      for(let i=0;i<3;i++)polygon(g,'#fff8e4',[[34,52+40*i],[72,70+40*i],[110,56+40*i],[107,78+40*i],[72,94+40*i],[34,75+40*i]]);
    }
  });
}
function flowers(){
  return sprite(256,96,g=>{
    for(let i=0;i<45;i++){
      const x=hash(i)*252,y=10+hash(i+44)*62;
      polygon(g,'#437427',[[x-9,y+7],[x+5,96],[x+12,y-5]]);
      oval(g,x,y,9,10,'#ffcf1f');oval(g,x,y,4.7,5.6,'#673626');
    }
  });
}
export function environmentArt(){
  return {
    trees:[0,1,2].map(tree),houses:[0,1,2].map(villa),flowers:flowers(),
    flags:['#ff5136','#14aa97','#148de4'].map(c=>banner(c,false)),arrow:banner('',true),
    asphalt:sprite(240,240,g=>{
      for(let i=0;i<9500;i++){
        g.fillStyle=i%3?'#1d284024':'#fdecdb38';
        g.fillRect(hash(i+223)*240,hash(i+3317)*240,1+hash(i+123)*3,.86);
      }
    })
  };
}
export function drawGate(g,a,b,sign,scale){
  const left=a[0],right=b[0],w=right-left;
  const y=a[1]-scale*6.7;
  if(w<1)return;
  g.save();g.translate(left,y);g.scale(w/720,scale/46);
  g.fillStyle='#17233d';
  for(const x of [-10,690]){
    g.fillRect(x,0,41,313);
    for(let i=1;i<5;i++){
      g.fillStyle=i===4?'#ffcd36':'#ff5335';
      polygon(g,g.fillStyle,[[x,i*50+20],[x+41,i*50+5],[x+41,i*50+30],[x,i*50+45]]);
    }
    g.fillStyle='#17233d';
  }
  g.fillRect(-21,-18,763,102);g.fillStyle='#ffdd38';g.fillRect(-21,78,763,6);
  g.fillStyle='#fff9e8';
  for(const start of [-12,587])for(let i=0;i<7;i++)for(let j=0;j<4;j++)if((i+j)%2===0)g.fillRect(start+i*21,-12+j*21,21,21);
  g.textAlign='center';g.textBaseline='middle';g.font='72px Grid, sans-serif';g.fillText(sign,360,29,387);
  g.restore();
}
export function drawToken(g,x,y,scale,clock){
  const h=scale*.6;
  g.save();g.translate(x,y-scale*(1.16+.1*Math.sin(clock*6)));
  const halo=g.createRadialGradient(0,0,h*.36,0,0,h*2.35);
  halo.addColorStop(0,'#ffe136aa');halo.addColorStop(1,'#ffee2900');
  oval(g,0,0,h*2.35,h*2.35,halo);
  g.scale(.36+Math.abs(Math.cos(clock*3))*.64,1);
  const pts=Array.from({length:10},(_,i)=>{
    const a=i*Math.PI/5,r=i%2?h*.56:h;
    return [Math.sin(a)*r,-Math.cos(a)*r];
  });
  polygon(g,'#d46403',pts.map(([x,y])=>[x,y+h*.19]));
  polygon(g,gradient(g,0,-h,0,h,'#fffecc','#ffe52d','#ff9e14'),pts);
  g.lineWidth=h*.064;g.strokeStyle='#fff8a0';g.stroke();
  g.restore();
}
