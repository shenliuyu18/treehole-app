# 亦可赛艇 · 桌面端（Windows / macOS）

桌面端是独立的 Tauri 2 应用，**视觉组件、交互与业务逻辑直接复用并移植自移动端（随移动端版本同步，当前 v1.0.9）**，布局适配桌面端宽屏多栏场景。不依赖、不修改移动端 Expo 工程。

## 布局与视觉

- **视觉 1:1 复用移动端设计**：直接移植移动端页面与共享组件源码（`ThreadCard`、`PostItem`、`ReplyBar`、`Card`、`Button`、`Chip`、`Badge`、`Segmented`、`Switch`、`Dialog`、`Avatar` 等），使用同一份 `theme/tokens` 配色、圆角与 Ionicons / MaterialCommunityIcons 字体图标（TTF 本地内嵌）。
- **桌面布局**：
  - 左侧 216px 导航侧栏：品牌标识、时间线 / 热门 / 搜索 / 通知（未读角标）/ 我的、底部「版块目录 / 偏好设置」，游客模式下隐藏账户专属入口并露出「登录完整账号」按钮。
  - 列表 + 详情双栏联动（360px 列表栏 + 自适应详情栏）：时间线、热门、搜索、通知以及分类/标签/我的列表点击帖子在右栏即时打开，左右列表独立滚动，右栏详情标题栏可一键关闭；支持楼层跳转、阅读位置记忆恢复、回帖栏固定底部。
  - 个人中心、偏好设置、RSA 工具、身份列表、版块目录、发帖等页面在宽屏主区自适应居中展示。
  - 登录页桌面居中卡片布局。

## 功能（对齐移动端）

- 登录：交大邮箱验证码（含 60s 重发倒计时）、jAccount OAuth（系统浏览器授权 + `treehole-auth://` 深链回调；使用 Android 登录来源以匹配后端移动端回调 URI 的令牌交换；Windows/Linux 运行时注册协议并单实例转发）、游客预览模式（双线路只读代理自动故障切换，游客不可见写操作入口）。
- 时间线 / 热门：分区胶囊筛选、正确游标/offset 分页与无限滚动、已读置灰、点踩折叠、屏蔽词、隐藏/折叠占位「仍要查看」、自定义时间线排除分区/标签。
- 搜索：官方关键词搜索失败时自动本地扫描兜底（分批展示、滑到底继续、关键词高亮；游客可用）；`#编号`、纯数字或帖子链接直达并定位楼层。
- 帖子详情：Markdown 渲染（链接外部浏览器打开）、只看楼主、最早/最新/热门排序、楼层跳转与高亮、引用楼层跳转、阅读位置记忆（锚点楼层恢复 + 提示胶囊 + 「从头看」）、加载更早楼层（向上分页保持视口位置）。
- 互动：主题/楼层点赞、点踩互斥切换（先取消后切换）、感谢（小鱼干确认）、收藏、订阅设置弹窗、发帖/回帖自动订阅（可在设置关闭）、举报、删除、复制链接。
- 通知：三类通知（主题被回复/回帖被回复/系统消息）分类型分页合并、来源解析与楼层跳转、单条已读、全部已读确认、侧栏未读角标与每分钟轮询。
- 我的：资料卡与 4 项统计（主题/回帖/获赞/获踩）、每日签到（本地按日期去重 + 服务端已签到容错）、身份管理（领取额度查询、切换活跃、删除确认）、我发的帖/我的收藏/我参与的/我的回复。
- 发帖：身份、分区、最多 3 个标签选择，草稿自动保存（localStorage），发布成功自动跳转新主题。
- 偏好设置：主题（浅色/深色/跟随系统）、已读置灰、折叠规则、自动订阅开关、屏蔽词增删、排除分区/标签勾选保存；游客模式仅可调整显示模式。设置页顶部「关于」区显示当前版本与更新检测状态，可手动检查更新。
- 更新检测：与移动端共用同一套逻辑，打开应用时查 GitHub 最新 Release（api.github.com 不通时走 jsDelivr CDN 兜底，白名单已含两域名），有新版弹窗提示并打开 Release 页；不做应用内自动安装。
- 正文链接：帖子/回复正文中的裸 URL 自动识别为可点击链接（长链接显示截断），点击在系统浏览器打开；仅 http/https/mailto 可打开。
- RSA 工具：本地密钥列表持久化、生成 1024/2048 位密钥、导入公钥/私钥、复制/删除、PKCS#1 v1.5 加解密、帖子正文密文/公钥自动识别并带入工具。

## 目录与架构

