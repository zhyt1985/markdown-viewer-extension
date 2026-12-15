import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  if (!args[index + 1] || args[index + 1].startsWith('--')) throw Error(`Missing ${name}`);
  return args[index + 1];
}
if (process.platform !== 'win32') throw Error('Build this installer on Windows');
const source = path.resolve(option('--app-dir', path.join(root, 'dist/desktop/packages/documd-desktop-win32-x64')));
const output = path.resolve(option('--out-dir', path.join(root, 'dist/desktop/packages/windows-installer')));
const configuredCompiler = option('--makensis', process.env.DOCUMD_MAKENSIS);
const searchPath = (process.env.PATH || '').split(path.delimiter).map(dir => dir.trim().replace(/^"|"$/g, '')).filter(path.isAbsolute);

async function firstFile(candidates) {
  for (const candidate of candidates) {
    const stat = await fs.stat(candidate).catch(error => {
      if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code)) return undefined;
      throw error;
    });
    if (stat?.isFile()) return candidate;
  }
}

async function findCompiler() {
  if (configuredCompiler) {
    const executable = path.extname(configuredCompiler) ? configuredCompiler : `${configuredCompiler}.exe`;
    const candidates = [path.resolve(executable)];
    if (path.basename(executable) === executable) {
      candidates.push(...searchPath.map(dir => path.join(dir, executable)));
    }
    return firstFile(candidates);
  }
  const programFiles = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.ProgramW6432].filter(Boolean);
  const installed = await firstFile([
    ...searchPath.map(dir => path.join(dir, 'makensis.exe')),
    ...new Set(programFiles.map(dir => path.join(dir, 'NSIS', 'makensis.exe'))),
  ]);
  if (installed) return installed;
  const portable = await Array.fromAsync(fs.glob('test-results/desktop/windows-installer-*/tools/nsis-*/Bin/makensis.exe', { cwd: root }));
  portable.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  return firstFile(portable.map(file => path.join(root, file)));
}

const compiler = await findCompiler();
if (!compiler) {
  console.error(configuredCompiler ? `找不到指定的 NSIS 编译器 ${configuredCompiler}` : '找不到 NSIS 编译器 makensis.exe。');
  console.error('请安装 NSIS，或通过 DOCUMD_MAKENSIS 或 --makensis 指定已有的 makensis.exe。');
  process.exit(1);
}
const version = spawnSync(compiler, ['/VERSION'], { encoding: 'utf8' });
if (version.error || version.status !== 0) {
  console.error(`无法运行 NSIS 编译器 ${compiler}`);
  console.error(version.error?.message || version.stderr?.trim() || `退出码 ${version.status}`);
  process.exit(1);
}
console.log(`NSIS ${version.stdout.trim()} · ${compiler}`);

if (args.includes('--build-app')) {
  for (const file of ['desktop/build.js', 'desktop/package.js']) {
    const build = spawnSync(process.execPath, [file], { cwd: root, stdio: 'inherit' });
    if (build.error) throw build.error;
    if (build.status !== 0) process.exit(build.status ?? 1);
  }
}

