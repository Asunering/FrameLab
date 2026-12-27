function location(name,end,parts,eye,target,mm,time,extras={}){
  const [x,y,z]=eye;
  const [dx,dy,dz]=target.map((n,i)=>n-eye[i]);
  const start={x,y,z,mm,time,focus:Math.hypot(dx,dy,dz),yaw:Math.atan2(dx,-dz),pitch:Math.atan2(dy,Math.hypot(dx,dz)),f:4,ev:0,roll:0};
  return {name,end,parts,start,poses:[1.6,1,.35],...extras};
}
export const locations={
  wedding:location('花艺婚礼',8,2,[-1,1.5,6],[0,1,0],45,2.5),
  tim_talking:location('窗边访谈',45.7,10,[.96,1.08,4.28],[.45,.86,.99],50,1.5),
  dance:location('舞蹈排练',50,10,[0,1.5,6],[0,1,0],42,2.5),
  fashion:location('时装秀',10,2,[-.24,1.84,5.06],[0,1.03,0],42,3),
  corgi:location('柯基日常',8,2,[0,1.2,5],[0,.8,0],50,2,{poses:[1.6,.8,.25]}),
  new_jazz:location('爵士现场',30,6,[3,2,8],[.4,1.5,0],35,2.3),
  rocket:location('火箭发射',34,7,[0,40,240],[0,40,0],48,21,{scale:1,speed:25,sky:[.3,.52,.73,1]}),
  dtwd:location('石窟舞者',5,1,[-.16,1.12,4.52],[.45,1.15,.99],46,2.3,{scale:1.4}),
  no10:location('云冈 · 第十窟',10,1,[.4,1.56,-1.2],[.01,5.8,2.8],16,2),
  no13:location('云冈 · 第十三窟',10,1,[.4,1.46,.1],[.08,6.7,-2.97],16,2)
};
export const segment=(spec,t)=>Math.min(Math.floor(t/5),(spec.parts||1)-1);
export function fetchSegment(key,spec,index,progress){
  const worker=new Worker('./ply-worker.js',{type:'module'});
  const result=new Promise((resolve,reject)=>{
    worker.onmessage=({data})=>data.progress!=null?progress(data.progress):data.error?reject(Error(data.error)):resolve(data.data);
    worker.onerror=e=>reject(Error(e.message||'无法读取高斯分段'));
    worker.postMessage({url:'scenes/4dv/'+key+'/'+index+'.ply.flz',scale:spec.scale||1});
  });
  return {result,worker};
}