```
desktop/
  web/
    src/
      m/                   原样/微适配移植的移动端代码（app/ 页面 + src/ 组件、hooks、store、grpc、rsa、utils）
      shims/               React Native / Expo / expo-router 的 Web 兼容层
        react-native.tsx     View/Text/Pressable/FlatList/Modal/TextInput/Switch/Animated/Alert 等 DOM 实现
        style.ts             RN 样式转 CSS（含 paddingVertical 等简写展开、flex 展开、borderStyle 默认 solid）
        expo-router.tsx      桌面路由（push/replace/back/switchTab/closeThreads）与 Stack/Tabs 包装
        DesktopShell.tsx     桌面多栏壳（侧栏 + 列表/详情双栏 + 全页主区）
        http-fetch.ts        Tauri 内走 Rust HTTP（tauri-plugin-http），避开 WebView CORS 限制
        expo-web-browser.ts  jAccount 授权：系统浏览器打开 + 监听深链回调 code
      main.tsx             入口：注册路由组件表并挂载壳层
    public/fonts/          Ionicons.ttf / MaterialCommunityIcons.ttf
  src-tauri/               Tauri 2 壳（single-instance + deep-link + http + opener + store）
```

网络请求在 Tauri 运行环境中通过 `tauri-plugin-http`（Rust reqwest）发出，因此不依赖后端代理发送 CORS 预检头（游客只读代理不支持 OPTIONS 预检，原生 WebView `fetch` 会被拦截）。浏览器直接运行 `vite` 预览时回退到原生 `fetch`。

## 开发与本地联调

环境要求：Node.js 22+、Rust 1.92+；Windows 需 WebView2，macOS 需 Xcode Command Line Tools。

```bash
cd desktop
npm install
npm --prefix web install
npm --prefix web run dev        # 仅前端浏览器预览（默认连正式后端，部分请求受 CORS 限制）
npx tauri dev                   # 启动桌面壳（自动拉起 Vite 开发服务器）
```

类型检查、lint 与前端构建：

```bash
cd desktop/web
npx tsc -b
npm run lint
npm run build
```

本地 mock 联调（token 为 `mock-token`）：

```bash
# 终端 1：在 app/ 下启动 mock（127.0.0.1:8787，邮箱验证码固定为 123456）
cd app && npm run mock

# 终端 2：以 mock 地址构建前端并编译桌面 debug 壳（产物 src-tauri/target/debug/app.exe）
cd desktop
VITE_API_BASE=http://127.0.0.1:8787 npx tauri build --no-bundle --debug
```

## 打包与 CI

```bash
cd desktop
npx tauri build --bundles nsis                                   # Windows：NSIS 安装包 (*-setup.exe)
npx tauri build --target universal-apple-darwin --bundles dmg    # macOS：Universal DMG（需 macOS 或 CI）
```

- Windows 安装包与卸载器图标均使用 `src-tauri/icons/icon.ico`。
- CI（`.github/workflows/desktop-release.yml`）：Windows 在 `windows-latest` 构建 NSIS，macOS 在 `macos-15` 构建 Universal DMG（`APPLE_SIGNING_IDENTITY='-'` ad-hoc 签名）；推送到 `main` 仅上传 Actions Artifacts（不会改动 tag 或 Release），推送 `v*` tag 才会上传到 GitHub Release。
- macOS DMG 为 ad-hoc 签名（未公证），首次打开请右键「打开」，或执行 `xattr -cr /Applications/treehole.app`。

## 备注

- 桌面端版本号与移动端对齐（源头为 `app/app.json` 的 `expo.version`），由同步脚本写入各桌面配置文件，不要手改。未接入应用内自动安装与系统托盘。
- 登录 token 不再明文存 WebView localStorage：经 `expo-secure-store` shim 以 AES-GCM 加密后存入 tauri-plugin-store 文件（不可导出密钥在 IndexedDB）；旧版明文 token 首次启动自动迁移并删除，游客模式不落盘任何 token（游客 token 只在只读代理 Worker 的 Secret 里）。这防明文落盘与随手翻存储，不等同系统钥匙串；真钥匙串需加 Rust keyring 插件，后续可做。

## 与移动端同步

桌面 UI 是移动端代码的拷贝（`app/app`、`app/src` → `web/src/m/`），平台差异在 `web/src/shims/`。移动端改完功能后运行：

```bash
node desktop/scripts/sync-mobile.mjs           # 同步代码 + 对齐版本号，同步后自动跑桌面 tsc/lint
node desktop/scripts/sync-mobile.mjs --check   # 只报告漂移（CI/发版前检查），有漂移退出码 1
```

脚本保留 5 个桌面分叉文件不覆盖（`app/login.tsx`、`app/rsa.tsx`、`src/api/client.ts`、`src/grpc/transport.ts`、`src/polyfills.ts`，均为桌面专属小改）；这些文件在移动端有改动时需人工 diff 合并。版本号以 `app/app.json` 为准，同步写入 `desktop/package.json`、`desktop/web/package.json`、`src-tauri/tauri.conf.json`、`src-tauri/Cargo.toml`/`Cargo.lock` 与生成的 `web/src/shims/version.ts`。
