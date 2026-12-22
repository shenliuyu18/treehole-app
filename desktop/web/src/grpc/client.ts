import { encodeMessage, decodeMessage } from './proto';
import { GrpcWebTransport, type UnaryOptions } from './transport';
import {
  LoadDirection,
  ReportTarget,
  Sort,
  LoginChannel,
  type AppreciateRequest,
  type CategoriesResponse,
  type CountReply,
  type FavRequest,
  type FishResponse,
  type IdentitiesResponse,
  type Identity,
  type Notification,
  type NotificationQueryRequest,
  type NotificationResponse,
  type OAuthConfigRequest,
  type OAuthConfigResponse,
  type OAuthLoginRequest,
  type OAuthLoginResponse,
  type Post,
  type PostsQueryRequest,
  type PostsQueryRequestEx,
  type PostsResponse,
  type PunishmentsResponse,
  type QuotaResponse,
  type RateRequest,
  type Report,
  type SearchRequest,
  type Setting,
  type Subscribe,
  type TagsResponse,
  type Thread,
  type ThreadsQueryRequest,
  type ThreadsResponse,
  type User,
  type UserStatsResponse,
} from './types';

export type CallOptions = Pick<UnaryOptions, 'token' | 'signal' | 'timeoutMs'>;

export const DEFAULT_API_BASE = 'https://proxy.treehole.qaq.ac.cn';

export interface PutThreadInput {
  title?: string;
  categoryId: string;
  tagIds?: string[];
  identityCode: string;
  content: string;
}

export interface PutPostInput {
  threadId: string;
  identityCode: string;
  content: string;
  replyToPostId?: string;
}

export interface PutReportInput {
  target: number;
  targetId: string;
  type?: number;
}

export interface PutSubscribeInput {
  threadId: string;
  subscribeMention?: boolean;
  subscribePost?: boolean;
}

export interface ThreadPostPage {
  threadId: string;
  last?: string;
  top?: string;
  size?: number;
  sort?: number;
  onlyAuthor?: boolean;
  direction?: number;
}

export class TreeHoleClient {
  private readonly transport: GrpcWebTransport;

  constructor(transport: GrpcWebTransport) {
    this.transport = transport;
  }

  private async call<T>(method: string, reqType: string, req: unknown, resType: string, opts: CallOptions = {}): Promise<T> {
    const body = encodeMessage(reqType, (req ?? {}) as Record<string, unknown>);
    const out = await this.transport.unary(method, body, opts);
    return decodeMessage<T>(resType, out);
  }

  ping(opts?: CallOptions) {
    return this.call<Record<string, never>>('Ping', 'EmptyRequest', {}, 'EmptyRequest', opts);
  }

  getOAuthConfig(req: OAuthConfigRequest, opts?: CallOptions) {
    return this.call<OAuthConfigResponse>('GetOAuthConfig', 'OAuthConfigRequest', req, 'OAuthConfigResponse', opts);
  }

  oAuthLogin(req: OAuthLoginRequest, opts?: CallOptions) {
    return this.call<OAuthLoginResponse>('OAuthLogin', 'OAuthLoginRequest', req, 'OAuthLoginResponse', opts);
  }

  requestEmailCode(account: string, source = 2, opts?: CallOptions) {
    return this.getOAuthConfig({ channel: LoginChannel.SJTUMAIL, source, account: account.trim() }, opts);
  }

  loginWithEmail(account: string, code: string, source = 2, opts?: CallOptions) {
    return this.oAuthLogin({ code: code.trim(), channel: LoginChannel.SJTUMAIL, source, account: account.trim() }, opts);
  }

  loginWithJAccount(code: string, source = 2, opts?: CallOptions) {
    return this.oAuthLogin({ code, channel: LoginChannel.JACCOUNT, source }, opts);
  }

  getSiteConfig(opts?: CallOptions) {
    return this.call<{ userBgUrl?: string }>('GetSiteConfig', 'EmptyRequest', {}, 'SiteConfig', opts);
  }

  getProfile(opts?: CallOptions) {
    return this.call<User>('GetProfile', 'EmptyRequest', {}, 'User', opts);
  }

  updateSetting(setting: Setting, opts?: CallOptions) {
    const payload: Setting = {
      filteredWords: setting.filteredWords ?? '',
      filteredTagIds: setting.filteredTagIds ?? '',
      filteredCategoryIds: setting.filteredCategoryIds ?? '',
      inactiveRead: setting.inactiveRead,
      hideBadPosts: setting.hideBadPosts,
      hideBadThreads: setting.hideBadThreads,
      enablePushNotifications: setting.enablePushNotifications,
      enableUtilities: setting.enableUtilities,
    };
    return this.call<Setting>('UpdateSetting', 'Setting', payload, 'Setting', opts);
  }

