const path=require('node:path');
const fs=require('node:fs/promises');
const {fileURLToPath}=require('node:url');
const {within,contains,samePath}=require('./resource-policy.cjs');
const markdownExtension=/\.(md|markdown)$/i;
const scheme=/^[a-z][a-z\d+.-]*:/i;
const driveRoot=/^[a-z]:[\\/]/i;
const networkPath=/^[\\/]{2}/;
const controlCharacters=/[\u0000-\u001f\u007f]/;
// Only hand document and data formats to the OS. System shortcuts and programs are excluded.
const externalFileTypes=new Set([
  '.htm','.html','.pdf','.txt','.rtf','.log','.csv','.tsv','.json','.xml','.yaml','.yml',
  '.java','.sql','.c','.cpp','.h','.hpp','.cs','.go','.rs','.kt','.kts','.scala',
  '.doc','.docx','.odt','.xls','.xlsx','.ods','.ppt','.pptx','.odp',
  '.png','.jpg','.jpeg','.gif','.webp','.avif','.bmp','.ico','.svg','.tif','.tiff',
  '.zip','.rar','.7z','.tar','.gz','.bz2','.xz',
]);

function parseLink(href){
  if(typeof href!=='string'||!href||href.length>32768||href.includes('\0'))throw Error('无效的文档链接');
  if(/^[a-z][a-z\d+.-]*:|^[\\/]|\?/.test(href))throw Error('仅支持授权目录内的相对 Markdown 链接');
  const index=href.indexOf('#');
  const name=decodeURIComponent(index<0?href:href.slice(0,index));
  const anchor=decodeURIComponent(index<0?'':href.slice(index+1));
  if(name.includes('\0')||anchor.includes('\0')||anchor.length>1024||/^[a-z][a-z\d+.-]*:|^[\\/]/i.test(name))throw Error('无效的相对路径');
  if(name&&!markdownExtension.test(name))throw Error('当前链接仅支持 Markdown 文件');
  return {name,anchor};
}
async function resolveLink(document,href){
  const parsed=parseLink(href);
  if(!parsed.name)return {anchor:parsed.anchor,sameDocument:true};
  if(document.untitled)throw Error('请先保存未命名文档，再打开相对链接');
  const requested=path.resolve(document.directory,parsed.name.replace(/\\/g,path.sep));
  const source=await within(document.resourceRoot,requested);
  return {source,anchor:parsed.anchor};
}

async function resolveDocumentLink(document, href) {
  if (typeof href !== 'string' || !href || href.length > 32768 || controlCharacters.test(href)) {
    throw Error('无效的文档链接');
  }
  if (/^https?:\/\//i.test(href)) {
    const url = new URL(href);
    if (url.username || url.password) throw Error('无效的文档链接');
    return { url: url.href };
  }
  if (href.startsWith('#')) return resolveLink(document, href);

  const index = href.indexOf('#');
  const address = index < 0 ? href : href.slice(0, index);
  const anchor = index < 0 ? '' : decodeURIComponent(href.slice(index + 1));
  if (address.includes('?') || controlCharacters.test(anchor) || anchor.length > 1024) {
    throw Error('无效的文档链接');
  }
  let filename;
  if (/^file:\/\//i.test(address)) {
    const url = new URL(address);
    if (url.host) throw Error('不支持网络路径或此链接协议');
    filename = fileURLToPath(url);
  } else {
    filename = decodeURIComponent(address);
    if (process.platform === 'win32' && /^\/[a-z]:\//i.test(filename)) filename = filename.slice(1);
  }
  const windowsPath = process.platform === 'win32' && driveRoot.test(filename);
  if (networkPath.test(filename) || (scheme.test(filename) && !windowsPath)) throw Error('不支持网络路径或此链接协议');
  // Some exported links append an editor line number to a Windows filename.
  filename = filename.replace(/(\.(?:java|sql|json|txt)):[1-9]\d*$/i, '$1');
  if (controlCharacters.test(filename) || (process.platform === 'win32' && filename.slice(windowsPath ? 2 : 0).includes(':'))) {
    throw Error('无效的文档链接');
  }
  if (process.platform === 'win32' && /^[\\/]/.test(filename)) throw Error('无效的文档链接');
  const local = filename.replace(/\\/g, path.sep);
  if (!path.isAbsolute(local) && document.untitled) throw Error('请先保存未命名文档，再打开相对链接');
  const requested = path.isAbsolute(local) ? path.resolve(local) : path.resolve(document.directory, local);
  const source = await fs.realpath(requested);
  if (networkPath.test(source)) throw Error('不支持网络路径或此链接协议');
  const stat = await fs.stat(source);
  if (stat.isFile() && markdownExtension.test(source)) {
    if (document.untitled) throw Error('请先保存未命名文档，再打开相对链接');
    return { source: await within(document.resourceRoot, requested), anchor };
  }
  if (stat.isDirectory() ? /\.(app|bundle|action|workflow|plugin|kext)$/i.test(source) :
    !stat.isFile() || !externalFileTypes.has(path.extname(source).toLowerCase())) {
    throw Error('此文件类型暂不支持通过链接打开');
  }
  const inScope = document.resourceRoot && contains(document.resourceRoot, source);
  if (inScope) await within(document.resourceRoot, requested);
  return { externalPath: source, confirm: !inScope };
}

async function findSummary(document) {
  for (let directory = document.directory; contains(document.resourceRoot, directory); directory = path.dirname(directory)) {
    try {
      return { directory, source: await within(document.resourceRoot, path.join(directory, 'SUMMARY.md')) };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (samePath(directory, document.resourceRoot)) break;
  }
  return null;
}

module.exports={parseLink,resolveLink,resolveDocumentLink,findSummary};
