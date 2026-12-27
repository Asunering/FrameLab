// Inverse of the portable package's lossless byte-plane filter.
export async function readModel(res,progress=()=>{}) {
  if (!res.ok) throw Error('模型文件读取失败');
  const total=Number(res.headers.get('content-length'));
  let received=0,percent=-1;
  const stream = res.body.pipeThrough(new TransformStream({transform(chunk,ctrl){
    received+=chunk.byteLength;
    if(total>0){
      const next=Math.min(100,Math.floor(received*100/total));
      if(next!==percent){percent=next;progress(next)}
    }
    ctrl.enqueue(chunk);
  }})).pipeThrough(new DecompressionStream('gzip'));
  const packed = new Uint8Array(await new Response(stream).arrayBuffer());
  const h = new DataView(packed.buffer);
  const prefix = h.getUint32(4,true), count = h.getUint32(8,true), stride = packed[12];
  const start = 13+stride;
  if (h.getUint32(0,false)!==0x464c5a31 || ![24,76].includes(stride) ||
      start+prefix+stride*count !== packed.length) throw Error('模型文件不完整');
  const result = new Uint8Array(packed.length-start);
  result.set(packed.subarray(start,start+prefix));
  let from=start+prefix;
  for(let col=0;col<stride;col++){
    let prev=0;
    const delta=packed[13+col];
    for(let i=prefix+col;i<result.length;i+=stride){
      prev=packed[from++]+prev*delta;
      result[i]=prev;
    }
  }
  return result.buffer;
}
