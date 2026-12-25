export interface Timestamp {
  seconds?: string;
  nanos?: number;
}

export interface Model {
  id?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  deletedAt?: Timestamp;
}

export interface BoolValue {
  value?: boolean;
}

export interface UInt64Value {
  value?: string;
}

export interface Int32Value {
  value?: number;
}

export interface StringValue {
  value?: string;
}

export interface Any {
  typeUrl?: string;
  value?: string;
}

export const IdentityStatus = { NORMAL: 0, DELETED: 1, BANNED: 2 } as const;
export const IdentityType = { NORMAL: 0, ADMIN: 1 } as const;
export const UserStatus = { NORMAL: 0, READONLY: 1, BANNED: 2 } as const;
export const UserRole = { NORMAL: 0, ADMIN: 1, SUPERADMIN: 2 } as const;
export const ThreadStatus = { NORMAL: 0, HIDE: 1, COLLAPSED: 2 } as const;
export const PostStatus = { NORMAL: 0, COLLAPSED: 1, KILLED: 2, HIDE: 3 } as const;
export const NotificationType = { THREAD_REPLIED: 0, POST_REPLIED: 1, SYSTEM: 2 } as const;
export const Sort = { ASC: 0, DESC: 1, POPULAR: 2 } as const;
export const LoadDirection = { DOWN: 0, UP: 1 } as const;
export const RateType = { HATE: -1, NORMAL: 0, LIKE: 1 } as const;
export const ReportTarget = { THREAD: 0, POST: 1 } as const;
export const ReportType = { NORMAL: 0, POLITICS: 1, PORN: 2, CONTACT: 3, ABUSE: 4, KY: 5 } as const;
export const LoginChannel = { JACCOUNT: 0, SJTUMAIL: 1 } as const;
export const LoginSource = { IOS: 0, ANDROID: 1, WEB: 2 } as const;

export interface Category {
  model?: Model;
  name?: string;
  rank?: number;
  openTime?: Int32Value;
  closeTime?: Int32Value;
  isAlice?: BoolValue;
  hideInTimeline?: BoolValue;
  disableHate?: BoolValue;
}

export interface Tag {
  model?: Model;
  name?: string;
  color?: string;
  hide?: BoolValue;
  browsable?: BoolValue;
}

export interface Identity {
  model?: Model;
  userId?: string;
  code?: string;
  status?: number;
  type?: number;
  isActive?: boolean;
  remark?: string;
  isSpecial?: boolean;
}

export interface UserFish {
  model?: Model;
  userId?: string;
  fishCount?: number;
}

export interface UserStat {
  userId?: string;
  likedCount?: string;
  threadCount?: string;
  appreciationCount?: string;
}

export interface Setting {
  model?: Model;
  userId?: string;
  filteredWords?: string;
  filteredTagIds?: string;
  inactiveRead?: BoolValue;
  hideBadPosts?: BoolValue;
  hideBadThreads?: BoolValue;
  enablePushNotifications?: BoolValue;
  enableUtilities?: BoolValue;
  filteredCategoryIds?: string;
}

export interface User {
  model?: Model;
  account?: string;
  identities?: Identity[];
  status?: number;
  role?: number;
  setting?: Setting;
  fish?: UserFish;
  stat?: UserStat;
}

export interface Thread {
  model?: Model;
  title?: string;
  categoryId?: string;
  category?: Category;
  tags?: Tag[];
  identityCode?: string;
  content?: string;
  viewCount?: string;
  likeCount?: string;
  hateCount?: string;
  replyCount?: string;
  isTop?: boolean;
  isFav?: boolean;
  isLike?: boolean;
  isHate?: boolean;
  status?: number;
  lastReplyAt?: string;
  identity?: Identity;
  isSage?: boolean;
  isReadOnly?: boolean;
  hideInTimeline?: boolean;
  isAlice?: BoolValue;
  lastRead?: UInt64Value;
  hasRead?: boolean;
  appreciationCount?: string;
  isAppreciated?: boolean;
  canDelete?: boolean;
  hasPopular?: boolean;
  remark?: string;
  preview?: string;
  disableHate?: BoolValue;
  hideReason?: string;
}

export interface UserThreadIdentity {
  model?: Model;
  threadId?: string;
  userId?: string;
  index?: string;
  thread?: Thread;
  user?: User;
  aliceCode?: string;
}

