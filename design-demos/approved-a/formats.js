// 辅助格式沿用 A 的文件标签和应用栏，内容工具随类型切换。
const special={mermaid:['发布流程.mmd','Mermaid'],slides:['项目说明.slides.md','Slidev'],localhtml:['发布说明.html','HTML'],code:['版本检查.ts','TypeScript'],picture:['交付流程.svg','SVG'],unknown:['设计归档.bin','未知格式']};
let slideIndex=0,slideList=false,scale=1;
const artwork=`<svg class="artwork" viewBox="0 0 800 440" role="img" aria-label="文档交付示意图"><rect width="800" height="440" fill="#e9f1ff"/><circle cx="400" cy="215" r="164" fill="#dce8fd"/><g stroke="#244cb6" stroke-width="3" fill="white" stroke-linejoin="round"><path d="M312 78h134l57 58v222H312z" transform="rotate(12 400 220)" fill="#b8d0fb"/><path d="M275 82h144l62 62v216H275z"/><path d="M419 82v62h62" fill="#cee0ff"/></g><path stroke="#a5bde5" stroke-width="9" d="M310 196h135m-135 36h135m-135 36h85m-85 36h95"/><path stroke="#214db7" stroke-width="13" d="M310 146h71"/><circle cx="482" cy="290" r="62" fill="#244cb6"/><path d="m452 289 22 22 39-44" stroke="white" fill="none" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const slides=[['发布评审手册','从准备材料到归档，按同一份清单完成交付。'],['发布前检查','核对链接、图表与本地资源，确认读者能看到完整内容。'],['评审流程','收集意见，逐项复核，保留对应的文档版本。'],['导出与归档','检查主题与分页，连同源文件归档。']];
const slideMarkup=i=>'<article class="slide"><div>产品文档　 /　发布流程</div><h1>'+slides[i][0]+'</h1><p>'+slides[i][1]+'</p><footer>docu.md　　'+(i+1)+' / 4</footer></article>';
function specialView(kind){
  const [name,type]=special[kind];body.classList.add('special');body.classList.remove('is-start');
  if(!$('#special')){
    $('.document-shell').insertAdjacentHTML('beforeend','<section id="special"></section>');
    $('.tabs').insertAdjacentHTML('beforeend','<div class="tab active extra"><button aria-current="page">'+icon.file+name+'</button>'+btn('return-doc',icon.close,'tab-x','aria-label="关闭当前文件"')+'</div>');
    $('.tabs .tab').classList.remove('active');$('.tabs [data-file]').removeAttribute('aria-current');
  }
  $('#file-status').textContent=name+'　只读预览';$('.codec').textContent=type;$('#size-status').textContent=kind==='unknown'?'无法预览':'100%';
  let tools='',view='';
  if(kind==='slides'){
    tools=btn('slide-list',icon.list+(slideList?'返回单页':'页面列表'))+btn('back-slide','上一页','',slideIndex===0?'disabled':'')+'<b>'+(slideIndex+1)+' / 4</b>'+btn('forward-slide','下一页','',slideIndex===3?'disabled':'')+btn('present',icon.expand+' 演示','primary');
    view=slideList?'<div class="slide-grid">'+slides.map((_,i)=>btn('slide-to',slideMarkup(i),'','data-i="'+i+'" aria-pressed="'+(i===slideIndex)+'"')).join('')+'</div>':slideMarkup(slideIndex);
  }else if(kind==='mermaid'||kind==='picture'){
    tools=btn('smaller','缩小')+btn('actual',Math.round(scale*100)+'%')+btn('larger','放大')+(kind==='mermaid'?btn('mmd-source','查看源码'):'')+btn('save-graphic','保存图形','primary');
    view='<div class="illustration" style="width:'+Math.round(800*scale)+'px">'+(kind==='picture'?artwork:'<div class="standalone">'+diagram+'</div>')+'</div>';
  }else if(kind==='localhtml'){
    tools='<small>隔离预览，已停用脚本</small>'+btn('convert','转为 Markdown','primary');
    view='<article class="html-note"><header>项目文档　 /　版本发布</header><h1>发布说明</h1><p>本次评审覆盖文档阅读、主题切换和导出。</p><hr><h2>交付前请确认</h2><ul><li>核对内部链接和图片路径</li><li>检查表格宽度与分页</li><li>保留 Markdown 源文件</li></ul></article>';
  }else if(kind==='code'){
    tools=btn('encoding','UTF-8　重新选择编码')+btn('copy-code','复制代码','outline-button');
    view='<pre class="codepage">'+['<em>type</em> Status = <i>\'ready\'</i> | <i>\'pending\'</i>','','<em>interface</em> CheckItem {','  title: <em>string</em>','  status: Status','}','','<em>const</em> checks: CheckItem[] = [','  { title: <i>\'正文与链接\'</i>, status: <i>\'ready\'</i> },','  { title: <i>\'图表与资源\'</i>, status: <i>\'pending\'</i> },',']','','<em>export function</em> pendingItems(items: CheckItem[]) {','  <em>return</em> items.filter(item =&gt; item.status === <i>\'pending\'</i>)','}'].map((l,i)=>'<span><b>'+(i+1)+'</b>'+l+'</span>').join('')+'</pre>';
  }else{view='<div class="unsupported">'+icon.file+'<h2>暂不支持预览此文件</h2><p>设计归档.bin 是二进制文件。请使用对应的应用打开，或选择其他文档。</p>'+primary('return-doc','返回上一份文档')+'</div>'}
  $('#special').innerHTML='<div class="special-tools"><strong>'+type+'</strong>'+tools+'</div><div class="special-body">'+view+'</div>';
}
function returnDoc(){body.classList.remove('special','presenting');$('.extra')?.remove();$('#special')?.remove();$('.codec').textContent='Markdown · UTF-8';preview(saved);updateTabs()}
Object.assign(acts,{
  'return-doc':returnDoc,'slide-list':()=>{slideList=!slideList;specialView('slides')},
  'slide-to':b=>{slideIndex=+b.dataset.i;slideList=false;specialView('slides')},
  'back-slide':()=>{slideIndex=Math.max(0,slideIndex-1);specialView('slides')},'forward-slide':()=>{slideIndex=Math.min(3,slideIndex+1);specialView('slides')},
  present:()=>{slideList=false;body.classList.toggle('presenting');specialView('slides')},
  smaller:()=>{scale=Math.max(.5,scale-.25);specialView(scene)},larger:()=>{scale=Math.min(2,scale+.25);specialView(scene)},actual:()=>{scale=1;specialView(scene)},
  'save-graphic':()=>show('保存图形','<div class="choice-list">'+btn('graphic-done','保存 PNG')+btn('graphic-done','保存 SVG')+'</div>','','compact'),
  'graphic-done':()=>{close();toast('已模拟保存图形')},'mmd-source':()=>show('Mermaid 源码','<pre>'+esc(flowMD.split('\n').slice(1,-1).join('\n'))+'</pre>',primary('close','完成')),
  convert:()=>show('转换为 Markdown','<p>已提取标题、段落和列表。保存副本不会修改原 HTML 文件。</p><pre class="convert"># 发布说明\n\n本次评审覆盖文档阅读、主题切换和导出。\n\n## 交付前请确认\n\n- 核对内部链接和图片路径\n- 检查表格宽度与分页\n- 保留 Markdown 源文件</pre>',btn('close','取消')+primary('converted','保存 Markdown 副本')),
  converted:()=>{const t=$('.convert').textContent;close();returnDoc();Object.assign(notes.new,{text:t,base:t,file:'发布说明.md',path:'产品文档'});openFile('new')},
  encoding:()=>show('选择文件编码','<label class="control">当前编码<select><option>UTF-8</option><option>GB18030</option><option>UTF-16 LE</option></select></label><p>重新打开只影响如何读取文件，原文件不会被改写。</p>',btn('close','取消')+primary('close','重新打开')),
  'copy-code':()=>toast('已模拟复制代码')
});
document.addEventListener('keydown',e=>{if(!body.classList.contains('special')||$('dialog[open]'))return;if(e.key==='Escape')body.classList.remove('presenting');if(['slides','slides-list'].includes(scene)){if(e.key==='ArrowRight')acts['forward-slide']();if(e.key==='ArrowLeft')acts['back-slide']()}});
if(special[scene])specialView(scene);
if(scene==='slides-list'){slideList=true;specialView('slides')}
if(scene==='convert'){specialView('localhtml');acts.convert()}
if(scene==='backup-review')acts['restore-data']();
if(scene==='save-copy')saveAs();
if(scene==='erase'){start();acts.clear()}
if(scene==='encoding'){specialView('code');acts.encoding()}
if(scene==='popup-revoke')historyRows()
