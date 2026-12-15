const chromeView=platform==='chrome', scene=query.get('scene')||'read', mac=query.get('os')!=='win', cmd=mac?'⌘':'Ctrl';
const btn=(action,text,cl='',att='')=>`<button class="${cl}" data-action="${action}" ${att}>${text}</button>`;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const closeBtn=btn('close',icon.close,'icon-button','aria-label="关闭"'), primary=(a,t)=>btn(a,t,'primary');
const modal=$('#modal'),drawer=$('#nav-dialog'),reader=$('.reading'),paper=$('.paper'),editor=$('textarea'),aside=$('.document-outline');
let selectedId='handbook', tabs=['handbook','handover'], recents=['handbook','handover','history'],folderExpanded=true, activeHeading=0, split=46, panel='outline', toastTimer, task, taskTimer, conflict=false, priorMode, markTarget, markedText='', comments=[], searchScope='file', saved, draft, activeGroup='general', category='推荐', zoom=100, blocked=false;
const item=()=>notes[selectedId], visible=el=>!!el?.getClientRects().length;
const diagram='<div class="flow" role="button" aria-label="放大评审流程图" tabindex="0" data-action="diagram"><span>准备材料</span><span class="connector">→</span><span>评审确认</span><span class="connector">→</span><span>导出归档</span></div>';
const md=window.markdownit({html:false,breaks:true,linkify:false});
md.renderer.rules.image=()=>'<span class="resource"><b>无法加载评审示意图</b><small>assets/review.png　请检查文件位置或目录权限。</small>'+btn('locate-error','查看源码','link')+'</span>';
md.renderer.rules.link_open=()=>'<span>';md.renderer.rules.link_close=()=>'</span>';
const tableMD='| 检查项 | 确认内容 | 状态 |\n| --- | --- | --- |\n| 正文与链接 | 标题层级、内部链接和引用 | 已确认 |\n| 图表与资源 | Mermaid、表格和本地图片 | 待复核 |\n| 导出样式 | PDF 分页与 Word 版式 | 待确认 |';
const flowMD='```mermaid\nflowchart LR\n  A[准备材料] --> B[评审确认]\n  B --> C[导出归档]\n```';
notes.long={file:'发布评审手册与第三方资源兼容性检查记录（设计及开发复核稿）.md',title:'资源兼容性检查',intro:'检查旧版图表、图片和附件在新环境下的显示情况。',sections:[['复核范围','重新打开文档，确认本地资源路径。']]};
for(const [id,n] of Object.entries(notes)){
  n.path=id==='history'?'产品文档':id==='long'?'产品文档 / 归档 / 历史版本':'产品文档 / 发布流程';
  n.text=n.base='# '+n.title+'\n\n'+n.intro+'\n\n'+n.sections.map(([h,p],i)=>'## '+h+'\n\n'+p+(id==='handbook'?'\n\n'+[tableMD,flowMD,'建议通过 `release-notes.md` 记录本次变更范围，并保留预览文件。'][i]:'')).join('\n\n');
  n.pos=0;n.src=0;n.cursor=0;n.comments=[];
}
notes.new.text=notes.new.base='';notes.new.path='本地草稿';
const defaults={shell:'light',doc:'default',themeMode:'fixed',lightDoc:'default',darkDoc:'midnight',size:'16',width:'760',spacing:'1.72',font:'system',scale:'100',mono:'Menlo',latin:'system-ui',graph:'blue',restore:true,watch:true,autosave:true,lines:true,fontSize:'14',history:true,format:'PDF',paper:'A4',margin:'标准',density:'标准',sync:true};
saved={...defaults};
const currentTheme=p=>p.themeMode==='fixed'?p.doc:osDark.matches?p.darkDoc:p.lightDoc;
function preview(p){
  body.dataset.shell=p.shell==='system'?(osDark.matches?'dark':'light'):p.shell;
  const id=currentTheme(p),t=themes[id];body.dataset.doc=t.dark?'black':'white';
  for(const prop of ['--paper','--doc','--doc-rule','--doc-muted','--doc-tint','--doc-accent'])body.style.removeProperty(prop);
  if(id!=='default'){
    const v={'--paper':t.bg,'--doc':t.ink,'--doc-rule':'color-mix(in srgb, var(--doc) 19%, var(--paper))','--doc-muted':'color-mix(in srgb, var(--doc) 82%, var(--paper))','--doc-tint':'color-mix(in srgb, var(--doc) 5%, var(--paper))','--doc-accent':t.line};
    for(const key in v)body.style.setProperty(key,v[key]);
  }
  body.style.setProperty('--paper-width',p.width+'px');body.style.setProperty('--font',p.size*p.scale/100+'px');
  paper.style.lineHeight=p.spacing;paper.style.fontFamily=p.latin+', '+(p.font==='system'?(id==='default'?'PingFang SC':t.font):p.font)+', PingFang SC, sans-serif';
  paper.style.setProperty('--mono',p.mono);body.dataset.graph=p.graph;body.dataset.density=p.density;
  $('.editor').style.setProperty('--edsize',p.fontSize+'px');$('#lines').hidden=!p.lines;
  $('#size-status').textContent=p.size+' px'+(p.scale==='100'?'':' / '+p.scale+'%');
}
osDark.addEventListener('change',()=>preview(draft||saved));
function toast(text,action=''){
  clearTimeout(toastTimer);const box=$('.toaster');box.innerHTML=esc(text)+action;box.hidden=false;
  toastTimer=setTimeout(()=>box.hidden=true,4200);
}
function close(){for(const d of all('dialog[open]'))d.close();if(draft){draft=null;preview(saved)}}
function show(title,html,footer='',cl=''){
  if(drawer.open)drawer.close();
  modal.className=cl;
  modal.innerHTML=`<header class="dialog-head"><h2 id="mt">${title}</h2>${closeBtn}</header><div class="dialog-body">${html}</div>${footer?'<footer class="dialog-foot">'+footer+'</footer>':''}`;
  if(!modal.open)modal.showModal();
  modal.querySelector('[autofocus]')?.focus();
}
function historyRows(){
  $('.recent').innerHTML='<div class="between"><h2>最近打开</h2>'+(body.classList.contains('popup')&&blocked&&recents.length>1?btn('recent','查看全部','link'):recents.length?btn('clear','清空记录','link'):'')+'</div>'+(recents.slice(0,body.classList.contains('popup')&&blocked?1:recents.length).map(id=>`<div class="history-row">${row(id)}${btn('remove',icon.close,'icon-button','data-id="'+id+'" aria-label="移除 '+esc(notes[id].file)+'"')}</div>`).join('')||'<p class="empty">打开过的文档会显示在这里。</p>');
}
function row(id,sub=notes[id].path){
  const n=notes[id];return `<button data-file="${id}" class="file-row" title="${esc(n.path+' / '+n.file)}">${icon.file}<span class="row-text"><b>${esc(n.file)}</b><small>${esc(sub)}</small></span></button>`;
}
function start(){
  close();if(body.classList.contains('focus'))focusMode();body.classList.add('is-start');historyRows();
  if(chromeView)$('#permissions').hidden=!blocked;
}
function updateTabs(){
  $('.tabs').innerHTML=tabs.map(id=>`<div class="tab${id===selectedId?' active':''}"><button data-file="${id}" title="${esc(notes[id].path+' / '+notes[id].file)}" ${id===selectedId?'aria-current="page"':''}>${notes[id].dirty?'<i class="dirty" aria-label="未保存"></i>':icon.file}<span class="ellipsize">${esc(notes[id].file)}</span></button>${btn('close-tab',icon.close,'tab-x','data-id="'+id+'" aria-label="关闭 '+esc(notes[id].file)+'"')}</div>`).join('');
  $('.tab.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
  $('#file-status').textContent=item().file+'　'+(selectedId==='new'&&!item().dirty&&item().file==='未命名.md'?'本地草稿':item().dirty?(saved.autosave?'草稿已暂存，源文件未保存':'未保存'):chromeView?'只读预览':'已保存');
  $('.source-header').innerHTML='<span>Markdown'+(chromeView?'　只读':'　可编辑')+'</span><div>'+btn('find',icon.search,'icon-button','aria-label="查找"')+(chromeView?'':btn('save',icon.save+' 保存','link'))+'</div>';
}
function render(){
  const n=item(),pos=reader.scrollTop;
  const html=md.render(n.text);
  paper.innerHTML='<div class="crumb">'+esc(n.path)+'</div>'+(html||'<h1>未命名文档</h1><p>在源码区输入 Markdown，预览会同步更新。</p>');
  for(const t of all('.paper table')){
    const wrap=document.createElement('div');wrap.className='table-scroll';wrap.tabIndex=0;wrap.setAttribute('aria-label','表格，可横向滚动');t.replaceWith(wrap);wrap.append(t);
    t.querySelectorAll('td:last-child').forEach(td=>td.className='doc-state');
  }
  for(const c of all('.paper .language-mermaid'))if(c.textContent.trim()===flowMD.split('\n').slice(1,-1).join('\n'))c.parentElement.outerHTML=diagram;
  $('.paper h1 + p')?.classList.add('lead');
  all('.paper :is(h1,h2,h3,h4,h5,h6)').forEach((h,i)=>{h.id='h'+i;h.tabIndex=-1;});
  $('#lines').textContent=n.text.split('\n').map((_,i)=>i+1).join('\n');
  reader.scrollTop=pos;comments=n.comments;paintMarks();renderPanel();updateTabs();
}
function paintMarks(){
  for(const el of all('.paper mark'))el.replaceWith(el.textContent);
  paper.normalize();
  comments.forEach((m,i)=>{
    if(m.lost)return;
    const node=document.createTreeWalker(paper,NodeFilter.SHOW_TEXT);
    while(node.nextNode()){
      const t=node.currentNode;const at=t.data.indexOf(m.quote);if(at<0||t.parentElement.closest('mark'))continue;
      const range=new Range();range.setStart(t,at);range.setEnd(t,at+m.quote.length);
      const tag=document.createElement('mark');tag.dataset.comment=i;tag.className=m.kind;tag.style.setProperty('--mark',m.color);range.surroundContents(tag);break;
    }
  });
}
function openFile(id){
  if(body.classList.contains('special'))returnDoc();
  close();const old=item();old.pos=reader.scrollTop;old.src=editor.scrollTop;old.cursor=editor.selectionStart;
  body.classList.remove('is-start','popup');if(!tabs.includes(id))tabs.push(id);
  if(saved.history)recents=[id,...recents.filter(x=>x!==id)].slice(0,5);
  selectedId=id;conflict=!!item().conflict;banner();editor.value=item().text;render();
  reader.scrollTop=item().pos;editor.scrollTop=item().src;editor.setSelectionRange(item().cursor,item().cursor);
  (body.dataset.mode==='source'?editor:reader).focus({preventScroll:true});track();
}
function closeTab(id){
  if(notes[id].dirty){show('保存对文档的修改？','<p><strong>'+esc(notes[id].file)+'</strong> 有未保存的编辑。选择不保存将丢弃本次修改。</p>',btn('discard','不保存','danger left','data-id="'+id+'"')+btn('close','取消','','autofocus')+btn('save-close','保存并关闭','primary','data-id="'+id+'"'));return}
  const index=tabs.indexOf(id);tabs=tabs.filter(x=>x!==id);
  if(!tabs.length)start();else if(id===selectedId)openFile(tabs[Math.min(index,tabs.length-1)]);else updateTabs();
}
function setMode(mode){
  if(mode==='split'&&(chromeView||innerWidth<=860))mode='read';
  body.dataset.mode=mode;$('#mode-label').textContent={source:'源码',read:'阅读',split:'分栏'}[mode];
  for(const b of all('[data-mode-button]'))b.setAttribute('aria-pressed',b.dataset.modeButton===mode);
  renderPanel();
}
function tree(){
  const leaf=id=>`<li><button class="file-row" data-file="${id}" ${selectedId===id?'aria-current="page"':''} title="${esc(notes[id].path+' / '+notes[id].file)}">${icon.file}<span class="ellipsize">${esc(notes[id].file)}</span></button></li>`;
  return '<div class="between"><strong>产品文档</strong>'+btn('search',icon.search,'icon-button','aria-label="查找工作区文件"')+'</div><ul class="file-list"><li>'+btn('folder',(folderExpanded?icon.down:icon.right)+icon.folder+' 发布流程','file-row','aria-expanded="'+folderExpanded+'"')+'<ul class="file-list tree-nested" '+(folderExpanded?'':'hidden')+'>'+leaf('handbook')+leaf('handover')+'</ul></li>'+leaf('history')+'<li>'+btn('archive',icon.down+icon.folder+' 归档','file-row','aria-expanded="true"')+'<ul class="file-list tree-nested">'+leaf('long')+'</ul></li></ul><div id="path-tip">聚焦文件可查看完整路径</div>';
}
function headings(){return all('.paper :is(h1,h2,h3,h4,h5,h6)')}
function outline(){return '<ul class="outline-list">'+headings().map((h,i)=>`<li><button class="outline-row" data-heading="${i}" style="padding-left:${12+(Number(h.tagName[1])-1)*12}px" ${i===activeHeading?'aria-current="location"':''}><span class="ellipsize">${esc(h.textContent)}</span></button></li>`).join('')+'</ul>'}
function renderPanel(){
  body.classList.toggle('with-notes',panel==='notes');
  aside.innerHTML='<div class="panel-title"><h2>'+(panel==='notes'?'批注 '+comments.length:'本文目录')+'</h2>'+btn('hide-panel',icon.close,'icon-button','aria-label="收起辅助面板"')+'</div>'+(panel==='notes'?notesPanel():outline());
  for(const key of ['outline','notes'])$('.tools [data-action="'+key+'"]').setAttribute('aria-expanded',String(visible(aside)&&panel===key||drawer.open&&drawer.dataset.panel===key));
}
function nav(type){
  close();
  if(type!=='files'&&body.dataset.mode==='read'&&innerWidth>1170&&!body.classList.contains('focus')){
    body.classList.toggle('outline-closed',panel===type&&visible(aside));panel=type;renderPanel();return;
  }
  drawer.dataset.panel=type;$('#nav-title').textContent={files:'浏览工作区',notes:'批注',outline:'本文目录'}[type];
  $('#drawer-content').innerHTML=type==='files'?tree():type==='notes'?notesPanel():outline();
  drawer.showModal();($('#drawer-content [data-action=folder]')||$('#drawer-content button'))?.focus();renderPanel();
}
function track(){
  if(!visible(reader))return;
  const top=reader.getBoundingClientRect().top+105;
  activeHeading=Math.max(0,headings().findLastIndex(h=>h.getBoundingClientRect().top<=top));
  if(reader.scrollTop>0&&reader.scrollTop+reader.clientHeight>=reader.scrollHeight-2)activeHeading=headings().length-1;
  for(const b of all('[data-heading]'))if(+b.dataset.heading===activeHeading)b.setAttribute('aria-current','location');else b.removeAttribute('aria-current');
}
function jump(i){
  close();const h=headings()[i];if(!h)return;
  if(body.dataset.mode==='source'){const pos=item().text.indexOf(h.textContent);editor.focus();editor.setSelectionRange(pos,pos+h.textContent.length);editor.scrollTop=(item().text.slice(0,pos).split('\n').length-1)*26;return}
  h.scrollIntoView({block:'start'});h.focus({preventScroll:true});track();
}
function banner(text='',button=''){
  const el=$('#banner');el.hidden=!conflict&&!text;el.innerHTML=conflict?'<strong>磁盘上的文件已更新</strong><span>已保留你的编辑，保存前请先核对差异。</span>'+btn('compare','对比版本','outline-button'):'<span>'+esc(text)+'</span>'+button;
}
reader.addEventListener('scroll',track);
editor.addEventListener('input',()=>{item().text=editor.value;item().dirty=item().text!==item().base;render()});
editor.addEventListener('scroll',()=>{$('#lines').scrollTop=editor.scrollTop;if(saved.sync&&body.dataset.mode==='split'&&document.activeElement===editor)reader.scrollTop=editor.scrollTop/Math.max(1,editor.scrollHeight-editor.clientHeight)*(reader.scrollHeight-reader.clientHeight);});
function updateSplit(value) {
  split = Math.min(63,Math.max(32,Math.round(value)));
  body.style.setProperty('--split',split + '%');
  $('.grip').setAttribute('aria-valuenow',String(split));
}

const grip = $('.grip');
grip.addEventListener('pointerdown',event => { grip.focus(); grip.setPointerCapture(event.pointerId); });
grip.addEventListener('pointermove',event => {
  if (!grip.hasPointerCapture(event.pointerId)) return;
  const stage = $('.stage').getBoundingClientRect();
  updateSplit((event.clientX - stage.left) / stage.width * 100);
});
grip.addEventListener('dblclick',() => updateSplit(46));
