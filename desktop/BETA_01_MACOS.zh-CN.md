# Beta 1 · Apple 芯片 Mac 本机试用

版本为 `0.1.0-beta.1`，使用 Electron `45.2.2`。ZIP 里是完整的 `docu.md Beta.app`，双击即可启动。

## 获取和打开

`dist/desktop/handoff/` 中的 `documd-0.1.0-beta.1-macos-arm64.zip` 是试用包。同目录的 `.zip.sha256` 可用于校验。

```sh
shasum -a 256 -c documd-0.1.0-beta.1-macos-arm64.zip.sha256
ditto -x -k documd-0.1.0-beta.1-macos-arm64.zip beta1
codesign --verify --deep --strict "beta1/docu.md Beta.app"
```

在 Finder 右键点击 `.md` 或 `.markdown`，通过「打开方式」选择解压后的 Beta 应用。需要把 Beta 设为该文件类型的默认应用时，在「显示简介 → 打开方式」选择 Beta，再点击「全部更改」。试用包使用本地临时签名，Apple Developer ID 签名、公证和下载后跨机首次启动留待公开分发验收。

## 用旧配置试用与回退

直接双击 Beta 应用时，应用使用默认目录 `~/Library/Application Support/documd-desktop`。本机 Alpha 39 试用入口所用的独立目录是 `~/Library/Application Support/documd-desktop-alpha39-trial`。

要用现有试用状态体验 Beta，先退出 Alpha 39，把应用状态 `desktop-state.json` 及存在的 `drafts/`、`annotations/` 复制到一个新目录。保留一份升级前备份，用另一份副本启动 Beta。Markdown 源文件独立于配置，必要时单独备份。

```sh
open -n "/实际位置/docu.md Beta.app" --args "--user-data-dir=/实际位置/Beta 试用配置副本"
```

回退时用升级前备份另建一个副本，并以相同的参数启动 [Alpha 39 应用](MACOS_ARM64_CANDIDATE.zh-CN.md)。需要保留的 Beta 编辑内容应先另存。

## 本机验收

2026-11-17 在 macOS 26.7.1 arm64 测试解压后的应用：

- 桌面全量回归 **228/228 通过**，含使用合成文档验证草稿、批注、设置、会话及 Alpha 39 → Beta 1 → Alpha 39。
- macOS Launch Services 冷启动打开 `.md`，随后在同一 Beta 实例打开 `.markdown`，并保留第一份文件的标签。系统默认文件关联保持原设置。
- 用本机 Alpha 39 试用配置快照的独立副本分别启动 Alpha、Beta 和回退后的 Alpha。三个会话均恢复原来的文档和活动标签，设置一致。Beta 副本中的外观改动仅写入该副本。原试用配置的应用记录、升级前备份及源文件均通过前后哈希核对。该快照没有草稿和批注，这两项由上面的合成文档回归覆盖。

日志位于 `test-results/desktop/` 的 `beta1-macos-regression.log`、`beta1-macos-association.log` 和 `beta1-macos-trial-profile.log`。

## 重建

在 Apple 芯片 Mac 上执行 `npm run package:desktop`，构建产物位于 `dist/desktop/packages/documd-desktop-darwin-arm64/documd-desktop.app`。也可按[构建手册](BUILD.zh-CN.md)使用本地缓存的 Electron ZIP。将打包好的应用复制为 `docu.md Beta.app`，再使用 `ditto -c -k --sequesterRsrc --keepParent` 归档。

## 公开分发准备

### 本机预检和 Apple 凭据

在仓库根目录运行离线预检。它验证现有试用 ZIP 的 SHA-256、签名、版本、架构和 Markdown 文件关联，并报告缺少的签名配置。

```sh
npm --prefix desktop run prepare:macos-release -- --check
```

正式签名需要 Apple Developer 团队的 **Developer ID Application** 证书及其私钥。把签名身份导入构建 Mac 的钥匙串，再从以下命令取得对应的 SHA-1 指纹。

```sh
security find-identity -v -p codesigning
```

在同一个 Apple Developer 团队下准备公证凭据。用 `notarytool` 的交互提示把凭据保存在钥匙串；Apple ID 登录方式使用应用专用密码。脚本读取证书指纹和钥匙串配置名称。

