import {icon} from './icons.js';
const $=id=>document.getElementById(id);
const help=`
<div class="row"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>前后左右移动，按住 Shift 加速</div>
<div class="row"><span><kbd>Q</kbd> / <kbd>E</kbd>　<kbd>C</kbd></span>降低 / 升高机位，C 切换站姿和半蹲</div>
<div class="row"><span>左键拖动 / 方向键</span>转动镜头</div>
<div class="row"><span>右键拖动</span>围绕当前对焦距离处的画面中心转动</div>
<div class="row"><span>滚轮 / 点击画面</span>改变焦距 / AF-S 单次对焦</div>
<div class="row"><span><kbd>G</kbd>　<kbd>R</kbd>　<kbd>H</kbd></span>切换辅助线、重置机位、沉浸取景</div>
<div class="row"><span><kbd>P</kbd>　<kbd>Space</kbd></span>慢放或暂停动作、拍照</div>
<h3>试拍一组对比照</h3>
<p>暂停在腾空的一刻。先用 35 mm 站着拍，再切到半蹲，看看人物与天窗的位置如何变化。打开对角线，试着让手臂或兵器顺着斜线延伸。</p>
<p>切换到橘猫，选 85 mm 后退几步。用 f/1.8 点眼睛对焦，再拍一张 f/8，对比桌布的清晰范围。移动机位后记得重新点击对焦。</p>
<small>焦段按全画幅长边 36 mm 模拟。光圈控制模拟景深，曝光补偿独立调节亮度。照片只保存在当前浏览器中，请下载要保留的照片。<br>武馆对决与橘猫回眸 © 2025 Mediastorm & 4DV.ai，依据 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 将 <a href="https://github.com/mediastormDev/Blender-3DGS-4DGS-Viewer-Node" target="_blank" rel="noopener">Blender 演示项目</a> 转换为网页高斯数据并简化着色。其余场景来自 <a href="https://www.4dv.ai/ysjf" target="_blank" rel="noopener">4DV × 影视飓风</a> 公开演示。其他场景的模型权利归各自权利人。</small>`;

function openDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('FrameLab-Online',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('shots',{keyPath:'date'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
function transact(db,op,value){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('shots',op==='getAll'?'readonly':'readwrite');
    const req=tx.objectStore('shots')[op](value);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}
const params=s=>s.cam.mm+'mm　f/'+s.cam.f.toFixed(1)+'　'+s.cam.y.toFixed(2)+' m';
export class Gallery{
  constructor(notify,restore){
    this.notify=notify;this.restore=restore;
    this.items=[];
    this.pending=this.init();
    $('album').onclick=()=>this.all();
    $('thumb').onclick=()=>this.items.length?this.show(0):this.all();
    $('help').onclick=()=>this.open('操作指南',help);
    $('close').onclick=()=>$('modal').close();
    $('modal').onpointerdown=e=>{
      const r=$('modal').getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('modal').close();
    };
  }
  async init(){
    try{
      this.db=await openDB();
      this.items=(await transact(this.db,'getAll')).reverse().map(s=>({...s,url:URL.createObjectURL(s.blob)}));
      this.refresh();
    }catch{this.db=null}
  }
  async save(s){
    await this.pending;
    let stored=false;
    if(this.db)try{await transact(this.db,'put',s);stored=true}catch{}
    this.items.unshift({...s,url:URL.createObjectURL(s.blob),temporary:!stored});
    this.refresh();
    this.notify(stored?'已保存到相册':'仅临时保存，请在关闭网页前下载照片');
  }
  refresh(){
    $('count').textContent=this.items.length;
    $('thumb').innerHTML=this.items.length?'<img alt="最近拍摄" src="'+this.items[0].url+'">':icon('image');
  }
  open(title,html,wide=false){
    $('title').textContent=title;$('content').innerHTML=html;
    $('modal').classList.toggle('wide',wide);
    if(!$('modal').open)$('modal').showModal();
    $('modal').scrollTop=0;
  }
  all(first=null){
    if(!this.items.length)return this.open('相册','还没有照片。按空格键或点击白色快门，拍下第一张。');
    this.open(first===null?'相册 · '+this.items.length:'选择另一张照片进行对比','<div class="gallery">'+this.items.map((s,i)=>'<button '+(first===i?'disabled':'')+'><img loading="lazy" alt="照片 '+(i+1)+'" src="'+s.url+'">'+params(s)+'</button>').join('')+'</div>',true);
    document.querySelectorAll('.gallery button').forEach((b,i)=>b.onclick=()=>first===null?this.show(i):this.compare(first,i));
  }
  compare(a,b){
    const pair=[this.items[a],this.items[b]];
    this.open('照片对比','<div class="compare">'+pair.map(s=>`
      <div><img class="full" src="${s.url}" alt="${s.name}"><p>${s.name}　${s.cam.time.toFixed(2)} s</p>
      <strong>${params(s)}</strong><p>对焦 ${s.cam.focus.toFixed(2)} m　${s.cam.ev.toFixed(1)} EV　${s.cam.roll}°　${s.ratio}</p></div>`).join('')+
      '</div><div class="actions"><button id="back">全部照片</button><button id="other">更换第二张</button></div>',true);
    $('back').onclick=()=>this.all();
    $('other').onclick=()=>this.all(a);
  }
  show(i){
    const s=this.items[i],c=s.cam;
    this.open(s.name+'　'+(i+1)+' / '+this.items.length,`
      <img class="full" src="${s.url}" alt="${s.name}">
      <p>${params(s)}　${c.ev.toFixed(1)} EV　对焦 ${c.focus.toFixed(2)} m　倾斜 ${c.roll}°　${s.ratio}　${c.time.toFixed(2)} s</p>
      <div class="actions"><button id="back">全部照片</button><button id="prev" ${i===0?'disabled':''}>上一张</button><button id="next" ${i===this.items.length-1?'disabled':''}>下一张</button><button id="compare" ${this.items.length<2?'disabled':''}>对比</button><button id="restore">还原机位</button><a href="${s.url}" download="FrameLab-${s.date}.jpg">下载原图</a><button id="remove">删除</button></div>`,true);
    $('compare').onclick=()=>this.all(i);
    $('prev').onclick=()=>this.show(i-1);$('next').onclick=()=>this.show(i+1);
    $('back').onclick=()=>this.all();
    $('restore').onclick=()=>{$('modal').close();this.restore(s)};
    $('remove').onclick=async e=>{
      if(e.target.textContent==='删除'){e.target.textContent='确认删除';return}
      try{
        if(!s.temporary)await transact(this.db,'delete',s.date);
        URL.revokeObjectURL(s.url);
        this.items.splice(i,1);this.refresh();this.all();
      }catch{e.target.textContent='删除失败'}
    };
  }
}


