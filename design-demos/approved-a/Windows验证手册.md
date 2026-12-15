# docu.md Windows 验证手册

适用于 Windows 11 上的 Electron 桌面端和 Chrome 扩展。验证重点为键盘操作、Windows 讲述人、系统对比度主题，以及改版涉及的原有功能。请记录验证日期、Windows 版本和架构、Chrome 版本、应用版本、源码提交和是否包含未提交改动。以下用例等待实机填写结果。

## 准备同一版本

有现成构建时，使用完整的桌面应用目录和解压后的 Chrome 扩展目录。两个端都应来自本次改版的同一份源码。有源码时，在仓库根目录用 PowerShell 执行以下命令。打包目标以 Windows 上的 Node.js 架构为准。

```powershell
node -p "process.platform + ' ' + process.arch"
npm.cmd ci
npm.cmd --prefix desktop ci
npm.cmd run package:desktop
npm.cmd run build:chrome
```

桌面程序位于 `dist\desktop\packages\documd-desktop-win32-<架构>\documd-desktop.exe`。启动时可指定独立的测试数据目录。Chrome 使用单独的测试用户配置，在 `chrome://extensions` 打开开发者模式，选择「加载已解压的扩展程序」，并选中含 `manifest.json` 的 `dist\chrome`。 [桌面构建指南](../../desktop/BUILD.zh-CN.md) · [Chrome 加载说明](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)

## 准备测试文件

在 PowerShell 执行以下命令。文件 01 用于阅读、编辑、资源报错和导出。文件 02 用于标签、会话恢复和重新定位。`输出` 目录用于保存导出与备份。

```powershell
$documdTest = Join-Path $env:TEMP ("documd-win-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $documdTest | Out-Null
$docs = Join-Path $documdTest '本地工作区'
$output = Join-Path $documdTest '输出'
New-Item -ItemType Directory -Path $docs, $output | Out-Null
@'
# 键盘与读屏验证

## 阅读与导出

这段文字用于检查焦点、复制和批注。 [跳到资源](#本机资源)

| 项目 | 状态 |
| --- | --- |
| PDF 和 Word | 待检查 |

## 本机资源

这张图片用于核对报错和源码行号。

![缺失的流程图](./missing.png)

后续段落仍可阅读。
'@ | Set-Content (Join-Path $docs '01 阅读与导出.md') -Encoding UTF8
'# 会话恢复样例' | Set-Content (Join-Path $docs '02 会话样例.md') -Encoding UTF8
"测试文件夹：$documdTest"

$arch = node -p "process.arch"
$desktopExe = Join-Path (Get-Location) "dist\desktop\packages\documd-desktop-win32-$arch\documd-desktop.exe"
& $desktopExe "--user-data-dir=$documdTest\profile"
```

测试正常导出时，在桌面端另存文件 01 的副本，在副本中去掉缺失图片那一行，使用该副本继续导出。保留文件 01 用于检查两端的资源警告。

## 键盘操作

先在普通系统主题下测试。验证时只用键盘，从应用或扩展入口开始，依次试 `Tab`、`Shift+Tab`、`Enter`、`Space`、方向键和 `Esc`。重点观察焦点是否可见，是否落在当前可操作的界面。

| 编号 | 页面与操作 | 通过条件 |
| --- | --- | --- |
| K1 | 桌面端打开文件 01 和 02。用 `Ctrl+K` 查找，用方向键和 `Enter` 选择。进入文件标签后用左右方向键、`Home` 和 `End` 切换。 | 快捷键提示显示 `Ctrl`。当前标签、正文和键盘焦点同步。 |
| K2 | 桌面端按 `Ctrl+B` 打开文件导航，再用方向键、`Enter` 选择文件。打开后再按 `Esc` 退出。 | 文件导航默认收起，打开时焦点在抽屉内，退出后能继续操作原入口或正文。 |
| K3 | 桌面端用键盘进入分栏、源码、设置和导出。调整分栏宽度。轮流打开导出详情、恢复确认、资源报告并按 `Esc` 返回。 | 分隔条可用方向键调整。弹窗内能正向和反向巡回，关闭后能继续操作触发入口。资源定位后焦点在对应源码行。 |
| K4 | Chrome 打开扩展弹窗，用方向键、`Home` 和 `End` 在各页签间移动。用键盘打开设置中的清理确认，再按 `Esc`。 | 页签有可见焦点和选中状态。取消后返回触发按钮，清理未执行。 |
| K5 | Chrome 工作区从「工作区」或「查找文件」进入抽屉。展开目录，打开两个文件。切换文件、关闭当前标签，随后刷新。 | 抽屉可退出。文件标签操作后焦点仍在可用控件。刷新后文件导航收起。 |
| K6 | Chrome 进入有报错的文件 01。展开资源问题，激活「定位源码第…行」。在源码内搜索并切换匹配项。 | 源码仍为只读。焦点落到实际出错行，键盘可继续查找与退出。 |

