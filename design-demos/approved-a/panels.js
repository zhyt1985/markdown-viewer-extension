const field=(key,title,values,hint='')=>`<label class="control"><span>${title}${hint?'<small>'+hint+'</small>':''}</span><select data-pref="${key}">${Object.entries(Array.isArray(values)?Object.fromEntries(values.map(x=>[x,x])):values).map(([v,t])=>`<option value="${v}" ${String(draft[key])===v?'selected':''}>${t}</option>`).join('')}</select></label>`;
const check=(key,title,hint)=>`<label class="control"><span>${title}<small>${hint}</small></span><input type="checkbox" role="switch" data-pref="${key}" ${draft[key]?'checked':''}></label>`;
const footer=()=>btn('reset','恢复本组默认','left link')+btn('close','取消')+primary('apply','应用');
const groups={general:['常规','settings'],theme:['文档主题','book'],reading:['阅读排版','type'],graph:['图表样式','panel'],edit:['编辑与保存','save'],files:['文件与历史','folder'],output:['导出偏好','download'],data:['数据与缓存','clock'],keys:['快捷键','keyboard'],about:['关于','check']};
const prefsByGroup={general:['shell','density','restore'],reading:['size','width','spacing','scale','font','latin','mono'],graph:['graph'],theme:['doc','themeMode','lightDoc','darkDoc'],edit:['autosave','fontSize','sync','lines'],files:['history','watch'],output:['format','paper','margin']};
const formats=chromeView?['PDF','Word','HTML','EPUB']:['PDF','Word','HTML','PNG'];
function palette(){
  const q=($('#tq')?.value||'').trim().toLowerCase();
  const list=Object.entries(themes).filter(([k,t])=>q?(t.name+t.en+k).toLowerCase().includes(q):category==='全部'||(category==='推荐'?['default','academic','business','technical','palatino','midnight'].includes(k):t.group===category));
  $('#tiles').innerHTML=list.map(([k,t])=>`<button data-theme="${k}" aria-pressed="${k===draft.doc}" title="${t.name} · ${t.group}"><span class="sample" style="background:${t.bg};color:${t.ink};font-family:${esc(t.font)},PingFang SC,sans-serif"><strong>文档 Aa</strong><i></i><i></i></span><b>${t.name}</b><small>${t.group}</small>${draft.doc===k?icon.check:''}</button>`).join('')||'<p>没有匹配的主题，请更换关键词。</p>';
}
function content(g){
  const docList=dark=>Object.fromEntries(Object.entries(themes).filter(([,t])=>t.dark===dark).map(([k,t])=>[k,t.name]));
  const help=t=>'<p class="help">'+t+'</p>';
  switch(g){
    case 'general':return help('控制工具栏、菜单和面板。文档颜色由文档主题决定。')+field('shell','应用外观',{light:'浅色',dark:'深色',system:'跟随系统'})+field('density','界面密度',['标准','紧凑'])+(!chromeView?check('restore','启动时恢复上次会话','恢复已打开的标签与阅读位置。'):'')+'<div class="control"><span>界面语言<small>当前原型使用简体中文。</small></span><span>简体中文</span></div>';
    case 'reading':return help('仅改变屏幕上的阅读体验，不影响导出。')+field('size','正文字号',{'14':'14 px','16':'16 px','18':'18 px','20':'20 px','22':'22 px'})+field('spacing','行高',['1.5','1.72','1.85','2'])+field('width','正文宽度',{'620':'窄 · 620 px','760':'标准 · 760 px','960':'宽 · 960 px'})+field('scale','阅读缩放',{'90':'90%','100':'100%','110':'110%','125':'125%','150':'150%'})+field('font','中文字体',{'system':'跟随主题','PingFang SC':'苹方','Songti SC':'宋体','Kaiti SC':'楷体'})+field('latin','西文字体',['system-ui','Georgia','Arial'])+field('mono','代码字体',['Menlo','Monaco','Courier New']);
    case 'theme':return help('用于当前文档的试览，也作为导出样式。')+field('themeMode','主题模式',{fixed:'固定主题',system:'跟随系统'})+(draft.themeMode==='fixed'?'<div class="theme-search"><input type="search" id="tq" placeholder="搜索 34 套主题" aria-label="搜索主题"><select id="category" aria-label="筛选主题">'+['推荐','全部',...new Set(Object.values(themes).map(t=>t.group))].map(x=>'<option '+(x===category?'selected':'')+'>'+x+'</option>').join('')+'</select></div><div id="tiles"></div>':field('lightDoc','浅色环境',docList(false))+field('darkDoc','深色环境',docList(true))+'<p class="callout">当前预览使用'+themes[currentTheme(draft)].name+'。系统外观变化后会自动切换。</p>');
    case 'graph':return help('图表颜色独立于应用外观。下方示例使用 Mermaid 流程图。')+field('graph','图表配色',{blue:'清晰蓝',green:'松石绿',gray:'印刷灰'})+'<div class="graph-preview">'+diagram.replace('data-action="diagram"','')+'</div>';
    case 'edit':return help('源码编辑与磁盘保存分开处理。')+field('fontSize','源码字号',{'13':'13 px','14':'14 px','16':'16 px','18':'18 px'})+check('lines','显示行号','在源码区左侧显示。')+check('sync','分栏滚动同步','从源码定位对应的预览位置。')+check('autosave','自动暂存草稿','保留本机草稿，仍需手动保存源文件。');
    case 'files':return help('这些选项只作用于本机。')+check('history','记住最近打开的文档','关闭后不再添加新记录。')+(!chromeView?check('watch','自动刷新未修改的文档','发现外部修改时保留正在编辑的草稿。'):'<div class="control"><span>本地链接权限<small>文件选择和拖放无需额外授权。</small></span>'+btn('permission','查看授权说明','link')+'</div>')+'<div class="control"><span>最近记录<small>不会删除源文件。</small></span>'+btn('clear','清空记录','danger')+'</div>';
    case 'output':return help('作为下次打开导出窗口时的默认值。')+field('format','优先格式',formats)+(chromeView?'<p class="callout">PDF 的纸张和边距在浏览器打印窗口中设置。</p>':field('paper','PDF 纸张',['A4','A5','Letter'])+field('margin','PDF 页边距',['标准','窄','宽']))+'<div class="control"><span>生效主题</span><b>'+themes[currentTheme(draft)].name+'</b></div>';
    case 'keys':return help('快捷键随操作系统显示。')+[['查找文件或命令','K'],['打开文件','O'],['查找当前文档','F'],...(!chromeView?[['保存源文件','S'],['新建文档','N']]:[]),['关闭浮层或退出专注','Esc']].map(([name,k])=>'<div class="control">'+name+'<kbd>'+(k==='Esc'?'':cmd+' ')+k+'</kbd></div>').join('');
    case 'data':return help('缓存可重新生成，清理后首次打开文档可能稍慢。')+'<div class="control"><span>预览缓存<small>包括已渲染的图表和文档预览。</small></span>'+btn('cache','清理缓存','outline-button')+'</div>'+(chromeView?'':'<div class="control"><span>备份个人数据<small>包含外观偏好、批注和阅读位置。</small></span>'+btn('backup','创建备份','outline-button')+'</div><div class="control"><span>从备份恢复<small>先核对内容，再确认恢复。</small></span>'+btn('restore-data','选择备份','outline-button')+'</div>');
    case 'about':return '<div class="about"><img alt="" src="'+$('.brand img').src+'"><h2>docu.md</h2><p>'+(chromeView?'Chrome 扩展　6.0.0':'桌面版　0.1.0-beta.1')+'</p><p>本地阅读、校对和导出 Markdown 文档。</p></div>';
  }
}
function prefs(g='general',quick=false,keep=false){
  if(!keep){close();draft={...saved};category='推荐'}
  activeGroup=g;
  const links=Object.entries(groups).filter(([k])=>quick?['reading','theme','general','graph'].includes(k):!(chromeView&&k==='edit')).map(([k,[label,ic]])=>btn('group',(quick?'':icon[ic])+(quick&&k==='general'?'应用外观':label),'','data-key="'+k+'" aria-pressed="'+(g===k)+'"')).join('');
  const html=quick?'<nav class="quick">'+links+'</nav><section id="prefs">'+content(g)+'</section>':'<div class="pref-layout"><nav class="pref-nav">'+links+'</nav><section id="prefs"><h2>'+groups[g][0]+'</h2>'+content(g)+'</section></div>';
  show(quick?'外观':'设置',html,['keys','about','data'].includes(g)?primary('close','完成'):footer(),quick?'side-dialog quick-view':'settings');
  if($('#tiles'))palette();preview(draft);
}
function search(scope='file',term=''){
  close();searchScope=scope;
  show('快速查找','<input type="search" id="query" aria-label="查找文件或命令" autofocus placeholder="输入关键词，或用 > 查找命令" value="'+esc(term)+'"><nav class="quick">'+[['file','文件名'],['text','正文'],['recent','最近打开'],['cmd','命令']].map(([k,t])=>btn('scope',t,'','data-key="'+k+'" aria-pressed="'+(scope===k)+'"')).join('')+'</nav><div id="hits"></div>','<small class="left">↑ ↓ 选择　 Enter 打开　 Esc 取消</small>','searchbox');hits();
}
function hits(){
  const q=$('#query').value.trim().toLowerCase(),scope=q.startsWith('>')?'cmd':searchScope;
  all('[data-action=scope]').forEach(b=>b.setAttribute('aria-pressed',scope===b.dataset.key));
  let html='';
  if(scope==='cmd')html=[['appearance','调整文档外观'],['export','导出当前文档'],['files','浏览工作区'],['settings','打开设置'],['focus','切换专注阅读']].filter(([,t])=>t.includes(q.replace(/^>\s*/,''))).map(([a,t])=>btn(a,t,'file-row')).join('');
  else for(const id of scope==='recent'?recents:['handbook','handover','history','long']){
    const n=notes[id];
    if(scope==='text'&&q){
      const lines=n.text.split('\n'),i=lines.findIndex(l=>l.toLowerCase().includes(q));if(i>=0)html+=row(id,'第 '+(i+1)+' 行　'+lines[i].replace(/^#+ /,'')).replace('data-file','data-hit="'+i+'" data-file');
    }else if(n.file.toLowerCase().includes(q))html+=row(id);
  }
  $('#hits').innerHTML='<div class="panel-caption">'+(scope==='cmd'?'可用命令':scope==='recent'?'最近打开':'当前工作区 / 产品文档')+'</div>'+(html||'<div class="no-results"><b>没有找到匹配项</b><p>试试较短的关键词，或切换搜索范围。</p>'+btn('reset-search','清除关键词','outline-button')+'</div>');
}
const colors=['#ffdf79','#9bc8ff','#95e3bd','#f7b5ca'];
function notesPanel(){
  return '<div class="between">'+btn('add-note',icon.plus+' 添加批注','link')+btn('manage-notes','管理','link')+'</div>'+comments.map((c,i)=>`<section class="comment"><small>${c.lost?'待重新定位':'发布前检查　·　'+(i+1)}</small><button data-action="locate" data-i="${i}" class="quote" style="--mark:${c.color}">${esc(c.quote)}</button><p>${esc(c.note)}</p><div class="between">${btn(c.lost?'relocate':'edit-note',c.lost?'重新定位':'编辑','link','data-i="'+i+'"')}${btn('delete-note','删除','danger','data-i="'+i+'"')}</div></section>`).join('')+(!comments.length?'<p class="help">选中正文中的文字，为它添加标记或备注。</p>':'');
}
let editIndex=-1,markColor=colors[0];
function editNote(i=-1){
  editIndex=i;const c=comments[i];markColor=c?.color||colors[0];
  show(i<0?'添加批注':'编辑批注','<blockquote>'+esc(c?.quote||markedText||item().intro)+'</blockquote><div class="between"><div class="colors">'+colors.map((v,j)=>btn('color','<i style="background:'+v+'"></i>','','data-v="'+v+'" aria-label="'+['黄色','蓝色','绿色','粉色'][j]+'" aria-pressed="'+(v===markColor)+'"')).join('')+'</div><select id="mark-style" aria-label="标记样式">'+['背景','下划线','波浪线','边框'].map(v=>'<option '+(c?.kind===v?'selected':'')+'>'+v+'</option>').join('')+'</select></div><textarea id="remark" autofocus placeholder="写下需要复核的内容…" aria-label="批注内容">'+esc(c?.note||'')+'</textarea>',btn('close','取消')+primary('save-note','保存批注'));
}
function revealNotes(){paintMarks();if(innerWidth>1170&&body.dataset.mode==='read'&&!body.classList.contains('focus')){close();panel='notes';body.classList.remove('outline-closed');renderPanel()}else nav('notes')}
let format='PDF',pageNumber=1,exportPaper,exportMargin;
const extensions={PDF:'pdf',Word:'docx',HTML:'html',PNG:'png',EPUB:'epub'};
function exportBox(f=saved.format,keep=false){
  if(!keep){close();pageNumber=1;exportPaper=saved.paper;exportMargin=saved.margin}
  format=f;
  const pdf=f==='PDF',print=chromeView&&pdf;
  const opt=(title,values,id)=>'<label class="control">'+title+'<select id="'+id+'">'+values.map(v=>'<option>'+v+'</option>').join('')+'</select></label>';
  const tabbar='<nav class="quick formats">'+formats.map(k=>btn('format',k,'','aria-pressed="'+(k===f)+'" data-key="'+k+'"')).join('')+'</nav>';
  const info='<div class="export-meta"><strong>'+esc(item().file.replace(/\.md$/i,''))+'.'+extensions[f]+'</strong><small>文档主题　'+themes[currentTheme(saved)].name+(item().dirty?'　含未保存的编辑':'')+'</small></div>';
  let options=print?'<p class="callout">将打开浏览器打印窗口。请在目标打印机中选择「另存为 PDF」，再检查纸张、边距和背景。</p>':pdf?opt('纸张',['A4','A5','Letter'],'pageSize')+opt('页边距',['标准','窄','宽'],'pageMargin'):f==='Word'?opt('公式',['可编辑公式','以图片保留'],'math')+opt('表格',['按页面适配','保留原宽度'],'table')+'<p>生成可继续编辑的 .docx 文档。</p>':f==='PNG'?opt('清晰度',['2× 高清','1× 标准','3× 超清'],'resolution')+'<p>将当前文档输出为长图。</p>':f==='HTML'?'<p class="callout">将图片和样式嵌入一个 HTML 文件，便于离线分享。</p>':'<p class="callout">以文档标题生成电子书目录，导出为 EPUB。</p>';
  show('导出当前文档','<div class="export-layout"><div>'+tabbar+info+options+'</div>'+(pdf&&!print?'<div class="proof"><div id="sheet"></div><div class="between">'+btn('prev','上一页')+'<small id="pages"></small>'+btn('next','下一页')+'</div></div>':'')+'</div>',btn('close','取消')+primary('finish',print?'打开打印窗口':'导出 '+f),pdf&&!print?'pdf':'');
  if($('#sheet')){$('#pageSize').value=exportPaper;$('#pageMargin').value=exportMargin;proof()}
}
function proof(){
  $('#sheet').innerHTML=pageNumber===1?'<h2>'+esc(item().title)+'</h2><p>'+esc(item().intro)+'</p><h3>'+esc(item().sections[0][0])+'</h3><p>'+esc(item().sections[0][1])+'</p>'+($('.table-scroll')?.outerHTML||''):'<h2>评审流程</h2>'+diagram+'<h3>导出与归档</h3><p>选择目标格式，核对正文主题、分页和表格宽度。</p>';
  $('#sheet').style.padding={窄:'14px',标准:'24px',宽:'34px'}[exportMargin];$('#sheet').style.aspectRatio=exportPaper==='Letter'?'8.5/11':'1/1.414';$('#pages').textContent=pageNumber+' / 2';$('[data-action=prev]').disabled=pageNumber===1;$('[data-action=next]').disabled=pageNumber===2;
}
function taskBox(){
  const failed=task.state==='失败',busy=task.state==='处理中',ok=task.state==='已完成';
  show('导出任务','<div class="between"><strong>'+esc(task.file)+'</strong><b class="'+(failed?'danger':'')+'">'+task.state+'</b></div>'+(busy?'<progress max="100" value="62"></progress><p>已检查资源，正在生成文档…</p>':failed?'<div class="warning"><b>未找到本地图片</b><p>第 15 行引用的 assets/review.png 无法读取。已保留原文档，未生成不完整的文件。</p></div>':ok?'<p class="callout">已保存到「下载 / '+esc(task.file)+'」</p>':'<p>已停止生成，未写入文件。</p>'),busy?btn('cancel-task','取消任务')+primary('close','后台继续'):failed?btn('locate-error','定位源码')+primary('retry','重新导出'):ok?btn('close','关闭')+primary('reveal','在文件夹中显示'):btn('close','关闭')+primary('retry','重试'),'tasks');
}
function runTask(state='处理中',hold=false){
  clearTimeout(taskTimer);task={state,file:item().file.replace(/\.md$/,'')+'.'+extensions[format]};$('.task-link').hidden=false;taskBox();
  if(state==='处理中'&&!hold)taskTimer=setTimeout(()=>{task.state='已完成';if(modal.open&&modal.classList.contains('tasks'))taskBox();else toast('样例导出完成',btn('tasks','查看任务','link'))},2100)
}
