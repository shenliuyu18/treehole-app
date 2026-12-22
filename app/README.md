# 亦可赛艇 App（Expo）

亦可赛艇（treehole.jovianix.com）第三方客户端（Android / iOS）源码，基于 Expo SDK 54 + expo-router + TypeScript。

## 功能

- 登录：jAccount OAuth（`treehole-auth://auth/jaccount` 回调）/ 交大邮箱验证码
- 时间线、热门、版块目录、分区/标签浏览、搜索（关键词搜索，以及 `#编号` / 纯数字 / 帖子链接直达）
- 帖子详情：楼层、回复/引用、只看楼主、回复排序（最早/最新/热门）、加载更早楼层、楼层跳转、复制链接
- 点赞/点踩（互斥切换）、感谢（小鱼干）、收藏、订阅设置（我的回帖被回复 / 主题有新跟帖）
- 举报主题/楼层、删除主题/楼层、只读/折叠/隐藏占位与「仍要查看」
- 偏好设置：显示模式（浅/深/跟随系统）、置灰已读、折叠点踩过多主题/楼层、屏蔽词、自定义时间线（排除板块/标签）
- RSA 工具：生成/导入/删除密钥、PKCS#1 v1.5 加密与解密、帖子密文/公钥自动检测
- 通知（全部/未读、单条/全部已读、来源解析与跳转）、我的（发帖/参与/收藏/回复、身份管理、签到、统计）、发帖（草稿自动保存）
- 界面：靛蓝主色（#6366f1 / #818cf8）+ 灰阶色板，原生标题栏，`#000001` 编号 Badge，字母头像（Alice 身份为齿轮头像），渐变主按钮与 FAB，Tab 顺序（时间线/热门/搜索/通知/我的）

## 目录

```
app/                    expo-router 路由（文件即页面）
  _layout.tsx           Provider + 登录守卫
  login.tsx
  (tabs)/               index(时间线) trend(热门) notifications profile search
  thread/[id].tsx       帖子详情
  category/[id].tsx  tag/[id].tsx  boards.tsx
  compose.tsx  identities.tsx  my/[type].tsx
  settings.tsx  rsa.tsx
src/
  grpc/                 transport.ts(gRPC-Web) client.ts(API) proto.ts protobufjs/light schema.json types.ts
  auth/ email.ts oauth.ts
  rsa/ crypto.ts keys.ts
  rules/ fold.ts prefs.ts
  store/ session.ts prefs.ts rsa.ts
  hooks/ queries.ts useThreads.ts useThreadPosts.ts
  components/           UI 组件
  utils/ format.ts bytes.ts search.ts
proto/treehole.proto    gRPC 服务与消息定义（49 message / 15 enum）
mock-server/server.mjs  本地 mock gRPC-Web 服务（联调用）
__tests__/              Node 单测
plugins/withReleaseSigning.js  prebuild 时注入 release 签名配置
plugins/withApkSize.js         prebuild 时开启 R8、资源压缩与 Hermes bundle 压缩
```

## 开发

```bash
cd app
npm install
npm run typecheck
npm test              # Node 单测：proto / transport / auth / rules / rsa / search
npm run mock          # 本地 mock gRPC-Web 服务（默认 127.0.0.1:8787，token: mock-token）
npx tsx scripts/smoke-mock.ts   # 对 mock 的全量 RPC 冒烟
```

后端地址通过 `EXPO_PUBLIC_API_BASE` 覆盖，默认 `https://proxy.treehole.qaq.ac.cn`。
使用 mock 调试时：`EXPO_PUBLIC_API_BASE=http://10.0.2.2:8787`（模拟器）或局域网 IP；
release 包访问 http 需要在 `android/app/src/main/AndroidManifest.xml` 临时允许 cleartext（仅调试用，勿提交）。

## 构建 Android APK

```bash
cd app
npx expo prebuild --platform android --no-install
# 在 android/app/release.keystore 放置签名密钥，并在 android/keystore.properties 写入：
#   storeFile=release.keystore
#   storePassword=...
#   keyAlias=treehole
#   keyPassword=...
cd android
./gradlew assembleRelease
# 产物（按 ABI 拆分的 4 个 APK）：
#   android/app/build/outputs/apk/release/app-arm64-v8a-release.apk
#   android/app/build/outputs/apk/release/app-armeabi-v7a-release.apk
#   android/app/build/outputs/apk/release/app-x86-release.apk
#   android/app/build/outputs/apk/release/app-x86_64-release.apk
```

- `plugins/withReleaseSigning.js` 会在 prebuild 时自动把 `keystore.properties` 注入 `app/build.gradle`。
- `plugins/withApkSize.js` 在 prebuild 时开启 release 的 R8 混淆、资源压缩、Hermes bundle 压缩，并启用按 ABI 分包（`splits.abi`，不生成 universal APK）。
- **Windows 长路径**：工程路径过长会导致 CMake/ninja 失败（object path > 250 字符），可把工程复制到短路径（如 `C:\th\app`）后构建。
- 包名 `space.treehole.app`，versionName `1.0.0`（versionCode 1）。签名与旧安装包不同，覆盖安装前需先卸载旧版。

GitHub Actions 构建（`.github/workflows/android-release.yml`）使用仓库 Secrets 注入签名：
`ANDROID_KEYSTORE_BASE64`（release.keystore 的 base64）、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。

## 构建 iOS IPA

源码已包含 iOS 配置（`app.json` 的 `ios.bundleIdentifier: space.treehole.app`、scheme `treehole` / `treehole-auth`）。

本地构建（需 macOS + Xcode）：

```bash
cd app
npx expo prebuild --platform ios
npx expo run:ios --configuration Release
```

CI 构建（`.github/workflows/ios-release.yml`，macOS runner）产出未签名 IPA
`treehole-unsigned.ipa`，需用 AltStore / SideStore 等工具自签侧载
（免费 Apple ID 签名有效期 7 天）。Windows 上无法本地编译 iOS，
代码开发不受影响，打包走 CI。

## 测试覆盖

- `__tests__/proto.test.ts`：protobuf 编解码（Long、repeated、嵌套、枚举、空消息）
- `__tests__/transport.test.ts`：gRPC-Web 帧、trailer、错误映射、客户端解码
- `__tests__/auth.test.ts`：OAuth URL / 回调解析 / 邮箱规范化
- `__tests__/rules.test.ts`：屏蔽词、折叠阈值、隐藏状态、时间线排除、赞踩切换
- `__tests__/rsa.test.ts`：密钥生成、加解密往返、与 Node `crypto` PKCS#1 v1.5 互操作、密文/公钥识别
- `__tests__/search.test.ts`：编号/链接直达解析、已签到错误码识别
