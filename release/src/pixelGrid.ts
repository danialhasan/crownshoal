// Crownshoal tokens occupy 46 × 48 map units. At 2× zoom each sample is
// one crisp screen pixel. Rasterize faces before scaling so turning a piece
// never blurs its outline. Model space is local to the token.
export type Point = [number,number,number]
export type XY = [number,number]
export type Color = number
export const width = 92, height = 96
export const ink=0x091d34, navy=0x172e45, trim=0x3d586c, white=0xfff8db,
  amber=0xffb32f, light=0xe6f4eb, aqua=0x68e3f1, blue=0x1777a1, glass=0x0e466b
export const paint=(hex:string)=>parseInt(hex.slice(1,7),16)
function channel(n:number) { return n<0?0:n>255?255:Math.round(n) }
export function mix(a:Color,b:Color,t:number):Color {
  const s=1-t
  return channel((a>>>16)*s+(b>>>16)*t)*65536+
    channel(((a>>8)&255)*s+((b>>8)&255)*t)*256+channel((a&255)*s+(b&255)*t)
}
export const fade = (c:Color,amount:number) => amount<0?mix(c,ink,-amount):mix(c,light,amount)
export function rim(x:number,y:number,l:number,w:number,notch:number):XY[] {
  const a=x-l*.5,b=x+l*.5,c=y-w*.5,d=y+w*.5,n=Math.min(notch,w*.49,l*.49)
  return n<=0 ? [[a,c],[b,c],[b,d],[a,d]] : [[a+n,c],[b-n,c],[b,c+n],[b,d-n],[b-n,d],[a+n,d],[a,d-n],[a,c+n]]
}
export function disc(x:number,y:number,rx:number,ry:number,n=16):XY[] {
  return Array.from({length:n},(_,i)=>[x+rx*Math.cos(i*2*Math.PI/n),y+ry*Math.sin(i*2*Math.PI/n)] as XY)
}
export function level(points:XY[],z:number):Point[]{return points.map(([x,y])=>[x,y,z])}

