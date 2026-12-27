// The camera uses world Y up, right/up/forward unit vectors and metres.
const splatVS = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D points;
uniform vec3 eye, rightDir, upDir, forwardDir;
uniform vec2 resolution;
uniform float focal;
layout(location=0) in uint id;
out vec2 delta;
flat out vec4 rgba;
flat out float depth;
vec4 readPoint(int k) {
  return texelFetch(points,ivec2(k%4096,k/4096),0);
}
vec3 unpackRGB(float f){
  uint v=floatBitsToUint(f);
  return vec3(uvec3(v,v>>8,v>>16)&255u);
}
void main(){
  int k=int(id)*4;
  vec4 p=readPoint(k);
  vec3 diff=p.xyz-eye;
  float z=dot(diff,forwardDir);
  vec2 offset=vec2(dot(diff,rightDir),dot(diff,upDir))/z;
  vec2 center=offset*focal;
  gl_Position=vec4(2.,2.,2.,1.);
  if(z<.065 || any(greaterThan(abs(center),resolution*.83)))return;
  vec4 a=readPoint(k+1),b=readPoint(k+2);
  mat3 cov=mat3(a.xyz, a.y,a.w,b.x, a.z,b.xy);
  vec3 jx=(rightDir-offset.x*forwardDir)*(focal/z);
  vec3 jy=(upDir-offset.y*forwardDir)*(focal/z);
  float xx=dot(jx,cov*jx)+.3, yy=dot(jy,cov*jy)+.3,xy=dot(jx,cov*jy);
  float mid=.5*(xx+yy);
  float d=length(vec2(.5*(xx-yy),xy));
  vec2 axis=abs(xy)<.000001 ? (xx>=yy?vec2(1,0):vec2(0,1)) : normalize(vec2(xy,mid+d-xx));
  vec2 size=min(vec2(1600),sqrt(max(vec2(.15),vec2(mid+d,mid-d))));
  delta=vec2(gl_VertexID%2,gl_VertexID/2)*6.-3.;
  vec2 pos=center+mat2(axis,vec2(-axis.y,axis.x))*(delta*size);
  gl_Position=vec4(2.*pos/resolution,0,1);
  vec4 sh=readPoint(k+3);
  vec3 dir=normalize(diff);
  vec3 first=(unpackRGB(sh.x)-128.)*(-dir.y)+(unpackRGB(sh.y)-128.)*dir.z-(unpackRGB(sh.z)-128.)*dir.x;
  rgba=vec4(max(vec3(0.),unpackRGB(b.z)/200.+first*(.4886025/160.)),p.w);
  depth=clamp(log2(z*16.)/12.,0.,1.);
}`;
const splatFS = `#version 300 es
precision highp float;
in vec2 delta;
flat in vec4 rgba;
flat in float depth;
layout(location=0) out vec4 color;
layout(location=1) out vec4 range;
void main(){
  float power=dot(delta,delta);
  if(power>9.)discard;
  float alpha=min(.995,rgba.a*exp(-.5*power));
  if(alpha<.003)discard;
  color=vec4(rgba.rgb*alpha,alpha);
  range=vec4(vec3(depth*alpha),alpha);
}`;
const fullscreen = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const lensFS = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D photo,ranges;
uniform float focus,lens,aperture,ev,focal;
uniform vec2 resolution;
uniform int samples;
out vec4 outColor;
float coc(vec2 p){
  float z=exp2(texture(ranges,p).r*12.)/16.;
  return clamp((1.-focus/z)*focal*.0005*lens/(aperture*max(.05,focus-lens*.001)),-32.,32.);
}
void main(){
  vec3 rgb=texture(photo,uv).rgb;
  float r=coc(uv);
  if(abs(r)>.48){
    float total=1.;
    vec2 dir=vec2(1.,0.);
    for(int i=0;i<64;i++){
      if(i>=samples)break;
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
      vec2 at=uv+dir*sqrt((float(i)+.5)/float(samples))*abs(r)/resolution;
      float w=r<0.?1.:smoothstep(.0,.8,coc(at)/r);
      rgb+=texture(photo,at).rgb*w;
      total+=w;
    }
    rgb/=total;
  }
  if(abs(r)<1.5){
    vec2 dx=vec2(1.65,0.)/resolution;
    vec2 dy=vec2(0.,1.65)/resolution;
    vec3 avg=.25*(texture(photo,uv+dx).rgb+texture(photo,uv-dx).rgb+
                  texture(photo,uv+dy).rgb+texture(photo,uv-dy).rgb);
    rgb+=clamp(rgb-avg,vec3(-.06),vec3(.06))*.65*(1.-smoothstep(.45,1.5,abs(r)));
  }
  rgb*=exp2(ev*.5);
  rgb=max(vec3(0.),(rgb-.42)*1.09+.42);
  rgb*=1.-.28*dot(uv-.5,uv-.5);
  outColor=vec4(rgb,1.);
}`;

