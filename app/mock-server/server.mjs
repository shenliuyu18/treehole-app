import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const protobuf = require('protobufjs/light');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'grpc', 'schema.json'), 'utf8'));
const root = protobuf.Root.fromJSON(schema);

const portArgIdx = process.argv.indexOf('--port');
const PORT = portArgIdx > 0 ? Number(process.argv[portArgIdx + 1]) : 8787;
const TOKEN = 'mock-token';

function typeOf(name) {
  return root.lookupType(name);
}
function enc(name, value) {
  return typeOf(name).encode(typeOf(name).fromObject(value)).finish();
}
function dec(name, bytes) {
  return typeOf(name).toObject(typeOf(name).decode(bytes), {
    longs: String,
    enums: Number,
    defaults: false,
    arrays: true,
    objects: true,
  });
}

// ---------- gRPC-Web framing ----------
function encodeFrame(payload, flag = 0) {
  const out = new Uint8Array(5 + payload.byteLength);
  out[0] = flag;
  new DataView(out.buffer).setUint32(1, payload.byteLength, false);
  out.set(payload, 5);
  return out;
}
function parseRequestBody(buf) {
  if (buf.byteLength < 5) return new Uint8Array(0);
  const len = new DataView(buf.buffer, buf.byteOffset, 5).getUint32(1, false);
  return buf.subarray(5, 5 + len);
}
function trailerFrame(text) {
  return encodeFrame(Buffer.from(text, 'utf8'), 0x80);
}

// ---------- seed data ----------
const nowMs = Date.now();
const nowSec = Math.floor(nowMs / 1000);
const ts = (sec) => ({ seconds: String(sec), nanos: 0 });
const nano = (sec) => String(BigInt(sec) * 1000000000n);
const model = (id, createdSec) => ({ id: String(id), createdAt: ts(createdSec), updatedAt: ts(createdSec) });

