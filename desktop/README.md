# 亦可赛艇 · 桌面端（Windows / macOS）

桌面端采用「独立前端 + Tauri 壳」结构：**不依赖、不修改移动端 Expo 工程**。前端是 React + Vite + TypeScript 应用，复用移动端的 gRPC-Web 协议层（`app/src/grpc`），按移动端视觉与功能复刻，再由 Tauri（Rust + 系统 WebView）打包为 Windows / macOS 原生应用。

## 目录

```
desktop/
  package.json                 Tauri CLI 与桌面端常用依赖
  web/                         独立桌面前端（React + Vite + TS）
    src/grpc/                  复用自 app/src/grpc（transport / proto / types / client）
    src/api/                   客户端实例与鉴权、错误处理
    src/lib/                   规则、偏好、RSA、深链通知解析、主题、格式化、图标
    src/components/            Markdown、帖子列表项、楼层项、Toast、确认框
    src/pages/                 Login / Timeline / ThreadDetail / Search / Notifications /
                               Profile / Boards / Compose / SettingsModal / RsaTool
    src/App.tsx                三栏布局、导航、未读角标与主题应用
    src/styles.css             深蓝黑 + 紫色主调主题（含浅色主题）
  src-tauri/                   Tauri 2 壳（Cargo / tauri.conf / lib.rs / icons）
```

## 已实现

- 登录：交大邮箱验证码登录、jAccount OAuth（浏览器授权 + `treehole-auth://` 深链回调；Windows/Linux 运行时注册协议并单实例转发，macOS 走 Info.plist 声明）
- 时间线 / 热门：分区筛选、无限滚动分页、已读置灰、点踩折叠、屏蔽词、隐藏/折叠占位与「仍要查看」、自定义时间线排除分区/标签
- 版块：分区与可浏览标签目录，点击筛选时间线
- 搜索：关键词搜索；输入 `#编号`、纯数字编号或帖子链接直达主题（支持楼层）
- 帖子详情：Markdown 渲染、只看楼主、回复排序（最早/最新/热门）、楼层跳转与高亮、加载更早/更多楼层、引用回复
- 互动：主题/楼层点赞、点踩（互斥切换）、感谢（小鱼干）、收藏、订阅设置、举报、删除、复制链接
- 通知：全部/未读筛选、单条/全部已读、来源解析与跳转、侧栏未读角标
- 我的：统计（发帖/回复/获赞/获踩/送出）、每日签到、身份管理（领取/切换/删除）、我的发帖/参与/收藏/回复列表、退出登录
- 发帖：分区、标签与身份选择，草稿自动保存（本地 localStorage）
- 偏好设置：主题（跟随系统/浅色/深色）、已读置灰、折叠规则、屏蔽词、排除分区/标签
- RSA 工具：本地持久化密钥列表、生成 1024/2048 位密钥、导入/复制/删除、PKCS#1 v1.5 加解密；正文密文/公钥自动识别并一键带入
- 桌面布局：左侧图标导航栏（72px）+ 列表列（360px）+ 详情列（自适应），列表加载后自动选中首条

## 开发

环境要求：Node.js 22+、Rust 1.92+；Windows 需 WebView2（Win10/11 自带），macOS 需 Xcode Command Line Tools。

```bash
cd desktop
npm install
npm --prefix web install
npm --prefix web run dev        # 仅前端预览（默认连正式后端）
npx tauri dev                   # 启动桌面壳（自动拉起 Vite 开发服务器）
```

构建前端与类型检查：

```bash
cd desktop/web
npx tsc -b
npm run lint
npm run build                   # 产物 desktop/web/dist
```

环境变量（构建期注入，Vite）：

- `VITE_API_BASE`：后端地址；缺省用正式 proxy `https://proxy.treehole.qaq.ac.cn`
- `VITE_DEV_TOKEN`：仅调试用，填任意有效 token 可跳过登录（如本地 mock 的 `mock-token`）

本地 mock 联调：

```bash
# 终端1：在 app/ 下起 mock（127.0.0.1:8787，token: mock-token）
cd app && npm run mock
# 终端2：用 mock 地址构建前端，再启动桌面壳
cd desktop/web
VITE_API_BASE=http://127.0.0.1:8787 VITE_DEV_TOKEN=mock-token npm run build
cd ..
npx tauri build --no-bundle --debug        # 产物 src-tauri/target/debug/app.exe
```

## 打包

```bash
cd desktop
npx tauri build --bundles nsis                          # Windows：NSIS 安装包 (*-setup.exe)
npx tauri build --target universal-apple-darwin --bundles dmg   # macOS：Universal DMG（需在 macOS 上执行）
```

- Windows 产物：`src-tauri/target/release/bundle/nsis/treehole_<version>_x64-setup.exe`
- macOS 产物：`src-tauri/target/universal-apple-darwin/release/bundle/dmg/treehole_<version>_universal.dmg`
- CI（`.github/workflows/desktop-release.yml`）在 GitHub 托管 runner 上分别构建 Windows 与 macOS 产物，推送 `v*` 标签时上传到 Release（仅手动发版触发，勿随意移动 tag）。
- macOS 构建为 ad-hoc 签名（未公证），首次打开需右键「打开」，或执行 `xattr -cr /Applications/亦可赛艇.app`。

## 备注

- Windows / macOS 正式安装包尚未本地打包验证（本机仅验证 debug exe）；macOS 产物需在 macOS 或 CI 上构建。
- 尚未接入应用内自动更新与系统托盘。