```sh
xcrun notarytool store-credentials "documd-notary"
```

初次检查时本机没有有效的代码签名身份。证书、私钥和可用的公证钥匙串配置就绪后，再执行下一节。[Apple Developer ID](https://developer.apple.com/developer-id/) · [Apple 公证配置](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)

### 生成候选包

在签名 Mac 上把示例值换成实际证书指纹和公证配置名称，然后显式执行 `--notarize`。该模式会把签名后的 ZIP 上传到 **Apple 公证服务**。

```sh
DOCUMD_MAC_SIGN_IDENTITY='<40 位 SHA-1 指纹>' \
DOCUMD_MAC_NOTARY_PROFILE='documd-notary' \
npm --prefix desktop run prepare:macos-release -- --notarize
```

脚本在副本上签名，启用 Hardened Runtime 和安全时间戳。Apple 返回 `Accepted` 后，脚本把票据附到 `.app`，重新生成 ZIP，并从最终 ZIP 解压复验签名、票据和系统分发策略。它会重新核对 `app.asar`，确保与试用包一致。

成功后，从 `dist/desktop/macos-release/0.1.0-beta.1/` 取得 `documd-0.1.0-beta.1-macos-arm64-notarized.zip`、对应的 `.sha256`、`verification.json` 和 `notary-log.json`。该目录的候选包待跨机验收，脚本本身不会触发 GitHub 发布。复核 Apple 日志里的警告。失败时保留终端指出的 `.notary-*` 工作目录；如已得到提交 ID，使用 `xcrun notarytool info <ID> --keychain-profile documd-notary` 查询原提交，避免把等待超时当成公证拒绝。[Apple 公证命令与错误日志](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)

### 在另一台 Apple 芯片 Mac 上验收

用有默认 Gatekeeper 设置、没有本项目开发环境的 Apple 芯片 Mac，最好使用新的 macOS 用户账户。通过受控的私有 HTTPS 地址用浏览器下载**最终公证 ZIP 和对应校验文件**，并保留下载产生的隔离标记。记录机型、macOS 版本和构建号、ZIP SHA-256、Apple 提交 ID、验收日期和通过情况。发布前应在拟声明的最低支持系统版本做同样的安装与首启检查。

| 检查项 | 通过标准 |
| --- | --- |
| 下载与校验 | 下载的 ZIP 通过 `shasum -a 256 -c documd-0.1.0-beta.1-macos-arm64-notarized.zip.sha256`，用 `xattr -p com.apple.quarantine <ZIP>` 确认下载隔离标记存在。 |
| 安装与 Gatekeeper 首启 | 用 Finder 解压，拖到「应用程序」，在应用从未运行过的账户上双击启动。应用能通过系统检查并显示 `0.1.0-beta.1`。记录系统提示及第二次启动结果。 |
| Markdown 文件关联 | 对 `.md`、`.markdown` 分别确认 Finder「打开方式」能找到 Beta，测试含中文和空格的文件名。将 Beta 设为默认后，分别测试应用已退出时和运行中的双击，确认复用同一应用实例及配置。 |
| 断网使用 | 在安装和首启通过后断网重启。打开本地 Markdown、渲染 Mermaid、分栏编辑并另存，检查 DOCX/PDF 输出能打开。 |
| macOS 集成 | 验证原生打开/保存对话框、中文输入法和 Retina 显示。 |
| 升级与回退 | 使用合成文档和 Alpha 39 的独立配置样本，核对设置、活动标签、草稿和批注。升级后从升级前备份副本启动 Alpha 39，确认源文件内容一致。 |

安装失败时保留原下载 ZIP、错误信息和校验结果。在支持的 macOS 上用 `syspolicy_check distribution <应用路径>` 辅助定位。首启验收以 Finder 正常打开的结果为准。[Apple 跨机分发测试指南](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution)

跨机通过后将结果附到同一 SHA-256 的发布候选包，并确认该包对应的源码记录，再决定是否发布 GitHub Prerelease。桌面端版本独立，建议用 `desktop-v0.1.0-beta.1` 作为后续预发布标签，避免触发现有 `v*` 多平台工作流。[现有发布工作流](../.github/workflows/release.yml)