export class Grid {
  private readonly rgb:Int32Array
  private readonly z:Float32Array
  private readonly span:number
  private cos=1
  private sin=0
  constructor(angle:number, private pitch:number, private center:number, sidePadding=0) {
    this.span=width+sidePadding*2
    this.rgb=new Int32Array(this.span*height).fill(-1)
    this.z=new Float32Array(this.span*height).fill(-1e4)
    this.turn(angle)
  }
  turn(angle:number){this.cos=Math.cos(angle);this.sin=Math.sin(angle)}
  point([x,y,z]:Point):Point {
    const v=x*this.sin+y*this.cos
    return [this.span/2+2*(x*this.cos-y*this.sin),64+2*(this.center+v*this.pitch-z),v+this.pitch*z]
  }
  private face(a:Point,b:Point,c:Point,rgb:Color) {
    const [x0,y0,z0]=a, dx=b[0]-x0,dy=b[1]-y0,ex=c[0]-x0,ey=c[1]-y0
    const d=dx*ey-dy*ex
    if(Math.abs(d)<.005)return
    const width=this.span
    const xa=Math.max(0,Math.floor(Math.min(x0,b[0],c[0]))),xb=Math.min(width-1,Math.ceil(Math.max(x0,b[0],c[0])))
    const ya=Math.max(0,Math.floor(Math.min(y0,b[1],c[1]))),yb=Math.min(height-1,Math.ceil(Math.max(y0,b[1],c[1])))
    for(let y=ya;y<=yb;y++)for(let x=xa;x<=xb;x++){
      const X=x+.5-x0,Y=y+.5-y0
      const u=(X*ey-Y*ex)/d,v=(dx*Y-dy*X)/d
      if(u<-.0001||v<-.0001||u+v>1.0001)continue
      const i=y*width+x,depth=z0+u*(b[2]-z0)+v*(c[2]-z0)
      if(depth>=this.z[i]-.0004){this.z[i]=depth;this.rgb[i]=rgb}
    }
  }
  fill(points:Point[],color:Color){
    const vs=points.map(p=>this.point(p))
    for(let j=2;j<vs.length;j++)this.face(vs[0],vs[j-1],vs[j],color)
  }
  line(a:Point,b:Point,c:Color,d=1,offset=.08) {
    const width=this.span
    const [x,y,z]=this.point(a), [u,v,w]=this.point(b)
    const n=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v)))||1
    for(let i=0;i<=n;i++){
      const t=i/n, px=Math.round(x+(u-x)*t-d/2),py=Math.round(y+(v-y)*t-d/2),depth=z+(w-z)*t+offset
      for(let j=py;j<py+d;j++)for(let k=px;k<px+d;k++){
        const at=j*width+k
        if(k>=0&&k<width&&j>=0&&j<height&&depth>=this.z[at]){this.z[at]=depth;this.rgb[at]=c}
      }
    }
  }
  top(points:XY[],z:number,c:Color){this.fill(level(points,z),c)}
  // A hand-cut polygon with lit edge bands. Input footprints wind clockwise on screen.
  block(shape:XY[],z:number,h:number,c:Color,top=c,upper=shape){
    for(let i=0;i<shape.length;i++){
      const j=(i+1)%shape.length,a=shape[i],b=shape[j]
      const dx=b[0]-a[0],dy=b[1]-a[1]
      const exposure=(dx*this.sin+dy*this.cos)/(Math.hypot(dx,dy)||1)
      const shade=fade(c,-.26-.28*exposure)
      this.fill([[...a,z],[...b,z],[...upper[j],z+h],[...upper[i],z+h]],shade)
    }
    this.top(upper,z+h,top)
  }
  box(x:number,y:number,z:number,l:number,w:number,h:number,c:Color,n=0,top=c) {
    this.block(rim(x,y,l,w,n),z,h,c,top)
  }
  drum(x:number,y:number,z:number,rx:number,ry:number,h:number,c:Color,top=c) {
    this.block(disc(x,y,rx,ry),z,h,c,top)
  }
  // Elliptical cross sections of a nacelle, airframe or canopy.
  pod(sections:[number,number,number,number][],y:number,c:Color) {
    const n=10
    const rows=sections.map(([x,z,w,h])=>Array.from({length:n},(_,i)=>{
      const a=2*Math.PI*i/n
      return [x,y+Math.cos(a)*w,z+Math.sin(a)*h] as Point
    }))
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1], b=rows[i]
      for(let j=0;j<n;j++){
        const k=(j+1)%n,theta=(j+.5)*2*Math.PI/n
        const bright=Math.sin(theta)*.44-Math.cos(theta)*this.cos*.16-.18
        this.fill([a[j],a[k],b[k],b[j]],fade(c,bright))
      }
    }
    this.fill(rows[0],navy)
    this.fill(rows[rows.length-1],ink)
  }
  canvas(shadow?:[number,number,number],wake=false){
    const canvas=document.createElement('canvas')
    const width=this.span
    canvas.width=width;canvas.height=height
    const ctx=canvas.getContext('2d')!
    const out=ctx.createImageData(width,height),data=out.data, rgb=this.rgb
    const dots=[1,-1,width,-width,width+1,width-1,1-width,-width-1,2,-2,width*2,-width*2]
    for(let i=0;i<rgb.length;i++){
      const x=i%width,y=Math.floor(i/width)
      let c=rgb[i],alpha=255
      if(c<0){
        let edge=false
        for(const off of dots)if(rgb[i+off]>=0 && Math.abs((i+off)%width-x)<=2){edge=true;break}
        if(edge)c=ink
        else if(shadow){
          const [rx,ry,cy]=shadow
          const radius=((x-width/2)/rx)**2+((y-cy)/ry)**2
          if(radius>1)continue
          if(wake){ c=radius>.77?0xb9f5f1:radius>.5?0x3bbdd6:0x15799f;alpha=radius>.77?208:190 }
          else { c=0x082340;alpha=radius<.65?105:68 }
        } else continue
      }
      data[4*i]=c>>16;data[4*i+1]=(c>>8)&255;data[4*i+2]=c&255;data[4*i+3]=alpha
    }
    ctx.putImageData(out,0,0)
    return canvas
  }
}