export interface Post {
  model?: Model;
  threadId?: string;
  floor?: string;
  identityCode?: string;
  content?: string;
  likeCount?: string;
  hateCount?: string;
  status?: number;
  replyToPostId?: UInt64Value;
  replyToIdentityCode?: StringValue;
  replyToFloor?: UInt64Value;
  isLike?: boolean;
  isHate?: boolean;
  identity?: Identity;
  replyToPost?: Post;
  thread?: Thread;
  hideIdentity?: BoolValue;
  userThreadIdentityId?: UInt64Value;
  userThreadIdentity?: UserThreadIdentity;
  appreciationCount?: string;
  isAppreciated?: boolean;
  canDelete?: boolean;
  remark?: string;
  hideReason?: string;
  preview?: string;
  disableHate?: BoolValue;
}

export interface SystemMessage {
  model?: Model;
  title?: string;
  body?: string;
  canRebuttal?: BoolValue;
  hasRebuttal?: BoolValue;
  rebuttalRejected?: BoolValue;
  fromThreadId?: UInt64Value;
  fromPostId?: UInt64Value;
  fromThread?: Thread;
  fromPost?: Post;
}

export interface Notification {
  model?: Model;
  userId?: string;
  type?: number;
  sourceId?: UInt64Value;
  source?: Any;
  message?: string;
  count?: string;
  hasRead?: boolean;
  user?: User;
  targetId?: UInt64Value;
  lastUpdateAt?: string;
}

export interface Subscribe {
  model?: Model;
  userId?: string;
  subscribeMention?: BoolValue;
  subscribePost?: BoolValue;
  threadId?: string;
  user?: User;
  thread?: Thread;
}

export interface Punishment {
  model?: Model;
  endAt?: Timestamp;
  userId?: UInt64Value;
  identityId?: UInt64Value;
  type?: number;
  reason?: string;
  categoryId?: UInt64Value;
  fromThreadId?: UInt64Value;
  fromPostId?: UInt64Value;
  fromThread?: Thread;
  fromPost?: Post;
  banUser?: boolean;
  days?: string;
  category?: Category;
  user?: User;
  identity?: Identity;
  announcementThreadId?: string;
}

export interface ThreadsResponse {
  threads?: Thread[];
}

export interface PostsResponse {
  posts?: Post[];
  total?: string;
}

export interface CategoriesResponse {
  categories?: Category[];
}

export interface TagsResponse {
  tags?: Tag[];
}

export interface IdentitiesResponse {
  identities?: Identity[];
}

export interface NotificationResponse {
  notifications?: Notification[];
}

export interface PunishmentsResponse {
  punishments?: Punishment[];
}

export interface QuotaResponse {
  monthlyRemain?: string;
  remain?: string;
}

export interface FishResponse {
  fishCount?: number;
}

export interface UserStatsResponse {
  threadCount?: string;
  postCount?: string;
  gotLikeCount?: string;
  gotHateCount?: string;
  sentLikeCount?: string;
  sentHateCount?: string;
}

export interface CountReply {
  count?: string;
}

export interface OAuthConfigResponse {
  authorizeUrl?: string;
  clientId?: string;
  scopes?: string[];
}

export interface OAuthLoginResponse {
  token?: string;
}

export interface SiteConfig {
  model?: Model;
  userBgUrl?: string;
}

export interface Report {
  model?: Model;
  userId?: string;
  target?: number;
  type?: number;
  targetId?: string;
}

export interface ThreadsQueryRequest {
  last?: string;
  size?: number;
  sort?: number;
  categoryId?: string;
  tagIds?: string[];
}

export interface PostsQueryRequest {
  threadId?: string;
  last?: string;
  top?: string;
  size?: number;
  sort?: number;
  onlyAuthor?: boolean;
  shouldStatistic?: boolean;
}

export interface PostsQueryRequestEx {
  threadId?: string;
  last?: string;
  top?: string;
  size?: number;
  sort?: number;
  onlyAuthor?: boolean;
  direction?: number;
}

export interface NotificationQueryRequest {
  last?: string;
  pageSize?: string;
  onlyUnread?: boolean;
  type?: number;
}

export interface SearchRequest {
  keyword?: string;
  pageSize?: number;
  offset?: number;
}

export interface RateRequest {
  id?: string;
  type?: number;
}

export interface FavRequest {
  id?: string;
  isFav?: boolean;
}

export interface AppreciateRequest {
  id?: string;
  amount?: number;
}

export interface OAuthConfigRequest {
  channel?: number;
  source?: number;
  account?: string;
}

export interface OAuthLoginRequest {
  code?: string;
  channel?: number;
  source?: number;
  webSource?: number;
  account?: string;
}
