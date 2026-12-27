import {CameraRenderer,basis} from './renderer.js';
import {readModel} from './unpack.js';
import {icon,initIcons} from './icons.js';
import {Gallery} from './gallery.js';
import {locations,segment,fetchSegment} from './locations.js';
const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const scenes={
  action:{name:'武馆对决',end:4,poses:[1.6,1,.35],start:{x:-1.67,y:1,z:-4.28,yaw:2.88,pitch:.03,time:1.405,mm:35,focus:4.5,f:2.8,ev:0,roll:0}},
  ...locations,
  cat:{name:'橘猫回眸',end:5,poses:[.65,.41,.16],start:{x:.51,y:.41,z:1.11,yaw:-.16,pitch:-.08,time:4.6,mm:46,focus:1.38,f:4,ev:1/3,roll:0}}
};
const ratios=['3:2','4:3','16:9','1:1','2:3'],stops=[1.2,1.4,1.8,2,2.8,3.5,4,5.6,6.3,8,11,16,22];
const cam={...scenes.action.start};
let scene='action',ratio='3:2',grid=1,auto=true,ready=false,playing=false,dirty=true,renderer,af={x:.5,y:.5};
let timer,loadId=0,zoom=false,drag=null,shooting=false,last=0,fast=false;
const held=new Set();
let currentPart=0,job=null,pending;
initIcons();

