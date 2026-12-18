// Trusted friend rooms use the original D1 endpoints and server clock.
// Keep outstanding requests bound to their own room, including during replay.
export class FriendRace{
  constructor(onChange){
    this.onChange=onChange;
    this.offset=0;
    this.other=null;
    this.closed=false;
    this.busy=false;
  }
  async request(path,body){
    const t=Date.now(),ctrl=new AbortController();
    const timeout=setTimeout(()=>ctrl.abort(),7000);
    try{
      const response=await fetch('/api/rooms'+path,{
        method:body?'POST':'GET',
        headers:{'Content-Type':'application/json',...(this.token?{Authorization:'Bearer '+this.token}:{})},
        body:body?JSON.stringify(body):undefined,signal:ctrl.signal
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||'Race unavailable. Please try again.');
      if(result.now)this.offset=result.now-(t+Date.now())*.5;
      return result;
    }finally{clearTimeout(timeout);}
  }
  async enter(settings,code){
    const {stage,weather,difficulty,car}=settings;
    const res=code?await this.request('/'+code+'/join',{car}):
      await this.request('',{settings:{stage,weather,difficulty},car});
    this.slot=code?2:1;
    this.settings=res.settings;this.code=res.code;this.token=res.token;
    if(this.closed){this.leave();return;}
    this.timer=setInterval(()=>this.poll(),350);
    await this.poll();
  }
  async launch(){
    const res=await this.request('/'+this.code+'/start',{});
    if(this.closed)return;
    this.start=res.start;
    this.onChange(this);
  }
  async poll(){
    if(this.busy||this.closed)return;
    this.busy=true;
    try{
      const data=this.snapshot;
      const res=await this.request('/'+this.code+(data?'/state':''),data);
      if(this.closed)return;
      this.offline=false;
      this.start=res.start||this.start;
      this.other=res.players.find(p=>p.slot!==this.slot);
      this.mine=res.players.find(p=>p.slot===this.slot);
      this.received=performance.now();
      if(res.status==='closed'){
        this.closed=true;clearInterval(this.timer);
      }else if(this.other?.finished&&this.mine?.finished)clearInterval(this.timer);
    }catch{
      this.offline=true;
    }finally{
      this.busy=false;
    }
    if(!this.leaving)this.onChange(this);
  }
  share(s){
    this.snapshot={distance:s.distance,x:s.x,speed:s.speed,finished:!!s.finished};
    if(s.finished)this.poll();
  }
  remote(distanceCap){
    if(!this.other||this.closed)return [];
    const other=this.other;
    const age=clampAge((performance.now()-this.received)*.001);
    const distance=Math.min(distanceCap,other.distance+other.speed*age);
    return [{...other,distance,online:true}];
  }
  leave(){
    clearInterval(this.timer);
    this.closed=true;this.leaving=true;
    if(this.token)this.request('/'+this.code+'/leave',{}).catch(()=>{});
  }
}
function clampAge(t){return Math.max(0,Math.min(.4,t));}
