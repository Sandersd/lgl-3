// One low pendulum light. Neither the cloth nor its roots move with the lamp.
export class Light {
  constructor(){this.reset()}
  reset(){
    this.x=.44;this.y=.33;this.output=1;this.steady=false
    this.clock=0;this.next=15+9*Math.random()
  }
  step(dt,reduced){
    if(reduced){this.x=.44;this.y=.33;this.output=1;return}
    if(this.steady){this.output+=(1-this.output)*(1-Math.exp(-dt*9));return}
    const t=this.clock+=dt
    const arc=.405*t-.16+.27*Math.sin(.156*t)
    this.x=.49+.38*Math.sin(arc)
    this.y=.38+.112*Math.sin(.31*t+.22)-.087*Math.cos(2*arc)
    if(t>this.next+1.6)this.next=t+26+29*Math.random()
    const a=t-this.next
    const dim=(center,width)=>Math.exp(-(((a-center)/width)**2))
    this.output=1-.24*dim(.46,.165)-.078*dim(.87,.13)
  }
}
