// A small silhouette with an anchored cloth edge. Local units are 1/100 of its height.
export class Nomad {
  constructor(){
    this.canvas=document.createElement('canvas')
    this.canvas.width=512
    this.canvas.height=256
    this.ctx=this.canvas.getContext('2d')
    this.paths=new Map()
    this.draw(0,0)
  }
  draw(time,g){
    const c=this.ctx
    c.setTransform(2,0,0,2,392,224)
    c.clearRect(-196,-112,256,128)
    const shape=(path,color)=>{
      let form=this.paths.get(path)
      if(!form){form=new Path2D(path);this.paths.set(path,form)}
      c.fillStyle=color
      c.fill(form)
    }
    const {sin,cos}=Math
    const t=time*5.4
    const ink='#170f18',umber='#382028',light='#a44c28'
    // Two released ends of a narrow, rust-dyed head wrap.
    function wrap(len,phase,width,slant,color){
      c.beginPath()
      const curve=(j,side)=>{
        const s=j/80
        const curl=sin(9*s-t+phase)+.31*sin(17*s-t*1.43+phase)
        const x=-1-len*s*(.86+.11*g+.037*sin(t*.59+phase))
        const y=-82+s*slant+s*6*cos(t*.39)+curl*(.73+8*s)*(1+.37*g)-11*g*s
        c.lineTo(x,y+side*width*(1-.65*s+.23*cos(s*12-t)))
      }
      for(let i=0;i<=80;i++)curve(i,0)
      for(let i=80;i>=0;i--)curve(i,1)
      c.closePath()
      c.fillStyle=color
      c.fill()
    }
    wrap(124,.32,4.8,-1,'#772512')
    wrap(84,.83,3.9,6,'#501b19')
    shape('M-8 -42L3 -38L-5 -13L-6 -3L-3 -1L-3 1L-14 1L-12 -5L-13 -15Z',ink)
    shape('M0 -48L9 -48L9 -23L12 -5L18 -2L18 1L5 0L4 -4L1 -18L-4 -25Z',ink)
    const skirt=sin(t*.78)*3
    c.beginPath(); c.moveTo(1,-84);c.lineTo(-12,-78)
    c.bezierCurveTo(-20,-67,-14,-60,-26,-53+skirt)
    c.bezierCurveTo(-39,-45+skirt,-41,-32,-57-g*14,-29+skirt*2-14*g)
    c.bezierCurveTo(-40,-31+skirt-8*g,-38,-20,-19,-22+skirt)
    c.lineTo(-26,-15+skirt);c.lineTo(6,-24);c.closePath();c.fillStyle='#24131a';c.fill()
    shape('M-10 -76Q-15 -61 -22 -49L-41 -32L-27 -39L-16 -42L-32 -28L-12 -36L-3 -52L3 -81Z',umber)
    shape('M-10 -81L4 -83L12 -77L11 -66L8 -55L14 -28L8 -22L-1 -20L-6 -25L-20 -19L-16 -37L-11 -53L-15 -59L-13 -73Z',ink)
    shape('M7 -78L13 -76L16 -64L15 -55L16 -48L12 -45L9 -52L8 -61L5 -72Z',umber)
    shape('M8 -78L13 -76L16 -64L16 -57L15 -54L13 -66Z',light)
    shape('M-8 -90Q-8 -103 2 -100Q9 -100 10 -93L9 -89L11 -85L6 -79L-3 -77L-10 -82Z',ink)
    shape('M-6 -98Q4 -104 9 -96L11 -91L8 -93L5 -96L-3 -96Z','#7e351e')
    shape('M9 -87L7 -82L11 -79L0 -73L-11 -80L-9 -87L0 -83Z','#481d1a')
    shape('M-8 -84L7 -81L6 -78L-2 -76Z','#762a16')
    shape('M8 -51L11 -35L8 -21L7 -37L3 -46Z',umber)
    shape('M10 -23L12 -7L10 -6Z M10 -95L11 -88L9 -90Z','#ee9a46')
  }
}
