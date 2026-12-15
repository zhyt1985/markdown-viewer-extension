const simple=(title,text,a,t)=>show(title,'<p>'+text+'</p>',btn('close','取消','','autofocus')+primary(a,t));
function save(id=selectedId,closing=false){
  const n=notes[id];if(n.conflict){compare();return}
  if(chromeView){close();toast('已模拟保存 Markdown 源文件');return}
  if(id==='new'&&n.file==='未命名.md'){saveAs(closing,id);return}
  n.dirty=false;n.base=n.text;close();updateTabs();if(closing)closeTab(id);toast('已模拟保存 '+n.file);
}
function saveAs(closing=false,id=selectedId){
  show('另存为','<label>文件名称<input id="filename" autofocus value="'+esc(id==='new'?'我的笔记.md':notes[id].file.replace('.md',' - 副本.md'))+'"></label><p>位置　文稿 / 产品文档</p>',btn('close','取消')+btn('save-as-done','保存副本','primary','data-id="'+id+'" data-close="'+closing+'"'));
}
function compare(){
  show('对比版本','<p>磁盘上的文件已更新。请核对差异，再决定保留哪一份。</p><div class="diff">'+['我的编辑稿','磁盘版本'].map((t,i)=>'<section><h3>'+t+'</h3><small>第 7 行　发布前检查</small><p>核对文档内容与资源路径，并确认下列项目已进入评审。</p><ins>'+ (i?'归档前由项目负责人统一签字。':'归档前请补充资源检查记录。')+'</ins></section>').join('')+'</div>',btn('reload','重新载入…','danger left')+btn('close','保留编辑')+primary('save-as','另存副本'),'compare');
}
function find(){
  close();if(body.dataset.mode==='read')setMode('source');
  $('#find').hidden=false;$('#find').innerHTML='<div><input type="search" aria-label="查找内容" placeholder="查找内容" id="fq">'+btn('find-next','查找下一处')+btn('end-find',icon.close,'icon-button','aria-label="关闭查找"')+'</div>'+(chromeView?'':'<div><input aria-label="替换为" placeholder="替换为" id="replace">'+btn('replace','替换当前')+'</div>');$('#fq').focus()
}
function findNext(){
  const q=$('#fq').value;if(!q)return;
  let i=editor.value.indexOf(q,editor.selectionEnd);if(i<0)i=editor.value.indexOf(q);
  if(i<0){toast('未找到匹配内容');return}
  editor.focus();editor.setSelectionRange(i,i+q.length);editor.scrollTop=Math.max(0,(editor.value.slice(0,i).split('\n').length-3)*26)
}
function focusMode(){
  close();const active=body.classList.toggle('focus');
  if(active){priorMode=body.dataset.mode;setMode('read')}else setMode(priorMode||'read');
  const b=$('.tools [data-action=focus]');b.innerHTML=icon.expand+'<span class="label">'+(active?'退出专注':'专注')+'</span>';b.title=active?'退出专注':'专注';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',active);
}
function diagramBox(){
  show('评审流程图','<div class="canvas"><div id="magnify">'+diagram.replace('data-action="diagram"','')+'</div></div>',btn('minus','缩小')+btn('one','100%')+btn('plus','放大')+primary('close','完成'),'compare');
}
function issue(){
  item().text=item().text.replace('## 评审流程','![评审示意图](assets/review.png)\n\n## 评审流程');editor.value=item().text;render();
  const img=$('.paper img');if(img)img.outerHTML='<span class="resource"><b>无法加载评审示意图</b><small>assets/review.png　请检查文件位置或目录权限。</small>'+btn('locate-error','查看源码','link')+'</span>';
  reader.scrollTop=320;
}
function permission(){
  show('允许访问本地链接','<p>直接打开 file:// 链接时，Chrome 需要额外授权。通过按钮选择文件或拖放仍可使用。</p><ol class="steps"><li>打开扩展详情，找到 docu.md。</li><li>开启「允许访问文件网址」。</li><li>返回这里，重新检查权限。</li></ol>',btn('close','稍后')+btn('ext-settings','扩展设置 '+icon.external,'outline-button')+primary('allowed','重新检查'));
}
const acts={
  start,close,open:()=>show('打开','<div class="choice-list">'+btn('sample-file',icon.file+' 打开文件')+btn('sample-folder',icon.folder+' 打开文件夹')+(chromeView?'':btn('new',icon.plus+' 新建文档'))+btn('files',icon.panel+' 浏览工作区')+btn('recent',icon.clock+' 最近打开')+'</div>','','compact'),
  'sample-file':()=>openFile('handbook'),'sample-folder':()=>{folderExpanded=true;nav('files')},files:()=>nav('files'),new:()=>{openFile('new');setMode('source');editor.focus()},recent:()=>search('recent'),
  'close-tab':b=>closeTab(b.dataset.id),discard:b=>{const n=notes[b.dataset.id];n.text=n.base;n.dirty=false;n.conflict=false;close();closeTab(b.dataset.id)},'save-close':b=>save(b.dataset.id,true),
  folder:()=>{folderExpanded=!folderExpanded;$('#drawer-content').innerHTML=tree();$('#drawer-content [data-action=folder]').focus()},archive:b=>{b.nextElementSibling.hidden=!b.nextElementSibling.hidden;b.setAttribute('aria-expanded',!b.nextElementSibling.hidden)},
  outline:()=>nav('outline'),notes:()=>nav('notes'),'hide-panel':()=>{body.classList.add('outline-closed');renderPanel();$('.tools [data-action='+panel+']').focus()},
  search:()=>search(),scope:b=>search(b.dataset.key,$('#query').value.replace(/^>/,'')),'reset-search':()=>search(searchScope),
  settings:()=>prefs(),appearance:()=>prefs('theme',true),group:b=>prefs(b.dataset.key,modal.classList.contains('quick-view'),true),
  reset:()=>{for(const key of prefsByGroup[activeGroup]||[])draft[key]=defaults[key];prefs(activeGroup,modal.classList.contains('quick-view'),true)},
  apply:()=>{saved={...draft};close();preview(saved);toast('已应用设置')},
  'save-as':()=>saveAs(),'save-as-done':b=>{const v=$('#filename').value.trim();if(!v){$('#filename').focus();return}const n=notes[b.dataset.id];n.file=v.endsWith('.md')?v:v+'.md';n.path='文稿 / 产品文档';n.conflict=false;conflict=false;banner();save(b.dataset.id,b.dataset.close==='true');render()},
  modes:()=>show('文档模式','<div class="choice-list"><button data-mode-button="read">阅读</button><button data-mode-button="source">源码</button></div>','','compact'),
  more:()=>show('更多操作','<div class="choice-list">'+btn('search',icon.search+' 查找文件或命令')+btn('find',icon.file+' 查找源码')+btn('appearance',icon.type+' 外观')+btn('focus',icon.expand+' 专注阅读')+btn('notes',icon.book+' 批注')+btn('save',icon.save+' 保存源文件')+(chromeView?'':btn('save-as',icon.folder+' 另存副本'))+btn('assets',icon.download+' 文档资源')+btn('settings',icon.settings+' 设置')+'</div>','','compact'),
  focus:focusMode,save:()=>save(),compare,find,'find-next':findNext,'end-find':()=>{$('#find').hidden=true;editor.focus()},
  replace:()=>{if(editor.value.slice(editor.selectionStart,editor.selectionEnd)===$('#fq').value&&$('#fq').value){editor.setRangeText($('#replace').value,editor.selectionStart,editor.selectionEnd,'end');editor.dispatchEvent(new Event('input'))}findNext()},
  reload:()=>simple('重新载入磁盘版本？','当前未保存的修改将被丢弃。也可以先另存一份副本。','confirm-reload','丢弃修改并载入'),
  'confirm-reload':()=>{conflict=item().conflict=item().dirty=false;item().text=item().base=item().base.replace('已进入评审。','已进入评审。归档前由项目负责人统一签字。');openFile(selectedId)},
  'add-note':()=>editNote(),'edit-note':b=>editNote(+b.dataset.i),color:b=>{markColor=b.dataset.v;all('[data-action=color]').forEach(x=>x.setAttribute('aria-pressed',x===b))},
  'save-note':()=>{const c={color:markColor,quote:$('blockquote').textContent,note:$('#remark').value||'已标记',kind:$('#mark-style').value};if(editIndex===-1)comments.unshift(c);else comments[editIndex]=c;markedText='';revealNotes()},
  'delete-note':b=>{const removed=comments.splice(+b.dataset.i,1)[0];revealNotes();const host=drawer.open?$('#drawer-content'):aside;const undo=document.createElement('div');undo.className='between';undo.innerHTML='已删除批注'+btn('undo-note','撤销','link');host.prepend(undo);undo.querySelector('button').onclick=()=>{comments.unshift(removed);revealNotes()};setTimeout(()=>undo.remove(),5000)},
  locate:b=>{const i=+b.dataset.i;const m=$('mark[data-comment="'+i+'"]');if(!m){acts.relocate(b);return}close();setMode('read');m.scrollIntoView({block:'center'});m.animate([{outline:'3px solid var(--focus)'},{outline:'3px solid transparent'}],900)},
  relocate:b=>{markedText=item().intro;editIndex=+b.dataset.i;simple('确认新的批注位置','原引用已发生变化。将批注关联到以下段落？<blockquote>'+esc(markedText)+'</blockquote>','attach','确认位置')},attach:()=>{Object.assign(comments[editIndex],{quote:markedText,lost:false});revealNotes()},
  'manage-notes':()=>show('管理批注','<p>导入前先检查重复项和无法定位的引用。</p><div class="choice-list">'+btn('import-notes','导入批注')+btn('export-notes','导出批注')+btn('copy-notes','复制结构化文本')+'</div>'),
  'import-notes':()=>simple('核对导入内容','1 条新增，1 条重复，1 条待重新定位。重复项会跳过，待定位项保留原引用。','merge','合并批注'),
  merge:()=>{comments.push(...examples());revealNotes()},'export-notes':()=>{close();toast('已模拟导出批注')},'copy-notes':()=>{close();toast('已模拟复制批注')},
  diagram:()=>{zoom=100;diagramBox()},plus:()=>magnify(25),minus:()=>magnify(-25),one:()=>magnify(100-zoom),
  export:()=>exportBox(),format:b=>exportBox(b.dataset.key,true),prev:()=>{pageNumber=1;proof()},next:()=>{pageNumber=2;proof()},
  finish:()=>{if(chromeView&&format==='PDF'){close();toast('原型已到达浏览器打印交接点')}else runTask()},
  tasks:taskBox,'cancel-task':()=>{clearTimeout(taskTimer);task.state='已取消';taskBox()},retry:()=>runTask(),reveal:()=>{close();toast('样例位置　下载 / '+task.file)},
  'locate-error':()=>{close();setMode('source');const pos=editor.value.indexOf('assets/');editor.focus();editor.setSelectionRange(Math.max(0,pos),Math.max(0,pos+17));editor.scrollTop=260},
  assets:()=>show('文档资源','<p>发布评审手册.md</p><div class="control"><span>发布检查表<small>表格　·　第 9 行</small></span>'+btn('table','复制或导出','link')+'</div><div class="control"><span>评审流程<small>Mermaid　·　第 19 行</small></span>'+btn('diagram','查看图表','link')+'</div>'),
  table:()=>show('发布检查表','<div class="choice-list">'+btn('copy-table','复制为表格（Office）')+btn('copy-table','复制为 TSV')+btn('xlsx','导出为 XLSX')+'</div>','','compact'),
  'copy-table':()=>{close();toast('已模拟复制表格')},xlsx:()=>{close();toast('已模拟导出发布检查表.xlsx')},
  clear:()=>simple('清空最近记录？','仅移除最近打开的记录。本地文件、批注和草稿会保留。','erase','确认清空'),erase:()=>{close();recents=[];historyRows();$('.start-actions button').focus()},
  remove:b=>{const i=recents.indexOf(b.dataset.id);recents.splice(i,1);historyRows();(all('.recent [data-file]')[Math.min(i,recents.length-1)]||$('.start-actions button')).focus()},
  permission,'ext-settings':()=>{show('扩展详情','<p>docu.md</p><label class="control">允许访问文件网址<input type="checkbox" id="file-access" role="switch"></label><p>此处模拟浏览器权限设置，不会改变真实权限。</p>',primary('back-check','返回检查'))},'back-check':()=>{blocked=!$('#file-access').checked;if(blocked)permission();else acts.allowed()},allowed:()=>{blocked=false;$('#permissions').hidden=true;close();toast('已模拟授权，可直接打开本地链接')},
  cache:()=>simple('清理预览缓存？','将移除可重新生成的图表和预览。源文件、草稿、批注与阅读位置均保留。','done-cache','清理缓存'),
  'done-cache':()=>{close();toast('已模拟清理预览缓存')},backup:()=>{close();toast('已模拟创建本地备份')},'restore-data':()=>simple('检查本地备份','包含应用偏好、阅读位置及批注。恢复会替换当前偏好，保留本地源文件。','restored','确认恢复'),restored:()=>{close();toast('已模拟恢复备份')},
  recover:()=>{openFile('handover');setMode('split');editor.value+='\n\n- [ ] 确认交接附件完整';editor.dispatchEvent(new Event('input'));toast('草稿已恢复，请核对后保存')},
  relocateFile:()=>{close();openFile('history');toast('已模拟重新定位文件')},dismiss:()=>{close();banner()},
  'retry-save':()=>{banner();save()},'resume-session':()=>{openFile('handbook');reader.scrollTop=350}
};
function magnify(step){zoom=Math.min(200,Math.max(50,zoom+step));$('#magnify').style.width=zoom+'%';$('[data-action=one]').textContent=zoom+'%'}
function examples(){return [{quote:'核对文档内容与资源路径',color:colors[0],kind:'背景',note:'请补充相对路径的检查方法。'},{quote:'确认所有附件可访问',color:colors[1],kind:'下划线',note:'这条批注需要和新版本重新匹配。',lost:true}]}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action],[data-file],[data-mode-button],[data-heading],[data-theme],mark');if(!b)return;
  const {action,file,modeButton,heading,theme,comment,hit}=b.dataset;
  if(action)acts[action]?.(b);
  if(file){openFile(file);if(hit!==undefined){const line=item().text.split('\n')[+hit].replace(/^#+ /,'');const dest=all('.paper h1,.paper h2,.paper p,.paper td').find(x=>x.textContent.includes(line));if(dest){dest.scrollIntoView({block:'center'});dest.animate([{background:'var(--selected)'},{background:'transparent'}],1400)}}}
  if(modeButton){close();setMode(modeButton)}
  if(heading!==undefined)jump(+heading);
  if(theme){draft.doc=theme;preview(draft);palette();$('[data-theme="'+theme+'"]').focus({preventScroll:true})}
  if(comment!==undefined)editNote(+comment);
});
document.addEventListener('change',e=>{
  const el=e.target,k=el.dataset.pref;
  if(k&&draft){draft[k]=el.type==='checkbox'?el.checked:el.value;preview(draft);if(k==='themeMode')prefs(activeGroup,modal.classList.contains('quick-view'),true)}
  if(el.id==='category'){category=el.value;$('#tq').value='';palette()}
  if(el.id==='pageSize'||el.id==='pageMargin'){exportPaper=$('#pageSize').value;exportMargin=$('#pageMargin').value;proof()}
});
document.addEventListener('input',e=>{if(e.target.id==='query')hits();if(e.target.id==='tq')palette()});
drawer.addEventListener('click',e=>{const r=drawer.getBoundingClientRect();if(e.target===drawer&&(e.clientX<r.left||e.clientX>r.right))close()});
drawer.addEventListener('close',renderPanel);
modal.addEventListener('cancel',()=>{if(draft){draft=null;preview(saved)}});
for(const type of ['focusin','mouseover'])drawer.addEventListener(type,e=>{const b=e.target.closest('[data-file]');if(b&&$('#path-tip'))$('#path-tip').textContent=b.title});
paper.addEventListener('mouseup',()=>{const selection=getSelection().toString().trim();if(selection){markedText=selection;toast('已选中文字',btn('add-note','添加批注','link'))}});
document.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  const key=e.key,b=e.target;
  if(key==='Escape'&&!$('dialog[open]')){if(!$('#find').hidden)acts['end-find']();else if(body.classList.contains('focus'))focusMode()}
  if((e.metaKey||e.ctrlKey)&&!$('dialog[open]')){
    const a={k:'search',s:'save',o:'open',f:'find',n:chromeView?null:'new',',':'settings'}[key.toLowerCase()];if(a){e.preventDefault();acts[a]();return}
  }
  if(b===grip&&['ArrowLeft','ArrowRight','Home'].includes(key)){e.preventDefault();updateSplit(key==='Home'?46:split+(key==='ArrowLeft'?-4:4))}
  if(b.closest('.file-list,#hits')||b.id==='query'){
    const rows=all(drawer.open?'.file-list button':'#hits button').filter(visible),idx=rows.indexOf(b);
    if(['ArrowUp','ArrowDown'].includes(key)||drawer.open&&['Home','End'].includes(key)){e.preventDefault();rows[Math.min(rows.length-1,Math.max(0,({ArrowUp:idx-1,ArrowDown:idx+1,Home:0,End:rows.length-1})[key]))]?.focus()}
    if(key==='Enter'&&b.id==='query')rows[0]?.click();
    if(b.hasAttribute('aria-expanded')&&((key==='ArrowLeft'&&b.getAttribute('aria-expanded')==='true')||(key==='ArrowRight'&&b.getAttribute('aria-expanded')==='false')))b.click();
  }
  if(b.closest('.tab')&&['ArrowLeft','ArrowRight'].includes(key)){e.preventDefault();const at=tabs.indexOf(selectedId);openFile(tabs[(at+(key==='ArrowRight'?1:-1)+tabs.length)%tabs.length]);$('.tab.active [data-file]').focus()}
  if(b.matches('.flow')&&['Enter',' '].includes(key)){e.preventDefault();b.click()}
  if(b.id==='fq'&&key==='Enter')findNext();
});
window.addEventListener('resize',()=>{if(innerWidth<=860&&body.dataset.mode==='split')setMode('read');renderPanel()});
for(const event of ['dragover','drop'])document.addEventListener(event,e=>{e.preventDefault();if(event==='drop'){openFile('handbook');toast('已用样例模拟拖放打开')}})
function init(){
  $('.global-search kbd').textContent=cmd+' K';
  if(chromeView){all('.desktop-new,.split-choice').forEach(b=>b.hidden=true);editor.readOnly=true;editor.setAttribute('aria-label','Markdown 只读源码')}
  $('#permissions').innerHTML='<strong>直接打开本地链接需要授权</strong><p>选择文件和拖放不受影响。开启「允许访问文件网址」后，返回此处检查。</p>'+btn('permission','查看授权步骤 '+icon.external);
  if(['popup','popup-ok','popup-dark','popup-revoke'].includes(scene))body.classList.add('popup');
  if(['night','popup-dark','mixed','dark-settings'].includes(scene))saved.shell='dark';
  if(scene==='night')saved.doc='midnight';
  if(['notes','compose','import'].includes(scene))item().comments=examples();
  if(['first','popup','welcome'].includes(scene))recents=[];
  if(['popup','welcome','popup-revoke'].includes(scene))blocked=true;
  if(scene==='popup-revoke'){$('#permissions strong').textContent='本地链接权限已关闭';$('#permissions p').textContent='选择文件和拖放仍可使用。';}
  if(scene==='typography'){
    item().text='# 文档渲染与资源检查\n\n版本 2.1 的 Release Notes 包含中英文混排、命令示例和本地资源。\n\n## 生成预览\n\n```sh\nnpm run build:chrome -- --mode production --output ./dist/preview/release-notes/zh-CN\n```\n\n## 交付物清单\n\n'+tableMD+'\n\n## 评审流程\n\n'+flowMD+'\n\n### 归档\n\n保留报告和源文件。';paper.classList.add('technical');
  }
  if(scene==='new')selectedId='new';
  if(['conflict','compare','dirty','save-fail'].includes(scene)){item().dirty=true;item().text=item().text.replace('已进入评审。','已进入评审。归档前请补充资源检查记录。');item().conflict=['conflict','compare'].includes(scene)}
  if(scene==='failure')item().text=item().text.replace('## 评审流程','![评审示意图](assets/review.png)\n\n## 评审流程');
  preview(saved);editor.value=item().text;if(selectedId==='new')tabs.push('new');render();setMode('read');
  if(body.classList.contains('popup')||['start','first','welcome','restore'].includes(scene))start();
  if(['split','find','compare','conflict','dirty','save-fail'].includes(scene))setMode('split');
  if(scene==='source'||scene==='new')setMode('source');
  if(['compare','conflict'].includes(scene)){conflict=true;banner()}
  if(scene==='save-fail')banner('无法写入原位置，编辑稿已保留。',btn('retry-save','重试')+btn('save-as','另存副本','outline-button'));
  if(scene==='restore')show('上次会话未完全恢复','<p>已恢复 2 份文档，以下内容需要处理。</p><div class="control"><span>交接清单.md<small>有一份未保存的本地草稿</small></span>'+btn('recover','查看草稿','link')+'</div><div class="control"><span>发布记录.md<small>原文件已移动或无法访问</small></span>'+btn('relocateFile','重新定位','link')+'</div>',primary('resume-session','继续阅读'));
  if(scene==='find'){find();$('#fq').value='评审';$('#replace').value='复核';findNext()}
  if(scene==='compose'){markedText='标题层级、内部链接和引用';editNote();$('#remark').value='请在交付前再检查一遍跨文档链接。'}
  if(scene==='import')acts['import-notes']();
  if(scene==='dirty')closeTab('handbook');
  if(scene==='pair'){prefs('theme',true);draft.themeMode='system';prefs('theme',true,true)}
  if(scene==='looks')prefs('theme',true);
  if(scene==='layout')prefs('reading',true);
  if(scene==='style'){prefs('theme',true);draft.doc='midnight';preview(draft);palette()}
  if(scene.startsWith('set-'))prefs(scene.slice(4));
  if(scene==='dark-settings')prefs('general');
  if(scene==='files'){nav('files');$('.file-list [data-file=long]').focus();$('.file-list [data-file=long]').classList.add('keyfocus')}
  if(scene==='outline')nav('outline');
  if(scene==='results')search('text','交接');
  if(scene==='none')search('file','季度总结');
  if(scene==='command')search('cmd','>');
  if(scene==='lookup')search();
  if(scene==='export')exportBox();
  if(scene==='word')exportBox('Word');
  if(scene==='html')exportBox('HTML');
  if(scene==='image')exportBox('PNG');
  if(scene==='ebook')exportBox('EPUB');
  if(scene==='progress')runTask('处理中',true);
  if(scene==='success')runTask('已完成');
  if(scene==='failure')runTask('失败');
  if(scene==='resource')issue();
  if(scene==='permission'){blocked=true;start()}
  if(['open','more','notes','focus','diagram','assets','table','compare','cache','permission'].includes(scene))acts[scene]();
  editor.placeholder='输入 Markdown 内容…';
  if(scene==='popup-ok'||scene==='popup-dark'){recents=['handbook','handover'];historyRows()}
}
init();