const manifest = JSON.parse(await fs.readFile(path.join(root, 'desktop/app-manifest.json'), 'utf8'));
const archive = path.join(source, 'resources/app.asar');
await fs.access(path.join(source, `${manifest.name}.exe`));
const archiveHash = createHash('sha256').update(await fs.readFile(archive)).digest('hex');
const files = [], directories = [];
async function walk(directory, prefix = '') {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) { directories.push(relative); await walk(path.join(directory, entry.name), relative); }
    else if (entry.isFile()) files.push(relative);
    else throw Error(`Unsupported payload entry: ${relative}`);
  }
}
await walk(source);
// Escape NSIS strings, including literal dollar signs in selected paths.
const q = value => String(value).replaceAll('$', '$$').replaceAll('"', '$\\"').replaceAll('\n', '$\\n').replaceAll('\r', '');
const destination = path.join(output, `documd-${manifest.version}-windows-x64-setup.exe`);
const uninstallKey = `Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${manifest.appId}`;
const icon = path.join(root, 'icons/icon.ico');
const numericVersion = /^([0-9]+)\.([0-9]+)\.([0-9]+)-(?:alpha|beta)\.([0-9]+)$/.exec(manifest.version)?.slice(1).join('.');
if (!numericVersion) throw Error('Unsupported installer version');
const script = `Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "${q(manifest.productName)} ${q(manifest.version)}"
OutFile "${q(destination)}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\\Programs\\${manifest.name}"
InstallDirRegKey HKCU "${uninstallKey}" "InstallLocation"
SetCompressor zlib
VIProductVersion "${numericVersion}"
VIAddVersionKey "ProductName" "${q(manifest.productName)}"
VIAddVersionKey "FileDescription" "docu.md Desktop Windows x64 Setup"
VIAddVersionKey "FileVersion" "${q(manifest.version)}"
VIAddVersionKey "LegalCopyright" "Markdown Viewer Team"
!define MUI_ABORTWARNING
!define MUI_ICON "${q(icon)}"
!define MUI_UNICON "${q(icon)}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"
Function .onInit
  \${IfNot} \${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "This package requires 64-bit Windows."
    Abort
  \${EndIf}
  SetShellVarContext current
  SetRegView 64
FunctionEnd
Section "docu.md Desktop (required)"
  SectionIn RO
  SetOutPath "$INSTDIR"
  File /r "${q(source)}\\*"
  IfErrors 0 +3
  MessageBox MB_OK|MB_ICONSTOP "Could not copy application files. Close docu.md Desktop and try again."
  Abort
  WriteUninstaller "$INSTDIR\\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\\docu.md Desktop"
  CreateShortcut "$SMPROGRAMS\\docu.md Desktop\\docu.md Desktop.lnk" "$INSTDIR\\${manifest.name}.exe"
  CreateShortcut "$SMPROGRAMS\\docu.md Desktop\\Uninstall.lnk" "$INSTDIR\\Uninstall.exe"
  WriteRegStr HKCU "${uninstallKey}" "DisplayName" "${q(manifest.productName)}"
  WriteRegStr HKCU "${uninstallKey}" "DisplayVersion" "${q(manifest.version)}"
  WriteRegStr HKCU "${uninstallKey}" "Publisher" "Markdown Viewer Team"
  WriteRegStr HKCU "${uninstallKey}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${uninstallKey}" "DisplayIcon" "$INSTDIR\\${manifest.name}.exe"
  WriteRegStr HKCU "${uninstallKey}" "UninstallString" '$\\"$INSTDIR\\Uninstall.exe$\\"'
  WriteRegDWORD HKCU "${uninstallKey}" "NoModify" 1
  WriteRegDWORD HKCU "${uninstallKey}" "NoRepair" 1
SectionEnd
Section /o "Desktop shortcut"
  CreateShortcut "$DESKTOP\\docu.md Desktop.lnk" "$INSTDIR\\${manifest.name}.exe"
SectionEnd
Function un.onInit
  SetShellVarContext current
  SetRegView 64
FunctionEnd
Section "Uninstall"
  ClearErrors
${files.map(file => `  Delete "$INSTDIR\\${q(file)}"`).join('\n')}
  IfErrors failed
  Delete "$DESKTOP\\docu.md Desktop.lnk"
  Delete "$SMPROGRAMS\\docu.md Desktop\\docu.md Desktop.lnk"
  Delete "$SMPROGRAMS\\docu.md Desktop\\Uninstall.lnk"
  RMDir "$SMPROGRAMS\\docu.md Desktop"
  DeleteRegKey HKCU "${uninstallKey}"
  Delete "$INSTDIR\\Uninstall.exe"
${directories.sort((a, b) => b.length - a.length).map(dir => `  RMDir "$INSTDIR\\${q(dir)}"`).join('\n')}
  RMDir "$INSTDIR"
  Goto done
failed:
  MessageBox MB_OK|MB_ICONEXCLAMATION "Close docu.md Desktop and run uninstall again."
  SetErrorLevel 1
done:
SectionEnd
`;
await fs.mkdir(output, { recursive: true });
const scriptPath = path.join(output, 'installer.nsi');
await fs.writeFile(scriptPath, '\ufeff' + script);
const result = spawnSync(compiler, ['/V3', scriptPath], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) throw Error(`makensis exited ${result.status}`);
const digest = createHash('sha256').update(await fs.readFile(destination)).digest('hex');
await fs.writeFile(destination + '.sha256', `${digest}  ${path.basename(destination)}\n`);
function gitOutput(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : null;
}
const sourceStatus = gitOutput(['status', '--porcelain', '--untracked-files=normal']);
await fs.writeFile(destination + '.json', JSON.stringify({ version: manifest.version, platform: 'win32', arch: 'x64',
  source, appArchiveSha256: archiveHash, payloadFiles: files.length, sha256: digest,
  sourceCommit: gitOutput(['rev-parse', 'HEAD']), sourceDirty: sourceStatus === null ? null : Boolean(sourceStatus),
}, null, 2) + '\n');
console.log(`Installer: ${destination}\nSHA-256: ${digest}\nPayload: ${files.length} files; app.asar ${archiveHash}`);
