# treehole 游客模式只读代理（Cloudflare Worker）

亦可赛艇游客预览的服务端代理：app 游客模式把 gRPC-Web base URL 指向本 Worker 且不带 token；Worker 在 Secret 里持有账号 token，只放行只读方法，转发到 `https://proxy.treehole.qaq.ac.cn`。登录用户链路完全不经过这里。

设计依据：方案文档《treehole游客模式只读代理方案》（`~/workspace/your_files/`）§3–§5。

## 行为一览

- 只接受 `POST /model.TreeHole/{Method}`，白名单 11 个读方法：`Ping`、`GetSiteConfig`、`GetAllCategories`、`GetAllTags`、`GetBrowsableTags`、`GetLatestThreads`、`GetHottestThreads`、`GetThread`、`GetThreadPostsEx`、`GetPost`、`GetThreadUserIdentities`。搜索（`SearchThreads`）MVP 不放行；写方法、个人数据、登录方法一律拒绝且不转发。
- 校验 `content-type` 为 `application/grpc-web+proto`（或 `application/grpc-web`），body 上限 64KB。
- 剥掉客户端自带的 `authorization`/`cookie` 等头，只透传 `content-type`、`x-grpc-web`、`x-user-agent`、`accept`，并注入 Secret 中的 token（裸 token，无 `Bearer` 前缀，与 app 现有传输一致）。响应头同样走白名单，只回 `content-type`、`grpc-status`、`grpc-message`（app 传输层只读这三个）：后端即使异常回显 `authorization` 或下发 `set-cookie`，也不会把 token 带回游客端；缓存命中也过同一白名单，旧缓存条目同样不漏。
- `GetThread` 强制 `shouldStatistic=false`：Worker 解析 gRPC-Web 帧，删除 `PostsQueryRequest` 的 7 号字段（bool，见 `app/proto/treehole.proto`），游客浏览不记到账号头上。body 无法解析时返回 400 不转发。`GetThreadPostsEx` 的 7 号字段是 `direction`，不动。
- IP 限流 60 次/分钟（Workers Rate Limiting binding `RATE_LIMITER`，按 `CF-Connecting-IP` 计数，边缘近似计数）。注意：缓存命中也计入限流（先限流后查缓存）。
- Cache API 缓存（key = 方法 + body 哈希）：版块/标签/站点配置 3600s，热门 60s，最新 30s，帖子详情/回复/单条 45s；`Ping`、`GetThreadUserIdentities` 不缓存。只缓存 HTTP 200 且 gRPC 状态正常（无状态或 0）的响应。游客看到的内容有 TTL 延迟。
- 不开 CORS（原生 app 不需要，也少一个浏览器滥用面）。根路径及其他路径返回无信息 404。
- 日志只记方法名、状态码、耗时、IP 的 SHA-256 哈希前 16 位；不记 token、body、帖子内容。

### 错误码约定（app 游客模式据此提示）

Worker 自身错误统一返回 JSON `{"error": "..."}`：

| HTTP | error | 含义 |
| --- | --- | --- |
| 400 | `bad_request` | `GetThread` body 无法解析（拒绝转发） |
| 403 | `forbidden` | 方法不在白名单 |
| 404 | `not_found` | 路径不对 |
| 405 | `method_not_allowed` | 非 POST |
| 413 | `payload_too_large` | body 超 64KB |
| 415 | `unsupported_media_type` | content-type 不对 |
| 429 | `rate_limited` | 超限流，带 `Retry-After: 60` |
| 502 | `bad_gateway` | 连不上后端 |
| 503 | `guest_unavailable` | 游客预览不可用：Secret 未配置/已删除，或后端返回 `UNAUTHENTICATED`（grpc-status 16，token 过期/被踢） |

后端其他 gRPC 错误（grpc-status 非 16）原样透传，app 按现有 `ApiError` 处理。注意后端若以纯 HTTP 401（无 grpc-status）表达鉴权失败，当前会原样透传而非降级——上线联调时实测确认后端实际返回形态，如有需要再补映射。

## 部署

前置：Cloudflare 账号已登录 wrangler（`npx wrangler login`），域名 `shenliuyu18.ccwu.cc` 在该账号下托管。自定义域名 `guest.shenliuyu18.ccwu.cc` 已写在 `wrangler.toml` 的 `[[routes]]`（`custom_domain = true`），部署时自动建 DNS 记录；`workers_dev = false`，不暴露 workers.dev 子域名。

