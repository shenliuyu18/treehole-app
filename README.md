# 亦可赛艇 · 第三方客户端

[![Android CI & Release](https://github.com/shenliuyu18/treehole-app/actions/workflows/android-release.yml/badge.svg)](https://github.com/shenliuyu18/treehole-app/actions/workflows/android-release.yml)
[![Latest Release](https://img.shields.io/github/v/release/shenliuyu18/treehole-app)](https://github.com/shenliuyu18/treehole-app/releases/latest)

**亦可赛艇**（[treehole.jovianix.com](https://treehole.jovianix.com)）的非官方 Android 客户端，使用 Expo SDK 54 + React Native + TypeScript 编写，面向上海交通大学校园匿名社区，补齐了网页版的核心功能与移动端体验。

- 下载最新 APK：[Releases](https://github.com/shenliuyu18/treehole-app/releases/latest)（按 ABI 拆分，直链：[`treehole-arm64-v8a.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-arm64-v8a.apk) · [`treehole-armeabi-v7a.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-armeabi-v7a.apk) · [`treehole-x86_64.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-x86_64.apk) · [`treehole-x86.apk`](https://github.com/shenliuyu18/treehole-app/releases/latest/download/treehole-x86.apk)）
- 发布页：[https://shenliuyu18.github.io/treehole-app/](https://shenliuyu18.github.io/treehole-app/)

## 功能

- **登录**：交大邮箱验证码登录、jAccount OAuth 登录
- **浏览**：时间线（分区筛选）、热门、版块与标签目录
- **帖子**：楼层详情、回复/引用、只看楼主、回复排序（最早 / 最新 / 热门）、楼层跳转、复制链接
- **互动**：点赞 / 点踩互斥切换、感谢（小鱼干）、收藏、订阅设置、举报、删除
- **搜索**：关键词搜索（`SearchThreads`）；输入 `#编号`、纯数字编号或帖子链接可直接打开对应主题
- **通知**：全部 / 未读、单条与全部已读、来源跳转
- **我的**：发帖 / 参与 / 收藏 / 回复列表、身份管理（领取 / 切换 / 删除）、每日签到、统计
- **发帖**：草案自动保存、分区与标签选择、身份选择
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

## 目录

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
  plugins/withReleaseSigning.js  prebuild 注入 release 签名配置
docs/                        发布页（GitHub Pages）
.github/workflows/           CI（构建 APK、发布 Release、部署 Pages）
```

## 开发

```bash
cd app
npm install
npm run typecheck
npm test
npm run mock   # 本地 mock gRPC-Web 服务（默认 127.0.0.1:8787，token: mock-token）
```

后端地址默认 `https://proxy.treehole.qaq.ac.cn`，可通过环境变量 `EXPO_PUBLIC_API_BASE` 覆盖。

## 构建与发布

CI 工作流见 [`.github/workflows/android-release.yml`](.github/workflows/android-release.yml)：

- 推送到 `main` 或 PR：typecheck、单测、构建 release APK 并上传 artifact（4 个 ABI 分包）
- 推送 `v*` 标签：构建并创建 GitHub Release，上传 `treehole-<abi>.apk`（`arm64-v8a` / `armeabi-v7a` / `x86_64` / `x86` 各一个，开启 R8、资源压缩与 bundle 压缩）

Release 签名通过仓库 Secrets 注入：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`；未配置时回退为 debug 签名。

本地构建说明见 [`app/README.md`](app/README.md)。

## 声明

- 本项目为非官方第三方客户端，与上海交通大学及树洞运营方无关。
- 登录流程与所有数据均通过官方服务完成，客户端不保存账号密码。
- 请遵守社区规范与相关法律法规。
