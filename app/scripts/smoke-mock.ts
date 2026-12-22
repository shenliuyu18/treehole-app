import assert from 'node:assert/strict';
import { createClient } from '../src/grpc/client';

async function main() {
  const host = process.env.MOCK_HOST || 'http://127.0.0.1:8787';
  const client = createClient(host);
  const token = 'mock-token';
  const t = { token };

  await client.ping();
  const cfg = await client.getOAuthConfig({ channel: 0, source: 2 });
  assert.equal(cfg.clientId, 'mock-client-id');

  await client.requestEmailCode('tester', 1);
  const login = await client.loginWithEmail('tester', '123456', 1);
  assert.equal(login.token, token);

  const me = await client.getProfile(t);
  assert.equal(me.account, 'testuser');
  assert.equal(me.identities?.length, 3);

  const latest = await client.getLatestThreads({ last: '0', size: 5 }, t);
  assert.equal(latest.threads?.length, 5);
  const hot = await client.getHottestThreads({ last: '0', size: 5 }, t);
  assert.ok((hot.threads?.length ?? 0) > 0);

  const cats = await client.getAllCategories(t);
  assert.equal(cats.categories?.length, 4);
  const tags = await client.getBrowsableTags(t);
  assert.equal(tags.tags?.length, 3);

  const thread = await client.getThread('1', { ...t, shouldStatistic: true });
  assert.equal(thread.title, '欢迎来到亦可赛艇 mock 测试洞');
  const posts = await client.getThreadPostsEx({ threadId: '1', top: '0', last: '0', size: 15, sort: 0, direction: 0 }, t);
  assert.equal(posts.posts?.length, 12);
  assert.equal(posts.posts?.[0].floor, '1');

  const up = await client.getThreadPostsEx({ threadId: '1', top: '6', last: '12', size: 5, sort: 0, direction: 1 }, t);
  assert.deepEqual(up.posts?.map((p) => p.floor), ['1', '2', '3', '4', '5']);

  const rated = await client.rateThread({ id: '1', type: 1 }, t);
  assert.equal(rated.isLike, true);
  const hated = await client.rateThread({ id: '1', type: -1 }, t);
  assert.equal(hated.isHate, true);
  assert.equal(hated.isLike, false);

  const postRated = await client.ratePost({ id: posts.posts![0].model!.id!, type: 1 }, t);
  assert.equal(postRated.isLike, true);

  const faved = await client.favThread({ id: '1', isFav: false }, t);
  assert.equal(faved.isFav, false);
  const app = await client.appreciateThread({ id: '1', amount: 1 }, t);
  assert.ok(Number(app.appreciationCount) >= 4);

  const report = await client.putReport({ target: 0, targetId: '1' }, t);
  assert.equal(report.targetId, '1');

  const sub = await client.putSubscribe({ threadId: '2', subscribeMention: true }, t);
  assert.equal(sub.subscribeMention?.value, true);
  const subGet = await client.getSubscribe('2', t);
  assert.equal(subGet.subscribeMention?.value, true);

  const unread = await client.getUnreadNotificationCount(t);
  assert.equal(unread.count, '2');
  const notifs = await client.getAllNotifications({ last: '0', pageSize: '10' }, t);
  assert.equal(notifs.notifications?.length, 3);
  await client.putNotificationRead(notifs.notifications![0], t);
  assert.equal((await client.getUnreadNotificationCount(t)).count, '1');
  await client.putAllNotificationRead(t);
  assert.equal((await client.getUnreadNotificationCount(t)).count, '0');

  const searched = await client.searchThreads({ keyword: '食堂' }, t);
  assert.ok((searched.threads?.length ?? 0) >= 1);

  const setting = await client.updateSetting({ filteredWords: '["广告"]', hideBadThreads: { value: true } }, t);
  assert.equal(setting.filteredWords, '["广告"]');
  assert.equal(setting.hideBadThreads?.value, true);

  const created = await client.putThread({ title: '新帖测试', categoryId: '1', tagIds: ['1'], identityCode: '山茶花', content: '正文' }, t);
  assert.ok(created.model?.id);
  const newPost = await client.putPost({ threadId: created.model!.id!, identityCode: '山茶花', content: '回帖测试' }, t);
  assert.equal(newPost.floor, '1');
  const replyPost = await client.putPost({ threadId: created.model!.id!, identityCode: '海盐', content: '引用回复', replyToPostId: newPost.model!.id! }, t);
  assert.equal(replyPost.replyToFloor?.value, '1');

  const quota = await client.getCreateIdentityQuota(t);
  assert.equal(quota.remain, '2');
  const withNewIdentity = await client.createIdentity(t);
  assert.equal(withNewIdentity.identities?.length, 4);
  const afterDisable = await client.disableIdentity(withNewIdentity.identities![3].model!.id!, t);
  assert.equal(afterDisable.identities?.length, 3);

  const stats = await client.getUserStats(t);
  assert.ok(Number(stats.threadCount) > 0);

  await client.deletePost(replyPost.model!.id!, t);
  const deletedPost = await client.getPost(replyPost.model!.id!, t);
  assert.equal(deletedPost.status, 2);
  await client.deleteThread(created.model!.id!, t);

  const userThreads = await client.getUserThreads({ last: '0', size: 20 }, t);
  assert.ok((userThreads.threads?.length ?? 0) > 0);
  const participate = await client.getUserParticipateThreads({ last: '0', size: 20 }, t);
  assert.ok((participate.threads?.length ?? 0) > 0);
  const userPosts = await client.getUserPosts({ size: 20 }, t);
  assert.ok((userPosts.posts?.length ?? 0) > 0);

  const fish = await client.checkIn(t);
  assert.ok(fish.fishCount !== undefined);

  const identities = await client.getThreadUserIdentities('1', t);
  assert.ok((identities.identities?.length ?? 0) > 0);

  console.log('mock smoke OK');
}

main().catch((err) => {
  console.error('mock smoke FAILED', err);
  process.exit(1);
});