## Windows 讲述人

打开「设置 → 辅助功能 → 讲述人」。若已启用快捷键，也可用 `Ctrl+Win+Enter` 启动。用 `Tab` 逐项听取控件名称，再用讲述人的浏览方式检查标题、正文和对话框。记录实际播报内容，尤其是名称缺失、状态漏报和焦点跳转。 [微软讲述人和辅助功能快捷键](https://support.microsoft.com/en-us/accessibility/windows/windows-keyboard-shortcuts-for-accessibility)

| 编号 | 页面与操作 | 通过条件 |
| --- | --- | --- |
| R1 | 桌面端从标签进入正文、编辑器和目录。切换阅读、分栏与源码。 | 读出当前文档名称、选中标签、模式状态、编辑区名称和目录标题。 |
| R2 | 桌面端打开恢复确认。阅读备份文件名和替换范围。退出后再从会话恢复列表选择一个文件。 | 读出弹窗名称和影响说明。逐条按钮带文件名，能分清重新定位和移出列表。 |
| R3 | Chrome 在弹窗和工作区切换。打开并关闭文件抽屉，再进入文件预览、导出详情和资源报告。 | 读出页签或导航状态、文件面板宽度、文档预览及导出格式。缺失资源的跳转按钮读出行号。 |
| R4 | 任一端打开导出或恢复确认，正向和反向巡回后关闭。触发一次资源错误。 | 弹窗背景控件未进入键盘巡回。关闭后焦点可见，错误原因和后续动作能被读到。 |

## 系统高对比度

在「设置 → 辅助功能 → 对比度主题」先应用一个深色对比度主题，再换一个浅色主题。在应用保持打开时切换一次，验证实时生效。测试后恢复到原来的系统主题。 [微软对比度主题设置说明](https://support.microsoft.com/en-us/accessibility/windows/change-color-contrast-in-windows)

| 编号 | 页面与操作 | 通过条件 |
| --- | --- | --- |
| H1 | 两端浏览阅读区、文件抽屉、标签、设置和导出详情。 | 文字、链接、图标、输入框边界和弹窗外框清晰可见。 |
| H2 | 键盘移动到已选与未选的标签、导出选项和文件。比较鼠标悬停、键盘焦点与当前选中。 | 聚焦与选中可以独立识别，禁用状态和危险操作仍有明确提示。 |
| H3 | Chrome 弹窗中操作开关，打开权限提示和清除确认。桌面端打开缺失资源报告与备份恢复确认。 | 开启与关闭状态可辨，提示、取消和确认可见。 |
| H4 | 将 Windows 显示缩放调到 `150%`，并缩窄窗口。 重复 H1 和 H2。 | 抽屉仍按需出现，按钮和状态可通过键盘访问，操作区没有被裁掉。 |

## 功能回归

| 编号 | 页面与操作 | 通过条件 |
| --- | --- | --- |
| F1 | 桌面端编辑一个副本，保存和另存。另建一个未保存草稿并重启。 | 保存、另存、草稿恢复和源文件保护符合预期。 |
| F2 | 桌面端打开文件 02，关闭应用后将它改名，重新启动并执行重新定位。Chrome 在打开文件 02 后改名并刷新工作区，选择改名后的文件。 | 桌面端保留其他恢复标签，Chrome 保留可用的工作区入口。替代文件可以打开，文件导航收起。 |
| F3 | 在独立桌面测试数据目录创建备份，修改一项设置，先取消一次恢复，再确认后重启。 | 取消保持当前测试设置。确认后恢复备份中的设置，并生成恢复前备份。 |
| F4 | 用桌面端打开正常副本并导出 PDF、Word 和 PNG。用 Chrome 保存原文件、导出 Word 或 HTML，并打开打印对话框。 | 成品可打开，名称和内容来自正确文档，取消时没有多写文件。 |
| F5 | Chrome 在扩展详情中分别检查文件网址授权关闭和开启时的行为。 | 关闭时说明清楚，文件与文件夹选择器可用。开启后能预览 `file://` 文档。 |

有源码时，可在 Windows 上补跑项目回归并保存日志。Chrome 用例从已安装 Chrome 或 Chrome for Testing 启动，按测试环境设置 `MV_CHROME_EXECUTABLE` 指向对应的 `chrome.exe`。

```powershell
npm.cmd run test:desktop
node --import tsx/esm --test --test-concurrency=1 test/suites/extension-e2e/index.js
```

## 记录结果

每条用例填写「通过」「失败」或「未测」。失败时记录端、用例编号、触发前焦点、具体按键、预期与实际结果。高对比问题附截图和主题名，读屏问题附实际播报文本及讲述人设置。文件名和界面证据优先用测试样例。

| 端与版本 | Windows 版本与架构 | 对比度主题和显示缩放 | 用例编号 | 结果及证据 |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |
