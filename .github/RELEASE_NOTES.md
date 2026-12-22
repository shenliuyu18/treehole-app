# 亦可赛艇第三方客户端

Android / iOS / Windows / macOS 多平台版本。

## 功能

- 登录：交大邮箱验证码 / jAccount OAuth
- 浏览：时间线（分区筛选）、热门、版块与标签目录
- 帖子：楼层、回复 / 引用、只看楼主、回复排序、楼层跳转、复制链接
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

### 桌面端（Windows / macOS）

- Windows：`treehole-desktop-windows-x64-setup.exe`（Windows 10/11 x64，NSIS 安装包）
- macOS：`treehole-desktop-macos-universal.dmg`（Apple Silicon / Intel 通用包；ad-hoc 签名未公证，首次打开需右键「打开」或执行 `xattr -cr`）
- 桌面端当前提供登录、时间线、热门、搜索、帖子详情与回帖、发帖、通知、我的、偏好设置与 RSA 工具；jAccount 登录通过 `treehole-auth://` 深链回调，Windows 运行时自动注册协议

应用包名 / Bundle ID：`space.treehole.app`（桌面端 `space.treehole.app.desktop`）

## 说明

- 非官方第三方客户端，与上海交通大学及树洞运营方无关
- 登录与所有数据均通过官方服务（treehole.jovianix.com）完成，客户端不保存账号密码