  checkIn(opts?: CallOptions) {
    return this.call<FishResponse>('CheckIn', 'EmptyRequest', {}, 'FishResponse', opts);
  }

  setActiveIdentity(identityId: string, opts?: CallOptions) {
    return this.call<User>('SetActiveIdentity', 'IDRequest', { id: identityId }, 'User', opts);
  }

  getAllCategories(opts?: CallOptions) {
    return this.call<CategoriesResponse>('GetAllCategories', 'EmptyRequest', {}, 'CategoriesResponse', opts);
  }

  getAllTags(all = true, opts?: CallOptions) {
    return this.call<TagsResponse>('GetAllTags', 'TagsRequest', { all }, 'TagsResponse', opts);
  }

  getBrowsableTags(opts?: CallOptions) {
    return this.call<TagsResponse>('GetBrowsableTags', 'EmptyRequest', {}, 'TagsResponse', opts);
  }

  getLatestThreads(req: ThreadsQueryRequest = {}, opts?: CallOptions) {
    return this.call<ThreadsResponse>('GetLatestThreads', 'ThreadsQueryRequest', { ...req, sort: req.sort ?? Sort.DESC }, 'ThreadsResponse', opts);
  }

  getHottestThreads(req: ThreadsQueryRequest = {}, opts?: CallOptions) {
    return this.call<ThreadsResponse>('GetHottestThreads', 'ThreadsQueryRequest', { ...req, sort: req.sort ?? Sort.POPULAR }, 'ThreadsResponse', opts);
  }

  getUserThreads(req: ThreadsQueryRequest = {}, opts?: CallOptions) {
    return this.call<ThreadsResponse>('GetUserThreads', 'ThreadsQueryRequest', { ...req, sort: req.sort ?? Sort.DESC }, 'ThreadsResponse', opts);
  }

  getUserParticipateThreads(req: ThreadsQueryRequest = {}, opts?: CallOptions) {
    return this.call<ThreadsResponse>('GetUserParticipateThreads', 'ThreadsQueryRequest', { ...req, sort: req.sort ?? Sort.DESC }, 'ThreadsResponse', opts);
  }

  getUserFavThreads(req: ThreadsQueryRequest = {}, opts?: CallOptions) {
    return this.call<ThreadsResponse>('GetUserFavThreads', 'ThreadsQueryRequest', { ...req, sort: req.sort ?? Sort.DESC }, 'ThreadsResponse', opts);
  }

  getUserPosts(req: PostsQueryRequest = {}, opts?: CallOptions) {
    return this.call<PostsResponse>('GetUserPosts', 'PostsQueryRequest', req, 'PostsResponse', opts);
  }

  searchThreads(input: string | { keyword: string; pageSize?: number; offset?: number }, opts?: CallOptions) {
    const req: SearchRequest = typeof input === 'string' ? { keyword: input } : input;
    const keyword = (req.keyword ?? '').trim();
    if (!keyword) throw new Error('search keyword must not be empty');
    return this.call<ThreadsResponse>('SearchThreads', 'SearchRequest', { ...req, keyword }, 'ThreadsResponse', opts);
  }

  getThreadUserIdentities(threadId: string, opts?: CallOptions) {
    return this.call<IdentitiesResponse>('GetThreadUserIdentities', 'Thread', { model: { id: threadId } }, 'IdentitiesResponse', opts);
  }

  putThread(input: PutThreadInput, opts?: CallOptions) {
    return this.call<Thread>(
      'PutThread',
      'Thread',
      {
        title: input.title,
        categoryId: input.categoryId,
        tags: (input.tagIds ?? []).map((id) => ({ model: { id } })),
        identityCode: input.identityCode,
        content: input.content,
      },
      'Thread',
      opts,
    );
  }

  putPost(input: PutPostInput, opts?: CallOptions) {
    return this.call<Post>(
      'PutPost',
      'Post',
      {
        threadId: input.threadId,
        identityCode: input.identityCode,
        content: input.content,
        replyToPostId: input.replyToPostId ? { value: input.replyToPostId } : undefined,
      },
      'Post',
      opts,
    );
  }

  deleteThread(id: string, opts?: CallOptions) {
    return this.call<Record<string, never>>('DeleteThread', 'Thread', { model: { id } }, 'EmptyRequest', opts);
  }

  deletePost(postId: string, opts?: CallOptions) {
    return this.call<Record<string, never>>('DeletePost', 'Post', { model: { id: postId } }, 'EmptyRequest', opts);
  }

  getPost(postId: string, opts?: CallOptions) {
    return this.call<Post>('GetPost', 'Post', { model: { id: postId } }, 'Post', opts);
  }