function notify(msg){
  $('toast').textContent=msg;$('toast').hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2100);
}
function setButtons(id,items,fn){
  const node=$(id);
  items.forEach((label,i)=>{
    const b=document.createElement('button');
    b.innerHTML=label;
    b.onclick=()=>{fn(i);b.blur();update()};
    node.append(b);
  });
}
function selected(id,index){
  [...$(id).children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
}
function slider(id,val,text){
  const el=$(id);
  el.value=val;
  el.style.setProperty('--progress',(el.value-el.min)/(el.max-el.min)*100+'%');
  if(text)$(id+'Val').textContent=text;
}
function signed(v,precision=1){
  return (v>0?'+':'')+v.toFixed(precision);
}
function focusMark(){
  $('af').hidden=!auto;
  $('af').style.left=af.x*100+'%';$('af').style.top=af.y*100+'%';
}
function center(){af={x:.5,y:.5};focusMark()}
function updateTime(){
  slider('time',cam.time);
  $('clock').innerHTML='<b>'+cam.time.toFixed(2)+'</b> / '+scenes[scene].end.toFixed(2)+' s';
}
function update(){
  const ds=cam.focus.toFixed(2)+' m';
  slider('mm',cam.mm,cam.mm+' mm');
  slider('f',stops.indexOf(cam.f),'f/'+cam.f.toFixed(1));
  slider('ev',Math.round(cam.ev*3),signed(cam.ev)+' EV');
  slider('roll',cam.roll,signed(cam.roll,0)+'°');
  slider('focus',1000*Math.log(cam.focus/.2)/Math.log(scene==='rocket'?2000:400),ds);
  selected('primes',primes.indexOf(cam.mm));
  selected('poses',scenes[scene].poses.findIndex(h=>Math.abs(cam.y-h)<.005));
  selected('ratios',ratios.indexOf(ratio));selected('grids',grid);
  selected('focusModes',auto?0:1);
  $('mode').textContent=auto?'AF-S':'MF';$('manual').hidden=auto;
  $('info').textContent=cam.mm+'mm   F'+cam.f.toFixed(1)+'   '+signed(cam.ev)+' EV';
  $('alt').textContent=cam.y.toFixed(2)+' m';$('dist').textContent=ds;
  $('ratioDisplay').textContent=ratio;
  focusMark();updateTime();dirty=true;
}
function size(){
  const [a,b]=ratio.split(':').map(Number);
  document.documentElement.style.setProperty('--ratio',a/b);
  const mat=$('mat'),unit=Math.min(mat.clientWidth/a,mat.clientHeight/b);
  $('frame').style.width=unit*a+'px';$('frame').style.height=unit*b+'px';dirty=true;
}
function guides(){
  const t=grid===3?38.196:100/3;
  $('lines').firstElementChild.setAttribute('d',['','M'+t+' 0v100 M'+(100-t)+' 0v100 M0 '+t+'h100 M0 '+(100-t)+'h100','M0 0L100 100M0 100L100 0'][grid===3?1:grid]);
}
function setHeight(y){
  const delta=cam.y-y;
  cam.pitch=Math.atan(Math.tan(cam.pitch)+delta/Math.max(.28,Math.min(cam.focus,scenes[scene].start.focus*1.1)));
  cam.y=y;center();dirty=true;
}
const primes=[24,35,50,85,135];
setButtons('primes',primes,i=>{cam.mm=primes[i];center()});
setButtons('poses',['站立','半蹲','低机位'].map((s,i)=>icon(['stand','crouch','low'][i])+s),i=>setHeight(scenes[scene].poses[i]));
setButtons('ratios',ratios,i=>{ratio=ratios[i];size();center()});
setButtons('grids',['关闭','三分线','对角线','黄金分割'].map((s,i)=>icon(['off','thirds','diag','golden'][i])+s),i=>{grid=i;guides()});
setButtons('focusModes',['AF-S','MF'],i=>{auto=i===0;if(auto)center()});
$('focusModes').children[0].title='单次自动对焦，点击取景画面选择焦点';
$('focusModes').children[1].title='手动对焦，调节对焦距离';
for(const id of ['mm','f','ev','roll','focus','time']){
  $(id).oninput=e=>{
    const v=Number(e.target.value);
    if(id==='time')play(false);
    if(['roll','mm'].includes(id))center();
    cam[id]=id==='ev'?v/3:id==='f'?stops[v]:id==='focus' ? .2*(scene==='rocket'?2000:400)**(v/1000):v;
    update();
  };
  $(id).ondblclick=()=>{cam[id]=scenes[scene].start[id];update()};
}
function play(on){
  playing=ready&&on;
  if(playing&&cam.time>=scenes[scene].end)cam.time=0;
  $('play').innerHTML=icon(playing?'pause':'play');
  $('play').title=playing?'暂停动作':'播放动作';
  $('play').setAttribute('aria-label',$('play').title);
  dirty=true;
}
$('play').onclick=()=>play(!playing);
$('reset').onclick=()=>{
  for(const k of ['x','y','z','yaw','pitch','roll','focus'])cam[k]=scenes[scene].start[k];
  center();update();notify('已重置机位');
};
$('defaults').onclick=()=>{
  for(const k of ['mm','f','ev','focus'])cam[k]=scenes[scene].start[k];
  auto=true;center();update();notify('已重置相机参数');
};
function menu(on){
  $('choices').hidden=!on;$('scene').setAttribute('aria-expanded',on);
}
$('scene').onclick=()=>menu($('choices').hidden);
document.addEventListener('pointerdown',e=>{if(!$('picker').contains(e.target))menu(false)});
setButtons('choices',Object.entries(scenes).map(([k,s])=>'<img alt="" src="scenes/'+k+'.jpg"><span>'+s.name+'<small>'+s.end+' s</small></span>'),i=>{
  menu(false);const key=Object.keys(scenes)[i];if(key!==scene||!ready)loadScene(key);
});
async function loadScene(key,shot,seeking=false){
  if(!seeking)play(false);
  held.clear();drag=null;
  const id=++loadId;
  job?.worker.terminate();job=null;
  pending?.abort();pending=new AbortController();
  const spec=scenes[key],index=segment(spec,shot?.cam.time??spec.start.time);
  try{
    if(!ready||scene!==key||index!==currentPart){
      ready=false;$('shoot').disabled=true;$('loading').hidden=false;
      $('loading').querySelector('span').textContent='载入'+spec.name+(spec.parts>1?' · '+(index+1)+' / '+spec.parts:'')+'…';
      const label=$('loading').querySelector('span'),description=label.textContent.replace(/…$/,'');
      const progress=n=>{
        if(id===loadId)label.textContent=n===100?'正在准备取景器…':description+' · '+n+'%';
      };
      let buf;
      if(spec.parts){
        job=fetchSegment(key,spec,index,progress);
        buf=await job.result;if(id!==loadId)return;
        job.worker.terminate();job=null;
      }else{
        const res=await fetch('scenes/'+key+'.gs4.flz',{signal:pending.signal});
        if(!res.ok)throw Error('未能读取场景文件');
        buf=await readModel(res,progress);
      }
      if(id!==loadId)return;
      renderer.load(buf,key==='cat');
      renderer.sky=spec.sky??(spec.parts?[.02,.02,.02,1]:null);
      currentPart=index;
    }
    scene=key;
    $('sceneName').textContent=spec.name;
    selected('choices',Object.keys(scenes).indexOf(key));
    $('time').max=spec.end;
    Object.assign(cam,shot?.cam??spec.start);
    if(shot){ratio=shot.ratio;grid=shot.grid}
    auto=shot?.auto??true;
    af=shot?.af??{x:.5,y:.5};
    size();guides();update();
    ready=true;
    if(segment(spec,cam.time)!==currentPart){seekPart();return}
    paint();
    $('loading').hidden=true;$('shoot').disabled=false;
  }catch(e){if(id===loadId)fail(e)}
}
function seekPart(){
  loadScene(scene,{cam,grid,auto,af,ratio},true);
}
function fail(e){
  ready=false;
  $('loading').hidden=false;$('loading').querySelector('span').textContent=e.message+'。请检查网络与浏览器图形加速设置，刷新重试。';
  $('shoot').disabled=true;console.error(e);
}
function paint(capture=false){
  const [a,b]=ratio.split(':').map(Number);
  const moving=playing||drag?.moved||held.size;
  const long=capture?2400:Math.min(moving?1250:2048,Math.max($('frame').clientWidth,$('frame').clientHeight)*Math.max(1.35,window.devicePixelRatio));
  const n=Math.max(8,Math.round(long/Math.max(a,b)));
  renderer.render({...cam,time:cam.time-currentPart*5},n*a,n*b,capture?64:moving?12:32);
  dirty=false;
}
function tick(now){
  const dt=Math.min((now-last)/1000,.09);
  last=now;
  if(ready&&!$('modal').open){
    if(playing){
      cam.time=Math.min(scenes[scene].end,cam.time+dt*.35);
      if(cam.time>=scenes[scene].end)play(false);
      updateTime();dirty=true;
    }
    if(held.size)move(dt);
    if(segment(scenes[scene],cam.time)!==currentPart)seekPart();
    else if(dirty)try{paint()}catch(e){fail(e)}
  }
  requestAnimationFrame(tick);
}
function focusAt(x,y){
  if(segment(scenes[scene],cam.time)!==currentPart)return;
  if(!auto){notify('手动对焦中，请调节对焦距离或切换到 AF-S');return}
  if(dirty)paint();
  cam.focus=clamp(renderer.pick(x,y),.2,scene==='rocket'?400:80);
  af={x,y};update();
  $('af').animate([{color:'#63f5a3',scale:1.2},{color:'#63f5a3',scale:1},{color:'#ffc448',scale:1}],{duration:650});
}
const view=$('view');
view.oncontextmenu=e=>e.preventDefault();
view.onpointerdown=e=>{
  if(!ready||drag)return;
  e.preventDefault();view.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false,orbit:e.button===2||e.shiftKey,cam:{...cam}};
};
view.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  view.classList.add('dragging');drag.moved=true;center();
  const start=drag.cam,scale=36/cam.mm/Math.max(view.clientWidth,view.clientHeight);
  cam.yaw=start.yaw-dx*scale;cam.pitch=clamp(start.pitch+dy*scale,-1.53,1.53);
  if(drag.orbit){
    const a=basis(start).forwardDir,b=basis(cam).forwardDir;
    const d=Math.min(start.focus,scenes[scene].start.focus*1.5);
    ['x','y','z'].forEach((k,i)=>cam[k]=start[k]+d*(a[i]-b[i]));
    cam.y=clamp(cam.y,.06,scene==='rocket'?450:12);update();
  }
  dirty=true;
};
view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(e.type==='pointerup'&&!drag.moved&&!drag.orbit){
    const r=view.getBoundingClientRect();focusAt(clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1));
  }
  drag=null;view.classList.remove('dragging');dirty=true;
};
view.onwheel=e=>{
  e.preventDefault();
  cam.mm=clamp(cam.mm-Math.sign(e.deltaY)*(e.shiftKey?1:3),16,135);
  center();update();
};
function move(dt){
  const scale=(scenes[scene].speed??(scene==='cat' ? .5:1.7))*dt*(fast?2.5:1);
  const axis=(a,b)=>Number(held.has(a))-Number(held.has(b));
  let fw=axis('KeyW','KeyS'),side=axis('KeyD','KeyA');
  const speed=scale/Math.max(1,Math.hypot(fw,side)),s=Math.sin(cam.yaw),c=Math.cos(cam.yaw);
  cam.x+=(fw*s+side*c)*speed;cam.z+=(-fw*c+side*s)*speed;
  cam.y=clamp(cam.y+axis('KeyE','KeyQ')*scale*.65,.06,scene==='rocket'?450:12);
  cam.pitch=clamp(cam.pitch+axis('ArrowUp','ArrowDown')*dt*.6,-1.53,1.53);
  cam.yaw+=axis('ArrowRight','ArrowLeft')*dt*.7;
  center();$('alt').textContent=cam.y.toFixed(2)+' m';
  selected('poses',scenes[scene].poses.findIndex(h=>Math.abs(h-cam.y)<.005));dirty=true;
}
function zen(val){
  zoom=val;document.body.classList.toggle('zen',val);$('clean').innerHTML=icon(val?'minimize':'maximize');size();
}
$('clean').onclick=()=>zen(!zoom);
$('fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{zen(!zoom)}
};
document.onfullscreenchange=()=>$('fullscreen').innerHTML=icon(document.fullscreenElement?'minimize':'expand');
const movement=['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowUp','ArrowLeft','ArrowRight','ArrowDown'];
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||$('modal').open||!ready)return;
  if(e.code==='Escape'){menu(false);if(zoom)zen(false);return}
  if(e.target.tagName==='INPUT'&&e.code.startsWith('Arrow'))return;
  if(movement.includes(e.code)){e.preventDefault();held.add(e.code);return}
  if(e.code.startsWith('Shift')){fast=true;return}
  if(e.code==='Space')e.preventDefault();
  if(e.repeat)return;
  switch(e.code){
    case 'Space':shoot();break;
    case 'KeyR':$('reset').click();break;
    case 'KeyG':$('grids').children[(grid+1)%4].click();break;
    case 'KeyC':setHeight(scenes[scene].poses[cam.y>scenes[scene].poses[1]+.01?1:0]);update();break;
    case 'KeyP':play(!playing);break;
    case 'KeyH':e.preventDefault();zen(!zoom);break;
    case 'Slash':$('help').click();break;
  }
});
window.addEventListener('keyup',e=>{fast=e.shiftKey;if(held.delete(e.code))dirty=true});
window.addEventListener('blur',()=>{fast=false;held.clear();dirty=true});
document.querySelectorAll('[data-move]').forEach(btn=>{
  btn.onpointerdown=e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);held.add(btn.dataset.move)};
  btn.onlostpointercapture=()=>{held.delete(btn.dataset.move);dirty=true};
});
const gallery=new Gallery(notify,shot=>loadScene(shot.scene,shot));
async function shoot(){
  if(!ready||shooting)return;
  if(segment(scenes[scene],cam.time)!==currentPart){seekPart();return}
  shooting=true;play(false);
  const meta={scene,name:scenes[scene].name,cam:{...cam},ratio,grid,auto,af:{...af},date:Date.now()};
  try{
    paint(true);
    const data=new Promise(resolve=>view.toBlob(resolve,'image/jpeg',.96));
    $('flash').animate([{background:'#fffd'},{background:'transparent'}],{duration:240});
    dirty=true;
    const blob=await data;
    if(!blob)throw Error('照片渲染失败');
    await gallery.save({...meta,blob});
  }catch(e){notify('拍照失败，请重试');console.error(e)}
  finally{shooting=false;dirty=true}
}
$('shoot').onclick=shoot;
$('modal').addEventListener('close',()=>{held.clear();dirty=true});
new ResizeObserver(size).observe($('mat'));
window.addEventListener('resize',size);
view.addEventListener('webglcontextlost',()=>fail(Error('图形设备已断开')));
size();guides();update();
try{renderer=new CameraRenderer(view);loadScene(scene);requestAnimationFrame(tick)}catch(e){fail(e)}