// Demo RSA key pair so the RSA tool can be exercised end-to-end in the mock.
const demoKey = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
const demoPublicPem = demoKey.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const demoPrivatePem = demoKey.privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
const demoPlain = '亦可赛艇 mock 加密测试';
const demoCipher = crypto.publicEncrypt({ key: demoKey.publicKey, padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.from(demoPlain, 'utf8')).toString('base64');
fs.writeFileSync(path.join(__dirname, '.demo-rsa.json'), JSON.stringify({ publicKey: demoPublicPem, privateKey: demoPrivatePem, plaintext: demoPlain, ciphertext: demoCipher }, null, 2));

const categories = [
  { model: model(1, nowSec - 86400 * 30), name: '学术', rank: 1 },
  { model: model(2, nowSec - 86400 * 30), name: '生活', rank: 2 },
  { model: model(3, nowSec - 86400 * 30), name: '树洞', rank: 3, hideInTimeline: { value: true } },
  { model: model(4, nowSec - 86400 * 30), name: '二手', rank: 4 },
];
const tags = [
  { model: model(1, nowSec - 86400 * 20), name: '干货', color: '3253504' },
  { model: model(2, nowSec - 86400 * 20), name: '求助', color: '1158186' },
  { model: model(3, nowSec - 86400 * 20), name: '深夜食堂', color: '15345749', browsable: { value: true } },
  { model: model(4, nowSec - 86400 * 20), name: '隐藏标签', color: '8421504', hide: { value: true }, browsable: { value: false } },
];
const tagById = new Map(tags.map((t) => [t.model.id, t]));
const catById = new Map(categories.map((c) => [c.model.id, c]));

const myIdentities = [
  { model: model(101, nowSec - 86400 * 10), code: '山茶花', status: 0, type: 0, isActive: true, remark: '常用' },
  { model: model(102, nowSec - 86400 * 8), code: '海盐', status: 0, type: 0, remark: '' },
  { model: model(103, nowSec - 86400 * 6), code: '青柠', status: 0, type: 0, remark: '测试' },
];
const myCodes = new Set(myIdentities.map((i) => i.code));

const threads = [];
const postsByThread = new Map();

function addThread(id, opts) {
  const created = nowSec - opts.ageSec;
  const lastReplyNs = String(BigInt(created + (opts.replyAgoSec ?? 60)) * 1000000000n);
  const t = {
    model: model(id, created),
    title: opts.title,
    categoryId: String(opts.categoryId),
    category: catById.get(String(opts.categoryId)),
    tags: (opts.tagIds ?? []).map((tid) => tagById.get(String(tid))).filter(Boolean),
    identityCode: opts.identityCode,
    content: opts.content,
    viewCount: String(opts.viewCount ?? 100 + id * 7),
    likeCount: String(opts.likeCount ?? 0),
    hateCount: String(opts.hateCount ?? 0),
    replyCount: '0',
    isTop: !!opts.isTop,
    isFav: !!opts.isFav,
    isLike: false,
    isHate: false,
    status: opts.status ?? 0,
    lastReplyAt: lastReplyNs,
    identity: { code: opts.identityCode, status: 0, type: 0 },
    isReadOnly: !!opts.isReadOnly,
    hasRead: !!opts.hasRead,
    appreciationCount: String(opts.appreciationCount ?? 0),
    isAppreciated: false,
    canDelete: myCodes.has(opts.identityCode),
    hideReason: opts.hideReason,
    preview: opts.content.slice(0, 60),
    disableHate: opts.disableHate ? { value: true } : undefined,
  };
  threads.push(t);
  const list = [];
  const n = opts.replies ?? 3;
  for (let f = 1; f <= n; f++) {
    const author = f % 3 === 0 ? opts.identityCode : f % 2 === 0 ? '海盐' : '路人甲';
    const post = {
      model: model(id * 1000 + f, created + f * 30),
      threadId: String(id),
      floor: String(f),
      identityCode: author,
      content: opts.posts?.[f] ?? `第 ${f} 楼的回复内容`,
      likeCount: String((f * 3) % 5),
      hateCount: '0',
      status: 0,
      isLike: false,
      isHate: false,
      identity: { code: author, status: 0, type: 0 },
      appreciationCount: '0',
      canDelete: myCodes.has(author),
    };
    list.push(post);
  }
  t.replyCount = String(list.length);
  if (list.length > 0) {
    t.lastReplyAt = String(BigInt(list[list.length - 1].model.createdAt.seconds) * 1000000000n);
  }
  postsByThread.set(String(id), list);
  return t;
}

addThread(1, {
  title: '欢迎来到亦可赛艇 mock 测试洞',
  categoryId: 1, tagIds: [1], identityCode: '山茶花', ageSec: 7200, replies: 12,
  content: '这是一个用于本地联调的测试主题。\n\n- 支持 Markdown\n- 可以点赞/点踩/感谢/举报/订阅\n\n> 欢迎回帖！',
  likeCount: 15, appreciationCount: 3, isFav: true,
  posts: {
    1: '沙发！',
    2: '测试一下 **Markdown** 渲染。',
    3: '这是一条包含加密内容的回复：\n\n' + demoCipher + '\n\n（用 RSA 工具解密看看）',
    4: '折叠楼层测试：这条回复被折叠了。',
    5: '被删除的楼层。',
    6: '楼主回复：谢谢大家。',
  },
});
addThread(2, {
  title: '【折叠测试】净点踩达到 10 的主题',
  categoryId: 2, tagIds: [2], identityCode: '海盐', ageSec: 3600, replies: 4,
  content: '这条主题有 1 个赞和 12 个踩，开启「折叠点踩过多的主题帖」后会被折叠。',
  likeCount: 1, hateCount: 12,
});
addThread(3, {
  title: '【隐藏测试】此主题已被隐藏',
  categoryId: 2, tagIds: [], identityCode: '青柠', ageSec: 1800, replies: 2,
  content: '这是一条 status=HIDE 的主题。',
  status: 1, hideReason: '含违规内容',
});
addThread(4, {
  title: '【折叠测试】被管理员折叠的主题',
  categoryId: 2, tagIds: [], identityCode: '路人甲', ageSec: 1500, replies: 2,
  content: '这是一条 status=COLLAPSED 的主题。',
  status: 2, hideReason: '被折叠的原因',
});
addThread(5, {
  title: '【只读】本主题已关闭回复',
  categoryId: 1, tagIds: [1], identityCode: '山茶花', ageSec: 1200, replies: 2,
  content: '这是一个只读主题，禁止回复。', isReadOnly: true, isFav: true,
});
addThread(6, {
  title: '【高赞热帖】关于交大食堂的推荐',
  categoryId: 2, tagIds: [3], identityCode: '海盐', ageSec: 900, replies: 8,
  content: '大家觉得哪个食堂最好吃？', likeCount: 30, appreciationCount: 5, isTop: true,
});
addThread(7, {
  title: '【已读】置灰已读主题测试',
  categoryId: 1, tagIds: [1], identityCode: '青柠', ageSec: 800, replies: 3,
  content: '这条主题 hasRead=true，开启置灰已读后会变灰。', hasRead: true,
});
addThread(8, {
  title: '【高踩楼层测试】',
  categoryId: 2, tagIds: [2], identityCode: '路人甲', ageSec: 700, replies: 5,
  content: '回复里有一条净点踩达到 10 的楼层。',
  posts: { 2: '这条楼层有 12 个踩 1 个赞，开启折叠楼层后会被折叠。' },
});
// more filler threads
const fillerTitles = ['期末周生存指南', '选课求助', '图书馆占座现象', '宿舍网速吐槽', '周末去哪玩', '考研还是就业', '社团招新', '自行车被偷了', '外卖推荐', '夜跑搭子', '实验室日常', '校车时刻表', '二手教材出售', '摄影约拍', '求推荐耳机', '食堂新窗口'];
fillerTitles.forEach((title, idx) => {
  addThread(9 + idx, {
    title,
    categoryId: (idx % 4) + 1,
    tagIds: idx % 3 === 0 ? [1] : idx % 3 === 1 ? [2] : [3],
    identityCode: idx % 2 === 0 ? '山茶花' : '路人乙',
    ageSec: 600 - idx * 30,
    replies: 2 + (idx % 4),
    content: title + '：这是测试内容，用于列表分页与搜索。',
    likeCount: idx * 2,
    hateCount: idx % 5,
    appreciationCount: idx % 3,
    isFav: idx % 6 === 0,
  });
});

// post tweaks for fold/kill samples
{
  const list = postsByThread.get('1');
  list[3].status = 1; // collapsed
  list[3].hideReason = '被折叠的楼层';
  list[4].status = 2; // killed
}
{
  const list = postsByThread.get('8');
  list[1].likeCount = '1';
  list[1].hateCount = '12';
}

const me = {
  model: model(9001, nowSec - 86400 * 60),
  account: 'testuser',
  identities: myIdentities,
  status: 0,
  role: 0,
  setting: {
    model: model(9100, nowSec - 86400 * 60),
    userId: '9001',
    filteredWords: '[]',
    filteredTagIds: '[]',
    filteredCategoryIds: '[]',
    inactiveRead: { value: false },
    hideBadPosts: { value: false },
    hideBadThreads: { value: false },
    enablePushNotifications: { value: false },
    enableUtilities: { value: true },
  },
  fish: { model: model(9200, nowSec - 86400 * 60), userId: '9001', fishCount: 12.5 },
  stat: { userId: '9001', likedCount: '3', threadCount: '4', appreciationCount: '2' },
};

const notifications = [
  {
    model: model(501, nowSec - 300),
    userId: '9001',
    type: 0,
    sourceId: { value: '1' },
    source: { typeUrl: 'type.googleapis.com/model.Thread', value: enc('Thread', threads[0]) },
    message: '有人回复了你的主题',
    count: '2',
    hasRead: false,
    targetId: { value: '3' },
    lastUpdateAt: nano(nowSec - 300),
  },
  {
    model: model(502, nowSec - 600),
    userId: '9001',
    type: 1,
    sourceId: { value: '1006' },
    source: { typeUrl: 'type.googleapis.com/model.Post', value: enc('Post', postsByThread.get('1')[5]) },
    message: '有人回复了你的回复',
    count: '1',
    hasRead: false,
    targetId: { value: '1' },
    lastUpdateAt: nano(nowSec - 600),
  },
  {
    model: model(503, nowSec - 900),
    userId: '9001',
    type: 2,
    sourceId: { value: '1' },
    source: {
      typeUrl: 'type.googleapis.com/model.SystemMessage',
      value: enc('SystemMessage', {
        model: model(503, nowSec - 900),
        title: '系统通知',
        body: '欢迎使用亦可赛艇！这是 mock 系统消息。',
        fromThreadId: { value: '1' },
      }),
    },
    message: '系统消息',
    count: '1',
    hasRead: true,
    targetId: { value: '1' },
    lastUpdateAt: nano(nowSec - 900),
  },
];

const subscriptions = new Map([['1', { subscribeMention: { value: true }, subscribePost: { value: false } }]]);
const reports = [];
let nextThreadId = 100;
let nextPostId = 90000;
let nextIdentityId = 200;
let checkedInDate = null;
const emailCodes = new Map();

// ---------- helpers ----------
function findThread(id) {
  return threads.find((t) => t.model.id === String(id));
}
function findPost(threadId, postId) {
  const list = postsByThread.get(String(threadId));
  return list ? list.find((p) => p.model.id === String(postId)) : undefined;
}
function findPostById(postId) {
  for (const [tid, list] of postsByThread) {
    const p = list.find((x) => x.model.id === String(postId));
    if (p) return { threadId: tid, post: p };
  }
  return undefined;
}
function recalcThread(thread) {
  const list = postsByThread.get(thread.model.id) || [];
  thread.replyCount = String(list.length);
  const last = list[list.length - 1];
  if (last?.model?.createdAt?.seconds) thread.lastReplyAt = String(BigInt(last.model.createdAt.seconds) * 1000000000n);
}
function fail(code, message) {
  const err = new Error(message);
  err.grpcCode = code;
  throw err;
}
function requireAuth(req) {
  const token = req.headers['authorization'];
  if (!token) fail(3, 'missing metadata');
  if (token !== TOKEN) fail(16, 'invalid token');
}
function pageThreads(all, req) {
  const size = Number(req.size || 20);
  const last = req.last && req.last !== '0' ? BigInt(req.last) : null;
  let list = all.filter((t) => !t.model.deletedAt);
  if (req.categoryId && req.categoryId !== '0') list = list.filter((t) => t.categoryId === String(req.categoryId));
  if (req.tagIds && req.tagIds.length) {
    const ids = new Set(req.tagIds.map(String));
    list = list.filter((t) => (t.tags || []).some((tg) => ids.has(tg.model.id)));
  }
  if (Number(req.sort) === 2) {
    // popular: offset based via last
    const offset = req.last && req.last !== '0' ? Number(req.last) : 0;
    const sorted = [...list].sort((a, b) => {
      const score = (t) => Number(t.likeCount) * 3 + Number(t.replyCount) * 2 + (t.isTop ? 100 : 0);
      return score(b) - score(a);
    });
    return { threads: sorted.slice(offset, offset + size) };
  }
  // latest: cursor by lastReplyAt desc
  list = [...list].sort((a, b) => (BigInt(b.lastReplyAt) > BigInt(a.lastReplyAt) ? 1 : -1));
  if (last !== null) list = list.filter((t) => BigInt(t.lastReplyAt) < last);
  return { threads: list.slice(0, size) };
}

// ---------- RPC handlers ----------
const handlers = {
  Ping: () => ({}),
  GetOAuthConfig: (req) => {
    if (Number(req.channel) === 1) {
      const account = String(req.account || '').trim();
      if (!account) fail(3, 'account required');
      emailCodes.set(account, '123456');
      console.log(`[mock] email verification code for ${account}: 123456`);
    }
    return { authorizeUrl: 'https://jaccount.sjtu.edu.cn/oauth2/authorize', clientId: 'mock-client-id', scopes: ['basic'] };
  },
  OAuthLogin: (req) => {
    const code = String(req.code || '').trim();
    if (!code) fail(3, 'missing code');
    if (Number(req.channel) === 1) {
      const account = String(req.account || '').trim();
      const expect = emailCodes.get(account);
      if (!expect || expect !== code) fail(16, 'invalid verification code');
      emailCodes.delete(account);
    }
    return { token: TOKEN };
  },
  GetSiteConfig: () => ({ model: model(1, nowSec - 86400) }),
  GetProfile: () => me,
  UpdateSetting: (req) => {
    me.setting = { ...me.setting, ...req, userId: '9001', model: me.setting.model };
    return me.setting;
  },
  CheckIn: () => {
    const today = new Date().toISOString().slice(0, 10);
    if (checkedInDate !== today) {
      checkedInDate = today;
      me.fish.fishCount = Math.round((me.fish.fishCount + 1) * 10) / 10;
    }
    return { fishCount: me.fish.fishCount };
  },
  SetActiveIdentity: (req) => {
    const target = myIdentities.find((i) => i.model.id === String(req.id));
    if (!target) fail(5, 'identity not found');
    myIdentities.forEach((i) => (i.isActive = i === target));
    return me;
  },
  GetAllCategories: () => ({ categories }),
  GetAllTags: (req) => ({ tags: req.all === false ? tags.filter((t) => !t.hide?.value) : tags }),
  GetBrowsableTags: () => ({ tags: tags.filter((t) => t.browsable?.value !== false) }),
  GetLatestThreads: (req) => pageThreads(threads, { ...req, sort: 1 }),
  GetHottestThreads: (req) => pageThreads(threads, { ...req, sort: 2 }),
  GetUserThreads: (req) => pageThreads(threads.filter((t) => myCodes.has(t.identityCode)), { ...req, sort: 1 }),
  GetUserParticipateThreads: (req) => {
    const mine = threads.filter((t) => (postsByThread.get(t.model.id) || []).some((p) => myCodes.has(p.identityCode)));
    return pageThreads(mine, { ...req, sort: 1 });
  },
  GetUserFavThreads: (req) => pageThreads(threads.filter((t) => t.isFav), { ...req, sort: 1 }),
  GetUserPosts: (req) => {
    const list = [];
    for (const t of threads) {
      for (const p of postsByThread.get(t.model.id) || []) {
        if (myCodes.has(p.identityCode)) list.push({ ...p, thread: t, threadId: t.model.id });
      }
    }
    list.sort((a, b) => Number(b.model.createdAt.seconds) - Number(a.model.createdAt.seconds));
    const offset = req.last ? Number(req.last) : 0;
    const size = Number(req.size || 20);
    return { posts: list.slice(offset, offset + size), total: String(list.length) };
  },
  SearchThreads: (req) => {
    const kw = String(req.keyword || '').trim();
    const offset = Number(req.offset || 0);
    const size = Number(req.pageSize || 20);
    let list = threads.filter((t) => !t.model.deletedAt);
    const idMatch = kw.match(/^#(\d+)$/);
    if (idMatch) list = list.filter((t) => t.model.id === idMatch[1]);
    else list = list.filter((t) => (t.title || '').includes(kw) || (t.content || '').includes(kw));
    list = [...list].sort((a, b) => (BigInt(b.lastReplyAt) > BigInt(a.lastReplyAt) ? 1 : -1));
    return { threads: list.slice(offset, offset + size) };
  },
  GetThreadUserIdentities: (req) => {
    const tid = req.model?.id;
    const list = postsByThread.get(String(tid)) || [];
    const codes = new Set([findThread(tid)?.identityCode, ...list.map((p) => p.identityCode)]);
    return { identities: myIdentities.filter((i) => codes.has(i.code)) };
  },
  PutThread: (req) => {
    const id = String(++nextThreadId);
    const active = myIdentities.find((i) => i.isActive) || myIdentities[0];
    const tagIds = (req.tags || []).map((t) => t.model?.id).filter(Boolean);
    const t = addThread(Number(id), {
      title: req.title || '无标题',
      categoryId: req.categoryId || '1',
      tagIds,
      identityCode: req.identityCode || active.code,
      ageSec: 0,
      replies: 0,
      content: req.content || '',
    });
    t.model = model(id, nowSec);
    t.lastReplyAt = String(BigInt(nowSec) * 1000000000n);
    postsByThread.set(id, []);
    return t;
  },
  PutPost: (req) => {
    const tid = String(req.threadId);
    const t = findThread(tid);
    if (!t) fail(5, 'thread not found');
    if (t.isReadOnly) fail(9, 'thread is read only');
    const list = postsByThread.get(tid) || [];
    const floor = list.length + 1;
    const active = myIdentities.find((i) => i.isActive) || myIdentities[0];
    const author = req.identityCode || active.code;
    const post = {
      model: model(++nextPostId, nowSec),
      threadId: tid,
      floor: String(floor),
      identityCode: author,
      content: req.content || '',
      likeCount: '0',
      hateCount: '0',
      status: 0,
      isLike: false,
      isHate: false,
      identity: { code: author, status: 0, type: 0 },
      appreciationCount: '0',
      canDelete: true,
    };
    if (req.replyToPostId?.value) {
      post.replyToPostId = { value: String(req.replyToPostId.value) };
      const target = list.find((p) => p.model.id === String(req.replyToPostId.value));
      if (target) {
        post.replyToFloor = { value: target.floor };
        post.replyToIdentityCode = { value: target.identityCode };
        post.replyToPost = target;
      }
    }
    list.push(post);
    postsByThread.set(tid, list);
    recalcThread(t);
    return post;
  },
  DeleteThread: (req) => {
    const id = req.model?.id;
    const t = findThread(id);
    if (t) t.model.deletedAt = ts(nowSec);
    return {};
  },
  DeletePost: (req) => {
    const id = req.model?.id;
    const found = findPostById(id);
    if (found) found.post.status = 2;
    return {};
  },
  GetPost: (req) => findPostById(req.model?.id)?.post || fail(5, 'post not found'),
  PutReport: (req) => {
    const report = { ...req, model: model(++nextPostId, nowSec), userId: '9001' };
    reports.push(report);
    return report;
  },
  GetThread: (req) => {
    const t = findThread(req.threadId);
    if (!t) fail(5, 'thread not found');
    if (req.shouldStatistic) t.viewCount = String(Number(t.viewCount) + 1);
    return t;
  },
  GetThreadPostsEx: (req) => {
    const tid = String(req.threadId);
    const t = findThread(tid);
    if (!t) fail(5, 'thread not found');
    let list = [...(postsByThread.get(tid) || [])];
    if (req.onlyAuthor) list = list.filter((p) => p.identityCode === t.identityCode);
    const size = Number(req.size || 15);
    const top = req.top && req.top !== '0' ? BigInt(req.top) : null;
    const last = req.last && req.last !== '0' ? BigInt(req.last) : null;
    let picked;
    if (Number(req.direction) === 1) {
      // UP: floors strictly below top, nearest ones first, return ascending
      let cand = top !== null ? list.filter((p) => BigInt(p.floor) < top) : list;
      cand.sort((a, b) => Number(BigInt(b.floor) - BigInt(a.floor)));
      picked = cand.slice(0, size).sort((a, b) => Number(BigInt(a.floor) - BigInt(b.floor)));
    } else {
      // DOWN: floors strictly above last, ascending; with a non-zero top anchor and no last, start at top
      let cand;
      if (last !== null) {
        cand = list.filter((p) => BigInt(p.floor) > last);
        cand.sort((a, b) => Number(BigInt(a.floor) - BigInt(b.floor)));
        picked = cand.slice(0, size);
      } else if (top !== null) {
        cand = list.filter((p) => BigInt(p.floor) >= top);
        cand.sort((a, b) => Number(BigInt(a.floor) - BigInt(b.floor)));
        picked = cand.slice(0, size);
      } else {
        cand = [...list].sort((a, b) => Number(BigInt(a.floor) - BigInt(b.floor)));
        picked = cand.slice(0, size);
      }
    }
    if (Number(req.sort) === 1) picked = [...picked].sort((a, b) => Number(BigInt(b.floor) - BigInt(a.floor)));
    return { posts: picked, total: String(list.length) };
  },
  RateThread: (req) => {
    const t = findThread(req.id);
    if (!t) fail(5, 'thread not found');
    const type = Number(req.type || 0);
    const prev = t.isLike ? 1 : t.isHate ? -1 : 0;
    if (prev === 1) t.likeCount = String(Math.max(0, Number(t.likeCount) - 1));
    if (prev === -1) t.hateCount = String(Math.max(0, Number(t.hateCount) - 1));
    t.isLike = type === 1;
    t.isHate = type === -1;
    if (type === 1) t.likeCount = String(Number(t.likeCount) + 1);
    if (type === -1) t.hateCount = String(Number(t.hateCount) + 1);
    return t;
  },
  RatePost: (req) => {
    const found = findPostById(req.id);
    if (!found) fail(5, 'post not found');
    const p = found.post;
    const type = Number(req.type || 0);
    const prev = p.isLike ? 1 : p.isHate ? -1 : 0;
    if (prev === 1) p.likeCount = String(Math.max(0, Number(p.likeCount) - 1));
    if (prev === -1) p.hateCount = String(Math.max(0, Number(p.hateCount) - 1));
    p.isLike = type === 1;
    p.isHate = type === -1;
    if (type === 1) p.likeCount = String(Number(p.likeCount) + 1);
    if (type === -1) p.hateCount = String(Number(p.hateCount) + 1);
    return p;
  },
  FavThread: (req) => {
    const t = findThread(req.id);
    if (!t) fail(5, 'thread not found');
    t.isFav = !!req.isFav;
    return t;
  },
  AppreciateThread: (req) => {
    const t = findThread(req.id);
    if (!t) fail(5, 'thread not found');
    if (Number(me.fish.fishCount) < 1) fail(9, 'insufficient fish');
    me.fish.fishCount = Math.round((me.fish.fishCount - (req.amount || 1)) * 10) / 10;
    t.appreciationCount = String(Number(t.appreciationCount || 0) + (req.amount || 1));
    t.isAppreciated = true;
    return t;
  },
  AppreciatePost: (req) => {
    const found = findPostById(req.id);
    if (!found) fail(5, 'post not found');
    if (Number(me.fish.fishCount) < 1) fail(9, 'insufficient fish');
    me.fish.fishCount = Math.round((me.fish.fishCount - (req.amount || 1)) * 10) / 10;
    found.post.appreciationCount = String(Number(found.post.appreciationCount || 0) + (req.amount || 1));
    found.post.isAppreciated = true;
    return found.post;
  },
  GetUnreadNotificationCount: () => ({ count: String(notifications.filter((n) => !n.hasRead).length) }),
  GetAllNotifications: (req) => {
    const size = Number(req.pageSize || 10);
    let list = notifications.filter((n) => (req.onlyUnread ? !n.hasRead : true));
    if (req.type !== undefined && req.type !== 0) list = list.filter((n) => n.type === Number(req.type));
    list = [...list].sort((a, b) => (BigInt(b.lastUpdateAt) > BigInt(a.lastUpdateAt) ? 1 : -1));
    if (req.last && req.last !== '0') list = list.filter((n) => BigInt(n.lastUpdateAt) < BigInt(req.last));
    return { notifications: list.slice(0, size) };
  },
  PutNotificationRead: (req) => {
    const id = req.model?.id;
    const n = notifications.find((x) => x.model.id === String(id));
    if (n) n.hasRead = true;
    return {};
  },
  PutAllNotificationRead: () => {
    notifications.forEach((n) => (n.hasRead = true));
    return {};
  },
  GetSubscribe: (req) => {
    const tid = String(req.threadId);
    const sub = subscriptions.get(tid);
    return {
      model: model(tid, nowSec),
      threadId: tid,
      subscribeMention: sub?.subscribeMention || { value: false },
      subscribePost: sub?.subscribePost || { value: false },
    };
  },
  PutSubscribe: (req) => {
    const tid = String(req.threadId);
    const sub = {
      subscribeMention: req.subscribeMention ? { value: true } : { value: false },
      subscribePost: req.subscribePost ? { value: true } : { value: false },
    };
    if (sub.subscribeMention.value || sub.subscribePost.value) subscriptions.set(tid, sub);
    else subscriptions.delete(tid);
    return { model: model(tid, nowSec), threadId: tid, ...sub };
  },
  GetCreateIdentityQuota: () => ({ monthlyRemain: '2', remain: '2' }),
  CreateIdentity: () => {
    const code = '新身份' + nextIdentityId;
    myIdentities.push({ model: model(++nextIdentityId, nowSec), code, status: 0, type: 0, remark: '' });
    return me;
  },
  DisableIdentity: (req) => {
    const id = req.model?.id;
    const idx = myIdentities.findIndex((i) => i.model.id === String(id));
    if (idx >= 0) myIdentities.splice(idx, 1);
    return me;
  },
  GetPunishments: () => ({ punishments: [] }),
  GetUserStats: () => {
    let postCount = 0;
    let sentLike = 0;
    let sentHate = 0;
    for (const t of threads) {
      if (myCodes.has(t.identityCode)) sentLike += Number(t.likeCount) * 0;
      for (const p of postsByThread.get(t.model.id) || []) {
        if (myCodes.has(p.identityCode)) {
          postCount++;
          if (p.isLike) sentLike++;
          if (p.isHate) sentHate++;
        }
      }
    }
    return {
      threadCount: String(threads.filter((t) => myCodes.has(t.identityCode)).length),
      postCount: String(postCount),
      gotLikeCount: '18',
      gotHateCount: '2',
      sentLikeCount: String(sentLike),
      sentHateCount: String(sentHate),
    };
  },
};

// request/response type table (subset used by the client)
const RPC_TYPES = {
  Ping: ['EmptyRequest', 'EmptyRequest'],
  GetOAuthConfig: ['OAuthConfigRequest', 'OAuthConfigResponse'],
  OAuthLogin: ['OAuthLoginRequest', 'OAuthLoginResponse'],
  GetSiteConfig: ['EmptyRequest', 'SiteConfig'],
  GetProfile: ['EmptyRequest', 'User'],
  UpdateSetting: ['Setting', 'Setting'],
  CheckIn: ['EmptyRequest', 'FishResponse'],
  SetActiveIdentity: ['IDRequest', 'User'],
  GetAllCategories: ['EmptyRequest', 'CategoriesResponse'],
  GetAllTags: ['TagsRequest', 'TagsResponse'],
  GetBrowsableTags: ['EmptyRequest', 'TagsResponse'],
  GetLatestThreads: ['ThreadsQueryRequest', 'ThreadsResponse'],
  GetHottestThreads: ['ThreadsQueryRequest', 'ThreadsResponse'],
  GetUserThreads: ['ThreadsQueryRequest', 'ThreadsResponse'],
  GetUserParticipateThreads: ['ThreadsQueryRequest', 'ThreadsResponse'],
  GetUserFavThreads: ['ThreadsQueryRequest', 'ThreadsResponse'],
  GetUserPosts: ['PostsQueryRequest', 'PostsResponse'],
  SearchThreads: ['SearchRequest', 'ThreadsResponse'],
  GetThreadUserIdentities: ['Thread', 'IdentitiesResponse'],
  PutThread: ['Thread', 'Thread'],
  PutPost: ['Post', 'Post'],
  DeleteThread: ['Thread', 'EmptyRequest'],
  DeletePost: ['Post', 'EmptyRequest'],
  GetPost: ['Post', 'Post'],
  PutReport: ['Report', 'Report'],
  GetThread: ['PostsQueryRequest', 'Thread'],
  GetThreadPostsEx: ['PostsQueryRequestEx', 'PostsResponse'],
  RateThread: ['RateRequest', 'Thread'],
  RatePost: ['RateRequest', 'Post'],
  FavThread: ['FavRequest', 'Thread'],
  AppreciateThread: ['AppreciateRequest', 'Thread'],
  AppreciatePost: ['AppreciateRequest', 'Post'],
  GetUnreadNotificationCount: ['EmptyRequest', 'CountReply'],
  GetAllNotifications: ['NotificationQueryRequest', 'NotificationResponse'],
  PutNotificationRead: ['Notification', 'EmptyRequest'],
  PutAllNotificationRead: ['EmptyRequest', 'EmptyRequest'],
  GetSubscribe: ['Subscribe', 'Subscribe'],
  PutSubscribe: ['Subscribe', 'Subscribe'],
  GetCreateIdentityQuota: ['EmptyRequest', 'QuotaResponse'],
  CreateIdentity: ['EmptyRequest', 'User'],
  DisableIdentity: ['Identity', 'User'],
  GetPunishments: ['EmptyRequest', 'PunishmentsResponse'],
  GetUserStats: ['EmptyRequest', 'UserStatsResponse'],
};

const PUBLIC_METHODS = new Set(['Ping', 'GetOAuthConfig', 'OAuthLogin']);

function sendGrpc(res, status, message, dataPayload) {
  const frames = [];
  if (dataPayload) frames.push(encodeFrame(dataPayload, 0));
  const trailer = `grpc-status:${status}\r\ngrpc-message:${message ? encodeURIComponent(message) : ''}\r\n`;
  frames.push(trailerFrame(trailer));
  const body = Buffer.concat(frames.map((f) => Buffer.from(f)));
  res.writeHead(200, {
    'content-type': 'application/grpc-web+proto',
    'access-control-allow-origin': '*',
    'access-control-expose-headers': 'grpc-status,grpc-message',
    'content-length': body.byteLength,
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'POST, GET, OPTIONS',
      'access-control-allow-headers': 'content-type, x-grpc-web, x-user-agent, authorization',
      'access-control-max-age': '600',
    });
    res.end();
    return;
  }
  if (req.method === 'GET' && req.url === '/__health') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify({ ok: true, threads: threads.length }));
    return;
  }
  const m = req.url?.match(/^\/model\.TreeHole\/(\w+)$/);
  if (req.method !== 'POST' || !m) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
    return;
  }
  const method = m[1];
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    try {
      const body = Buffer.concat(chunks);
      const payload = parseRequestBody(new Uint8Array(body.buffer, body.byteOffset, body.byteLength));
      const spec = RPC_TYPES[method];
      if (!spec) return sendGrpc(res, 12, `unknown method ${method}`);
      if (!PUBLIC_METHODS.has(method)) requireAuth(req);
      const request = dec(spec[0], payload);
      console.log(`[mock] ${method}`, JSON.stringify(request).slice(0, 160));
      const result = handlers[method](request);
      sendGrpc(res, 0, '', enc(spec[1], result));
    } catch (err) {
      const code = err?.grpcCode ?? 13;
      console.log(`[mock] ${method} ERROR ${code} ${err?.message}`);
      sendGrpc(res, code, err?.message || 'internal error');
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[mock] TreeHole mock gRPC-Web server on http://127.0.0.1:${PORT}`);
  console.log(`[mock] token: ${TOKEN}; demo RSA key saved to mock-server/.demo-rsa.json`);
});