  putReport(input: PutReportInput, opts?: CallOptions) {
    const payload: Report = {
      target: input.target === ReportTarget.THREAD ? undefined : input.target,
      targetId: input.targetId,
      type: input.type,
    };
    return this.call<Report>('PutReport', 'Report', payload, 'Report', opts);
  }

  getThread(threadId: string, opts: CallOptions & { shouldStatistic?: boolean } = {}) {
    const { shouldStatistic, ...rest } = opts;
    return this.call<Thread>('GetThread', 'PostsQueryRequest', { threadId, shouldStatistic }, 'Thread', rest);
  }

  getThreadPostsEx(input: ThreadPostPage, opts?: CallOptions) {
    const payload: PostsQueryRequestEx = {
      threadId: input.threadId,
      last: input.last,
      top: input.top,
      size: input.size,
      sort: input.sort ?? Sort.ASC,
      onlyAuthor: input.onlyAuthor,
      direction: input.direction ?? LoadDirection.DOWN,
    };
    return this.call<PostsResponse>('GetThreadPostsEx', 'PostsQueryRequestEx', payload, 'PostsResponse', opts);
  }

  rateThread(req: RateRequest, opts?: CallOptions) {
    return this.call<Thread>('RateThread', 'RateRequest', req, 'Thread', opts);
  }

  ratePost(req: RateRequest, opts?: CallOptions) {
    return this.call<Post>('RatePost', 'RateRequest', req, 'Post', opts);
  }

  favThread(req: FavRequest, opts?: CallOptions) {
    return this.call<Thread>('FavThread', 'FavRequest', req, 'Thread', opts);
  }

  appreciateThread(req: AppreciateRequest, opts?: CallOptions) {
    return this.call<Thread>('AppreciateThread', 'AppreciateRequest', { amount: 1, ...req }, 'Thread', opts);
  }

  appreciatePost(req: AppreciateRequest, opts?: CallOptions) {
    return this.call<Post>('AppreciatePost', 'AppreciateRequest', { amount: 1, ...req }, 'Post', opts);
  }

  getUnreadNotificationCount(opts?: CallOptions) {
    return this.call<CountReply>('GetUnreadNotificationCount', 'EmptyRequest', {}, 'CountReply', opts);
  }

  getAllNotifications(req: NotificationQueryRequest = {}, opts?: CallOptions) {
    return this.call<NotificationResponse>('GetAllNotifications', 'NotificationQueryRequest', req, 'NotificationResponse', opts);
  }

  putNotificationRead(notification: Notification, opts?: CallOptions) {
    return this.call<Record<string, never>>(
      'PutNotificationRead',
      'Notification',
      { ...notification, hasRead: true },
      'EmptyRequest',
      opts,
    );
  }

  putAllNotificationRead(opts?: CallOptions) {
    return this.call<Record<string, never>>('PutAllNotificationRead', 'EmptyRequest', {}, 'EmptyRequest', opts);
  }

  getSubscribe(threadId: string, opts?: CallOptions) {
    return this.call<Subscribe>('GetSubscribe', 'Subscribe', { threadId }, 'Subscribe', opts);
  }

  putSubscribe(input: PutSubscribeInput, opts?: CallOptions) {
    const payload: Subscribe = {
      threadId: input.threadId,
      subscribeMention: input.subscribeMention ? { value: true } : undefined,
      subscribePost: input.subscribePost ? { value: true } : undefined,
    };
    return this.call<Subscribe>('PutSubscribe', 'Subscribe', payload, 'Subscribe', opts);
  }

  getCreateIdentityQuota(opts?: CallOptions) {
    return this.call<QuotaResponse>('GetCreateIdentityQuota', 'EmptyRequest', {}, 'QuotaResponse', opts);
  }

  createIdentity(opts?: CallOptions) {
    return this.call<User>('CreateIdentity', 'EmptyRequest', {}, 'User', opts);
  }

  disableIdentity(identityId: string, opts?: CallOptions) {
    const payload: Identity = { model: { id: identityId } };
    return this.call<User>('DisableIdentity', 'Identity', payload, 'User', opts);
  }

  getPunishments(opts?: CallOptions) {
    return this.call<PunishmentsResponse>('GetPunishments', 'EmptyRequest', {}, 'PunishmentsResponse', opts);
  }

  getUserStats(opts?: CallOptions) {
    return this.call<UserStatsResponse>('GetUserStats', 'EmptyRequest', {}, 'UserStatsResponse', opts);
  }
}

export function createClient(host = ((import.meta as any).env?.VITE_API_BASE as string | undefined) || DEFAULT_API_BASE, fetchImpl?: typeof fetch): TreeHoleClient {
  return new TreeHoleClient(new GrpcWebTransport({ host, fetchImpl }));
}
