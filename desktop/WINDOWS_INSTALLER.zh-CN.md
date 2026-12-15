# Windows x64 安装包

2026-11-20 的 Mermaid 安装包沿用 `0.1.0-alpha.39`，包含多配色、经典／手绘／Neo 画法、试览和导出快照。负载从包含 Mermaid 改动的工作区生成，构建清单记录基准提交 `a1e238b` 和工作区状态。

安装 EXE 大小为 **169,790,643 字节**，SHA-256 为 `96dc5acb31057559a1ed0043cdfc162d5d014df9bcd918ddb4f1e14334781718`。解包后的 **73 个应用文件**均与便携目录的同名文件逐一通过 SHA-256 核对，`app.asar` 的 SHA-256 为 `94037fed96f4399460ec73fb9e3c7e5cf15bbcb08ab8a215dc3db9f52a8d92a1`。验收从解包后的应用启动，解包和回归日志位于 `test-results/mermaid-packages-20261120/`。

## 手动安装

1. 保存文档，正常退出所有已打开的 docu.md Desktop 窗口。
2. 运行 `dist/desktop/packages/windows-installer-mermaid-20261120/documd-0.1.0-alpha.39-windows-x64-setup.exe`。
3. 默认安装到 `%LOCALAPPDATA%\Programs\documd-desktop`，可选择其他应用专用目录。无需管理员权限，可勾选桌面快捷方式。
4. 完成后从开始菜单的 `docu.md Desktop` 启动，或运行安装目录中的 `documd-desktop.exe`。

安装器不会更改 `.md` 默认应用。现有设置、草稿及批注继续使用 `%APPDATA%\documd-desktop`。卸载入口在 Windows「设置 → 应用 → 已安装的应用」和开始菜单中；卸载只删除安装器登记的应用文件，保留用户数据及安装目录中额外加入的文件。

该本地安装包没有代码签名，Windows 可能显示未知发布者提示。包旁的 `.sha256` 用于核对文件完整性，`.json` 记录负载归档哈希和构建来源。

## 重新生成

在 Windows x64 的项目根目录运行以下命令。脚本先检查 NSIS 编译器，再构建桌面应用、生成便携目录和安装程序。

```powershell
npm run package:windows-installer
```

脚本优先使用 `--makensis` 或 `DOCUMD_MAKENSIS` 指定的编译器。未指定时，会依次查找 `PATH`、Windows 的常见 NSIS 安装目录和仓库打包记录中保留的便携编译器。如果没有找到，可安装 [NSIS](https://nsis.sourceforge.io/Download) 或用下面的命令指定已有的编译器。

```powershell
npm run package:windows-installer -- --makensis 'D:\tools\nsis-3.11\Bin\makensis.exe'
```

如果便携目录已经生成，可直接从现有文件编译安装程序。

```powershell
node desktop/scripts/package-windows-installer.js --makensis 'D:\tools\nsis-3.11\Bin\makensis.exe'
```

可用 `--app-dir` 指定已验收的便携目录，`--out-dir` 指定产物目录；也可用环境变量 `DOCUMD_MAKENSIS` 指定编译器。默认产物在 `dist/desktop/packages/windows-installer/`，同时输出 NSIS 脚本、SHA-256 和构建清单。不要仅以版本号判断包是否相同，应核对 `app.asar` 的 SHA-256。

## 2026-11-18 构建记录

早期同版本安装包基于 `ffcc0c6`，当时的便携应用通过 228 项打包回归。安装 EXE 的 SHA-256 为 `ff3ecafc800fbcd4118a72e03c52ed1f1a86685fcd8979a765f5e148310208c9`，构建与解包日志位于 `test-results/desktop/windows-installer-20261118/`。应用验收范围见 [性能与回退记录](WINDOWS_X64_PERFORMANCE_ROLLBACK.zh-CN.md)。
