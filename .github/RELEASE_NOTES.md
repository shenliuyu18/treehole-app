<!--
  Release 说明格式标准 v1，详见 docs/release-notes-standard.md。
  app 更新弹窗按此解析：标记行 + 「## vX.Y.Z 更新」标题 + 逐行「- 」条目。
  发版时只替换下面更新段的版本号与条目，不要删标记行，不要留旧版本更新段。
-->
# 亦可赛艇第三方客户端

Android / iOS / Windows / macOS 版本。桌面端本版首次发布。

<!-- treehole:changelog v1 -->
## v1.0.9 更新

- 桌面端首次发布：Windows（NSIS 安装包，未签名，SmartScreen 提示时选「仍要运行」）与 macOS（Universal DMG，未公证，首次打开请右键「打开」或执行 xattr -cr），功能与移动端对齐
- 正文里的链接可直接点击，在系统浏览器打开
- 修复更新检测在国内网络下可能无声失败：接口不通时自动切换 CDN 兜底
- 设置页顶部新增「关于」区：查看当前版本、检测状态并手动检查更新
- 登录凭据改用系统安全存储加密保存，旧版本登录状态自动迁移
- 游客预览依赖维护者会话，2027-01-05 后可能暂时不可用，届时请登录使用

## 功能

- 登录：交大邮箱验证码 / jAccount OAuth
- 浏览：时间线（分区筛选）、热门、版块与标签目录
- 帖子：楼层、回复 / 引用、只看楼主、回复排序、楼层跳转、复制链接、正文链接自动识别点击打开
- 互动：点赞 / 点踩、感谢、收藏、订阅、举报、删除
- 搜索：关键词搜索；输入 `#编号`、纯数字编号或帖子链接直达对应主题
- 通知、我的（身份管理、每日签到、统计）、发帖（草稿自动保存）
- 偏好设置：浅色 / 深色 / 跟随系统、已读置灰、折叠规则、屏蔽词、自定义时间线
- RSA 工具：本地生成 / 导入密钥、PKCS#1 v1.5 加解密、帖子密文识别

## 安装

### Android

- 支持 Android 7.0（API 24）及以上
- 按设备架构选择安装包：`treehole-arm64-v8a.apk`（绝大多数现代手机）、`treehole-armeabi-v7a.apk`（32 位 ARM 设备）、`treehole-x86_64.apk` / `treehole-x86.apk`（模拟器）
- 若已安装签名不同的旧版本，请先卸载再安装

### iOS

- `treehole-unsigned.ipa` 为未签名包，需用 AltStore / SideStore 等工具自签侧载
- 免费 Apple ID 签名有效期 7 天，到期需续签

### Windows / macOS 桌面端（本版首发）

- Windows：`treehole-desktop-windows-x64-setup.exe`，Windows 10/11（x64）NSIS 安装包，未签名，SmartScreen 提示时选「仍要运行」
- macOS：`treehole-desktop-macos-universal.dmg`，Universal（Apple Silicon / Intel），ad-hoc 签名未公证，首次打开请右键「打开」，或对应用执行 `xattr -cr`
