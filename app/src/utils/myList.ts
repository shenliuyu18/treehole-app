// Header titles for the shared my/[type] screen. The four profile entries
// (我发的帖 / 我的收藏 / 我参与的 / 我的回复) all route to my/[type], so the
// title must come from the type param instead of a static '我的'.
const MY_LIST_TITLES: Record<string, string> = {
  threads: '我发的帖',
  favorites: '我的收藏',
  participate: '我参与的',
  posts: '我的回复',
};

export function myListTitle(type: unknown): string {
  return MY_LIST_TITLES[String(type ?? '')] ?? '我的';
}