```bash
cd guest-proxy
npm test                      # 本地单测（node:test，无需构建）
npx wrangler deploy           # 部署（此时无 Secret，游客请求返回 503 降级，安全）
npx wrangler secret put TREEHOLE_TOKEN   # 注入 token，见下节；即刻生效，无需重新部署
```

部署前检查 `wrangler.toml` 里限流的 `namespace_id = "1001"`：它在账号内标识这个限流器，若账号里已有别的 Worker 用 `1001` 且限额不同，会共用计数，换一个没用过的数字即可。

### 部署后自测

```bash
# 白名单外写方法 → 403（不转发）
curl -si -X POST https://guest.shenliuyu18.ccwu.cc/model.TreeHole/PutThread \
  -H 'content-type: application/grpc-web+proto' --data-binary '' | head -1

# 根路径 → 404
curl -si https://guest.shenliuyu18.ccwu.cc/ | head -1

# Ping（空消息帧：5 字节帧头）→ 200 gRPC-Web 响应；无 Secret 时 → 503 guest_unavailable
printf '\x00\x00\x00\x00\x00' | curl -si -X POST \
  https://guest.shenliuyu18.ccwu.cc/model.TreeHole/Ping \
  -H 'content-type: application/grpc-web+proto' -H 'x-grpc-web: 1' \
  --data-binary @- | head -1
```

## token：导出、注入、轮换

token 是申流域本人的登录凭据，等同账号密码级别对待：**只经他本人手进 Worker Secret，不进聊天、不进仓库、不进日志、不进 app 包**。

1. **导出**：在自己手机 app 登录后取得。app 把 token 存在 AsyncStorage 的 `treehole_session` 键（`app/src/store/session.ts`）；若 app 后续加了隐藏导出入口，用那个入口复制；否则从设备存储提取。导出后不要经聊天软件/明文笔记中转，直接在自己电脑终端执行下一步粘贴。
2. **注入/轮换**（同一条命令，覆盖即轮换，即刻生效、无需重新部署）：

   ```bash
   cd guest-proxy
   npx wrangler secret put TREEHOLE_TOKEN
   # 出现提示后粘贴 token 回车（终端不回显明文落盘）
   ```

3. **过期判断**：token 有效期未知、无 refresh。游客端开始收到 503 `guest_unavailable`（且 Secret 还在）即大概率 token 过期或被新登录踢掉，重新登录 app 导出新 token 再 `secret put` 覆盖。若亦可赛艇是单会话（重新登录踢旧 token），每次手机上重新登录都要同步轮换这里——上线时实测确认。
4. 本地 `wrangler dev` 调试如需 token，用 `.dev.vars`（已 gitignore）；**不要把真实 token 写进 `.dev.vars` 长期留着**，测完删掉。

## 关停（熔断）

按紧急程度三档，任一档都不影响登录用户：

1. **删 Secret（最快，推荐第一反应）**：`npx wrangler secret delete TREEHOLE_TOKEN`。Worker 立即对所有游客请求返回 503——Secret 检查在查缓存之前，缓存里有内容也不会再发出去。
2. **下线 Worker**：`npx wrangler delete`（连同自定义域名路由一起删）。
3. **只摘域名**：在 Cloudflare 后台删 `guest.shenliuyu18.ccwu.cc` 的 DNS 记录/路由，Worker 本体保留待恢复。

怀疑 token 泄漏时：先删 Secret，再在 app 重新登录（若单会话，旧 token 随之失效），确认无异常后再注入新 token 恢复。

## 本地开发

```bash
cd guest-proxy
npm test          # node:test 单测，mock fetch/env/cache，不联网
npx wrangler dev  # 本地起 Worker（限流 binding 本地可能不可用，代码会自动跳过）
```

代码是纯 JS（`src/index.js`），无构建步骤、无依赖。`handleRequest(request, env, ctx, deps)` 的 `deps` 仅供测试注入 mock fetch/cache。

## 已知边界（MVP 有意不做）

- 分页参数（pageSize/offset）在 protobuf body 里，Worker 不解析，限不了单页大小与翻页深度；靠 IP 限流 + 缓存缓解，观察后再决定是否做 protobuf 级限制。
- 帖内图片走 Markdown 里的 CDN URL，不经本代理；游客端能否加载取决于图片 CDN 是否要鉴权，待实测。
- 限流是边缘近似计数、按数据中心分别算，防爬够用，不追求精确。
- 限流 binding 出错时代码选择放行（fail-open），避免配置问题把游客模式整体打挂；代价是那段时间不限流。
