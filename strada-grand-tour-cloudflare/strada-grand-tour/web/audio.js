// Procedural motor, tyre noise, countdown and item chimes. No network audio.
export class Sound {
  constructor(){this.enabled=false;}
  toggle(){
    if(!this.ctx){
      const Engine=window.AudioContext||window.webkitAudioContext;
      if(!Engine)return false;
      const ctx=this.ctx=new Engine();
      this.motor=ctx.createGain();this.motor.gain.value=0;
      const filter=ctx.createBiquadFilter();filter.frequency.value=425;
      filter.connect(this.motor);this.motor.connect(ctx.destination);
      this.parts=[1,1.506,2.01].map((multiple,i)=>{
        const osc=ctx.createOscillator();
        osc.type=i===0?'sawtooth':'triangle';osc.connect(filter);osc.start();
        return {osc,multiple};
      });
      const buf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
      const data=buf.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const noise=ctx.createBufferSource();noise.buffer=buf;noise.loop=true;
      this.wind=ctx.createGain();this.wind.gain.value=0;
      const band=ctx.createBiquadFilter();band.type='bandpass';band.frequency.value=1080;
      noise.connect(band);band.connect(this.wind);this.wind.connect(ctx.destination);
      this.tire=ctx.createGain();this.tire.gain.value=0;
      this.tireBand=ctx.createBiquadFilter();this.tireBand.type='bandpass';
      this.tireBand.frequency.value=1660;this.tireBand.Q.value=5.1;
      noise.connect(this.tireBand);this.tireBand.connect(this.tire);this.tire.connect(ctx.destination);
      noise.start();
    }
    this.enabled=!this.enabled;
    if(this.enabled){this.ctx.resume().catch(()=>{});this.chime(660);}
    else this.stop();
    return this.enabled;
  }
  chime(hz,duration=.16,delay=0){
    if(!this.enabled)return;
    const ctx=this.ctx,start=ctx.currentTime+delay;
    const source=ctx.createOscillator(),gain=ctx.createGain();
    source.type='sine';source.frequency.value=hz;
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(.12,start+.014);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(gain);gain.connect(ctx.destination);
    source.start(start);source.stop(start+duration);
  }
  finish(){
    this.stop();
    [523,659,784,1047].forEach((hz,i)=>this.chime(hz,.45,i*.115));
  }
  drive(s){
    if(!this.enabled)return;
    const t=this.ctx.currentTime,v=s.speed/6800;
    const rpm=41+v*64+v*38%10+(s.boosting?36:0);
    this.parts.forEach(({osc,multiple})=>osc.frequency.setTargetAtTime(rpm*multiple,t,.052));
    this.motor.gain.setTargetAtTime(.022+v*.025,t,.07);
    this.wind.gain.setTargetAtTime((s.drifting?.115:0)+(s.boosting?.089:0)+v*.017,t,.05);
    const squeal=s.speed>0&&!s.air&&Number.isFinite(s.tireSqueal)?Math.max(0,Math.min(1,s.tireSqueal)):0;
    this.tireBand.frequency.setTargetAtTime(1310+560*v+330*squeal,t,.06);
    this.tire.gain.setTargetAtTime(squeal*.045,t,squeal>.01?.035:.055);
  }
  stop(){
    if(!this.ctx)return;
    for(const node of [this.motor,this.wind,this.tire])node.gain.setTargetAtTime(0,this.ctx.currentTime,.04);
  }
}
