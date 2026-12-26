# 亦可赛艇 · 第三方客户端

[![Android CI & Release](https://github.com/shenliuyu18/treehole-app/actions/workflows/android-release.yml/badge.svg)](https://github.com/shenliuyu18/treehole-app/actions/workflows/android-release.yml)
[![iOS CI & Release](https://github.com/shenliuyu18/treehole-app/actions/workflows/ios-release.yml/badge.svg)](https://github.com/shenliuyu18/treehole-app/actions/workflows/ios-release.yml)
[![Desktop CI & Release](https://github.com/shenliuyu18/treehole-app/actions/workflows/desktop-release.yml/badge.svg)](https://github.com/shenliuyu18/treehole-app/actions/workflows/desktop-release.yml)
[![Latest Release](https://img.shields.io/github/v/release/shenliuyu18/treehole-app)](https://github.com/shenliuyu18/treehole-app/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**亦可赛艇**（上海交通大学校园匿名社区）的非官方第三方客户端，支持 Android、iOS 以及 Windows / macOS 桌面端。移动端基于 Expo SDK 54 + React Native + TypeScript 开发，覆盖网页版核心功能；桌面端基于 React + Vite + Tauri 2，复用同一套 gRPC-Web 协议层。

> 本项目为非官方第三方客户端，与上海交通大学及树洞运营方无关。

## 下载

最新版本见 [Releases](https://github.com/shenliuyu18/treehole-app/releases/latest)，发布页：<https://shenliuyu18.github.io/treehole-app/>

| 平台 | 安装包 | 说明 |
| --- | --- | --- |
| Android（绝大多数手机） | [`treehole-arm64-v8a.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-arm64-v8a.apk) | 64 位 ARM，Android 7.0（API 24）及以上 |
| Android（32 位设备） | [`treehole-armeabi-v7a.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-armeabi-v7a.apk) | 32 位 ARM |
| Android（模拟器） | [`treehole-x86_64.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-x86_64.apk) / [`treehole-x86.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-x86.apk) | x86_64 / x86 |
| iOS | [`treehole-unsigned.ipa`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-unsigned.ipa) | 未签名包，需用 AltStore / SideStore 等工具自签侧载；免费 Apple ID 签名有效期 7 天，到期需续签 |
| Windows 桌面端 | [`treehole-desktop-windows-x64-setup.exe`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-desktop-windows-x64-setup.exe) | Windows 10/11（x64），NSIS 安装包；未签名，SmartScreen 提示时选「仍要运行」 |
| macOS 桌面端 | [`treehole-desktop-macos-universal.dmg`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-desktop-macos-universal.dmg) | Universal（Apple Silicon / Intel），ad-hoc 签名，首次打开需右键「打开」或 `xattr -cr` |

应用包名 / Bundle ID：`space.treehole.app`。若已安装签名不同的旧版本，请先卸载再安装。

## 功能

- **登录**：交大邮箱验证码登录、jAccount OAuth 登录
- **浏览**：时间线（分区筛选）、热门、版块与标签目录
- **帖子**：楼层详情、回复 / 引用、只看楼主、回复排序（最早 / 最新 / 热门）、楼层跳转、复制链接、正文链接自动识别点击在系统浏览器打开
- **更新检测**：打开应用自动检测新版本（接口不通时 CDN 兜底），设置页顶部「关于」区可看版本、检测状态并手动检查
- **互动**：点赞 / 点踩互斥切换、感谢（小鱼干）、收藏、订阅设置、举报、删除
- **搜索**：关键词搜索；输入 `#编号`、纯数字编号或帖子链接可直接打开对应主题
- **通知**：全部 / 未读、单条与全部已读、来源跳转
- **我的**：发帖 / 参与 / 收藏 / 回复列表、身份管理（领取 / 切换 / 删除）、每日签到、统计
- **发帖**：草稿自动保存、分区与标签选择、身份选择
- **偏好设置**：浅色 / 深色 / 跟随系统、已读置灰、折叠点踩过多内容、屏蔽词、自定义时间线（排除板块 / 标签）
- **RSA 工具**：本地生成 / 导入密钥（PKCS#1 v1.5），加密、解密与帖子密文自动识别
- **显示规则**：折叠 / 隐藏 / 只读占位与「仍要查看」

## 截图

| 时间线 | 帖子详情 |
| --- | --- |
| ![时间线](docs/assets/screenshots/timeline.png) | ![帖子详情](docs/assets/screenshots/thread.png) |

| 我的 | 搜索直达 |
| --- | --- |
| ![我的](docs/assets/screenshots/profile.png) | ![搜索直达](docs/assets/screenshots/search.png) |

## 技术栈

- [Expo SDK 54](https://expo.dev/) + [React Native 0.81](https://reactnative.dev/) + TypeScript
- [expo-router](https://docs.expo.dev/router/introduction/) 文件式路由
- gRPC-Web 传输层 + protobufjs，与官方后端通信
- TanStack Query 数据层，AsyncStorage 本地持久化，expo-secure-store 安全存储登录凭据
- 桌面端：React 19 + Vite + Tauri 2（Rust + 系统 WebView，Windows WebView2 / macOS WKWebView），功能对齐移动端（浏览、搜索直达、楼层互动、发帖、通知、身份、签到、偏好规则、主题与 RSA 工具）

## 项目结构

```
app/                         Expo 应用源码
  app/                       expo-router 路由（文件即页面）
  src/grpc/                  gRPC-Web 传输、API 客户端、protobuf schema 与类型
  src/auth/                  jAccount OAuth 与邮箱验证码登录
  src/rsa/                   密钥管理与 PKCS#1 v1.5 加解密
  src/rules/                 折叠 / 屏蔽 / 显示偏好规则
  src/store/                 session / prefs / RSA 状态
  src/components/            通用 UI 组件
  mock-server/               本地 mock gRPC-Web 服务
  __tests__/                 Node 单测
  plugins/                   Expo config plugins（签名注入、APK 体积优化）
desktop/                     Windows / macOS 桌面端（React + Vite + Tauri 2）
  web/                       独立桌面前端
  src-tauri/                 Tauri 壳（Rust、图标、配置）
docs/                        发布页（GitHub Pages）
.github/workflows/           CI：Android / iOS / 桌面端构建、Release 发布、Pages 部署
```

应用源码的详细说明见 [`app/README.md`](app/README.md)，桌面端见 [`desktop/README.md`](desktop/README.md)。

## 开发

环境要求：Node.js 22+。

```bash
cd app
npm install
npm start          # 启动 Expo 开发服务器
npm run typecheck  # TypeScript 类型检查
npm test           # Node 单测
npm run mock       # 本地 mock gRPC-Web 服务（默认 127.0.0.1:8787，token: mock-token）
```

后端地址默认 `https://proxy.treehole.qaq.ac.cn`，可通过环境变量 `EXPO_PUBLIC_API_BASE` 覆盖。

## 构建与发布

CI 工作流：[`android-release.yml`](.github/workflows/android-release.yml)（Android）、[`ios-release.yml`](.github/workflows/ios-release.yml)（iOS）、[`desktop-release.yml`](.github/workflows/desktop-release.yml)（Windows / macOS 桌面端）。

- 推送到 `main` 或提交 PR：运行 typecheck 与单测，构建 release APK（4 个 ABI 分包）、未签名 IPA、Windows NSIS 安装包与 macOS Universal DMG，上传为 artifact
- 推送 `v*` 标签：构建并发布 GitHub Release，附带全部 APK 分包、`treehole-unsigned.ipa` 与桌面端安装包

签名说明：

- Android release 签名通过仓库 Secrets 注入（`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`），未配置时回退为 debug 签名
- iOS 为未签名构建（`CODE_SIGNING_ALLOWED=NO`），产物需侧载工具自签；如后续接入苹果开发者账号，可改为 archive + exportArchive 并注入签名 Secrets

Release 说明格式标准（app 自动检测更新弹窗按此解析更新条目）见 [`docs/release-notes-standard.md`](docs/release-notes-standard.md)，发版前按其中检查清单核对 `.github/RELEASE_NOTES.md` 模板。

本地构建说明见 [`app/README.md`](app/README.md)。

## 隐私与声明

- 本项目为非官方第三方客户端，与上海交通大学及树洞运营方无关
- 登录流程与所有数据均通过官方服务完成，客户端不保存账号密码；登录凭据经系统安全存储加密保存（移动端 Keychain/Keystore，桌面端加密文件）
- RSA 密钥仅保存在本地设备，不会上传
- 请遵守社区规范与相关法律法规

## 许可证

本项目采用 [MIT 许可证](LICENSE)。