export function basis({yaw,pitch,roll}){
  const c=Math.cos,s=Math.sin, t=roll*Math.PI/180;
  const x=[c(yaw),0,s(yaw)],y=[-s(yaw)*s(pitch),c(pitch),c(yaw)*s(pitch)];
  return {rightDir:x.map((v,i)=>v*c(t)+y[i]*s(t)),upDir:y.map((v,i)=>v*c(t)-x[i]*s(t)),
    forwardDir:[s(yaw)*c(pitch),s(pitch),-c(yaw)*c(pitch)]};
}

export class CameraRenderer{
  constructor(canvas){
    const g=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
    if(!g)throw Error('需要 WebGL 2，请在浏览器设置中开启图形加速后重试。');
    const link=(vs,fs)=>{
      const p=g.createProgram();
      for(const [type,src] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){
        const shader=g.createShader(type);
        g.shaderSource(shader,src);g.compileShader(shader);
        if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));
        g.attachShader(p,shader);
      }
      g.linkProgram(p);
      if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
      const u={};
      for(let i=0;i<g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i++){
        const key=g.getActiveUniform(p,i).name;
        u[key]=g.getUniformLocation(p,key);
      }
      return {p,u};
    };
    this.draw=link(splatVS,splatFS);
    this.lens=link(fullscreen,lensFS);
    this.fbo=g.createFramebuffer();
    this.order=g.createBuffer();
    this.vao=g.createVertexArray();
    g.bindVertexArray(this.vao);
    g.bindBuffer(g.ARRAY_BUFFER,this.order);
    g.enableVertexAttribArray(0);
    g.vertexAttribIPointer(0,1,g.UNSIGNED_INT,0,0);
    g.vertexAttribDivisor(0,1);
    g.bindVertexArray(null);
    for(const k of ['points','colors','depth']){
      this[k]=g.createTexture();
      g.bindTexture(g.TEXTURE_2D,this[k]);
      for(const opt of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,opt,k==='points'?g.NEAREST:g.LINEAR);
      for(const opt of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,opt,g.CLAMP_TO_EDGE);
    }
    this.hdr=!!g.getExtension('EXT_color_buffer_float');
    this.counts=new Uint32Array(65536);
  }
  load(buffer,cat){
    if(!buffer.byteLength||buffer.byteLength%76)throw Error('场景文件不完整');
    this.src=new Float32Array(buffer);
    const n=this.src.length/19;
    this.data=new Float32Array(Math.ceil(n/1024)*1024*16);
    this.ids=new Uint32Array(n);
    this.bins=new Uint16Array(n);
    this.cat=cat;
    this.time=null;
  }
  freeze(t){
    const src=this.src,out=this.data,g=this.gl;
    let j=0;
    // Temporal Gaussian window and linear velocity in the original capture space.
    for(let i=0;i<src.length;i+=19){
      const dt=t-src[i+10],q=dt*src[i+11];
      if(Math.abs(q)>3.3)continue;
      const alpha=src[i+3]*Math.exp(-.5*q*q);
      if(alpha<.005)continue;
      out[j++]=src[i]+dt*src[i+12];
      out[j++]=src[i+1]+dt*src[i+13];
      out[j++]=src[i+2]+dt*src[i+14];
      out[j++]=alpha;
      for(let k=4;k<10;k++)out[j++]=src[i+k];
      out[j++]=src[i+15];
      j++;
      out[j++]=src[i+16];
      out[j++]=src[i+17];
      out[j++]=src[i+18];
      j++;
    }
    this.n=j/16;
    const h=Math.ceil(this.n/1024);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D,this.points);
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA32F,4096,h,0,g.RGBA,g.FLOAT,out.subarray(0,h*16384));
    this.time=t;
    this.direction=null;
  }
  sort(v){
    const {gl:g,data:a,n,bins,counts,ids}=this;
    const [x,y,z]=v;
    let min=Infinity,max=-Infinity;
    for(let i=0;i<n*16;i+=16){
      let d=a[i]*x+a[i+1]*y+a[i+2]*z;
      a[i+11]=d;
      min=Math.min(min,d);max=Math.max(max,d);
    }
    const scale=65535/(max-min||1);
    counts.fill(0);
    for(let i=0;i<n;i++)counts[bins[i]=Math.floor((a[i*16+11]-min)*scale)]++;
    for(let i=65535,j=0;i>=0;i--){let c=counts[i];counts[i]=j;j+=c}
    for(let i=0;i<n;i++)ids[counts[bins[i]]++]=i;
    g.bindBuffer(g.ARRAY_BUFFER,this.order);
    g.bufferData(g.ARRAY_BUFFER,ids.subarray(0,n),g.DYNAMIC_DRAW);
    this.direction=v;
  }
  resize(w,h){
    const g=this.gl;
    g.canvas.width=w;g.canvas.height=h;
    g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
    [this.colors,this.depth].forEach((tex,i)=>{
      g.bindTexture(g.TEXTURE_2D,tex);
      g.texImage2D(g.TEXTURE_2D,0,this.hdr?g.RGBA16F:g.RGBA8,w,h,0,g.RGBA,this.hdr?g.HALF_FLOAT:g.UNSIGNED_BYTE,null);
      g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0+i,g.TEXTURE_2D,tex,0);
    });
    g.drawBuffers([g.COLOR_ATTACHMENT0,g.COLOR_ATTACHMENT1]);
    if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('显卡无法分配取景缓冲区');
    this.w=w;this.h=h;
  }
  render(cam,w,h,quality=24){
    const g=this.gl,b=basis(cam);
    if(this.time!==cam.time)this.freeze(cam.time);
    if(!this.direction||this.direction.some((x,i)=>x!==b.forwardDir[i]))this.sort(b.forwardDir);
    if(w!==this.w||h!==this.h)this.resize(w,h);
    const focal=cam.mm*Math.max(w,h)/36;
    g.viewport(0,0,w,h);
    g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
    g.clearBufferfv(g.COLOR,0,this.sky??(this.cat?[.108,.083,.07,1]:[.195,.20,.22,1]));
    g.clearBufferfv(g.COLOR,1,[.85,.85,.85,1]);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
    let {p,u}=this.draw;
    g.useProgram(p);
    g.bindVertexArray(this.vao);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D,this.points);
    g.uniform3fv(u.eye,[cam.x,cam.y,cam.z]);
    for(const k in b)g.uniform3fv(u[k],b[k]);
    g.uniform2f(u.resolution,w,h);
    g.uniform1f(u.focal,focal);
    g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,this.n);
    g.bindVertexArray(null);
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    g.disable(g.BLEND);
    ({p,u}=this.lens);
    g.useProgram(p);
    g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,this.colors);
    g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,this.depth);
    g.uniform1i(u.photo,0);g.uniform1i(u.ranges,1);
    g.uniform2f(u.resolution,w,h);
    g.uniform1f(u.focal,focal);g.uniform1f(u.focus,cam.focus);
    g.uniform1f(u.aperture,cam.f);g.uniform1f(u.lens,cam.mm);g.uniform1f(u.ev,cam.ev);
    g.uniform1i(u.samples,quality);
    g.drawArrays(g.TRIANGLES,0,3);
  }
  pick(x,y){
    const g=this.gl;
    const arr=this.hdr?new Float32Array(100):new Uint8Array(100);
    g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
    g.readBuffer(g.COLOR_ATTACHMENT1);
    g.readPixels(Math.min(this.w-5,Math.max(0,Math.floor(x*this.w)-2)),Math.min(this.h-5,Math.max(0,Math.floor((1-y)*this.h)-2)),5,5,g.RGBA,this.hdr?g.FLOAT:g.UNSIGNED_BYTE,arr);
    g.bindFramebuffer(g.FRAMEBUFFER,null);
    const d=arr.filter((_,i)=>i%4===0).sort()[12]/(this.hdr?1:255);
    return Math.pow(2,12*d)/16;
  }
}



