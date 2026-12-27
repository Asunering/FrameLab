import {readModel} from './unpack.js';
// Decode the chunked, 256-point PLY files referenced by the 4DV public viewer.
// Fields are min/max chunk bounds, then six packed uint32 values per vertex.
function decode(buf,scale){
  const header=new TextDecoder().decode(new Uint8Array(buf,0,Math.min(2048,buf.byteLength))).split('end_header\n')[0];
  const chunks=Number(header.match(/element chunk (\d+)/)?.[1]);
  const n=Number(header.match(/element vertex (\d+)/)?.[1]);
  const offset=header.length+11;
  if(!header.startsWith('ply\nformat binary_little_endian')||!header.includes('packed_time')||
     Math.ceil(n/256)!==chunks||offset+112*chunks+24*n!==buf.byteLength)throw Error('压缩 PLY 格式或长度异常');
  // Header lengths are not necessarily multiples of four.
  const data=buf.slice(offset), bounds=new Float32Array(data,0,chunks*28);
  const raw=new Uint32Array(data,chunks*112);
  const out=new Float32Array(n*19),bytes=new Uint8ClampedArray(out.buffer);
  const q=new Float64Array(4);
  let k=0;
  const lerp=(j,x,gap=3)=>bounds[k+j]+x*(bounds[k+j+gap]-bounds[k+j]);
  function unpack(v,j,index){
    out[index]=lerp(j,(v>>>21)/2047)*scale;
    out[index+1]=lerp(j+1,((v>>>11)&1023)/1023)*scale;
    out[index+2]=lerp(j+2,(v&2047)/2047)*scale;
  }
  for(let i=0;i<n;i++){
    k=(i>>>8)*28;
    const j=i*19,r=i*6,rot=raw[r+1],s=raw[r+2],rgba=raw[r+3],t=raw[r+5];
    unpack(raw[r],0,j);
    out[j+3]=(rgba&255)/255;
    const largest=rot>>>30;
    let sum=0,shift=20;
    for(let d=0;d<4;d++){
      if(d===largest)continue;
      const f=(((rot>>>shift)&1023)/1023-.5)*Math.SQRT2;
      q[d]=f;sum+=f*f;shift-=10;
    }
    q[largest]=Math.sqrt(Math.max(0,1-sum));
    const w=q[0],x=q[1],y=q[2],z=q[3];
    const a=1-2*(y*y+z*z),b=2*(x*y-w*z),c=2*(x*z+w*y);
    const d=2*(x*y+w*z),e=1-2*(x*x+z*z),f=2*(y*z-w*x);
    const g=2*(x*z-w*y),h=2*(y*z+w*x),l=1-2*(x*x+y*y);
    const vx=Math.exp(2*lerp(6,(s>>>21)/2047))*scale*scale;
    const vy=Math.exp(2*lerp(7,((s>>>11)&1023)/1023))*scale*scale;
    const vz=Math.exp(2*lerp(8,(s&2047)/2047))*scale*scale;
    out[j+4]=vx*a*a+vy*b*b+vz*c*c;
    out[j+5]=vx*a*d+vy*b*e+vz*c*f;
    out[j+6]=vx*a*g+vy*b*h+vz*c*l;
    out[j+7]=vx*d*d+vy*e*e+vz*f*f;
    out[j+8]=vx*d*g+vy*e*h+vz*f*l;
    out[j+9]=vx*g*g+vy*h*h+vz*l*l;
    out[j+10]=lerp(26,((t>>>11)&1023)/1023,1);
    out[j+11]=Math.exp(-lerp(24,(t>>>21)/2047,1));
    unpack(raw[r+4],18,j+12);
    const u=j*4+60;
    bytes[u]=200*lerp(12,(rgba>>>24)/255);
    bytes[u+1]=200*lerp(13,((rgba>>>16)&255)/255);
    bytes[u+2]=200*lerp(14,((rgba>>>8)&255)/255);
    bytes[u+3]=63;
    for(let ch=u+4;ch<u+16;ch+=4){
      bytes[ch]=bytes[ch+1]=bytes[ch+2]=128;bytes[ch+3]=63;
    }
  }
  return out.buffer;
}
self.onmessage=async ({data:{url,scale}})=>{
  try{
    const res=await fetch(url);
    if(!res.ok)throw Error('场景分段读取失败');
    const data=decode(await readModel(res, progress=>self.postMessage({progress})),scale);
    self.postMessage({data},[data]);
  }catch(e){self.postMessage({error:e.message})}
};
