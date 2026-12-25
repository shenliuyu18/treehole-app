// Pure AuthGate decision logic, extracted for regression tests.
//
// Bug history (v1.0.1): tapping "先看看（游客预览）" on the login screen
// called enterGuest() then router.replace('/'). The gate effect ran while
// segments still pointed at /login, saw guest-on-login, and exited guest
// mode — bouncing the user straight back to the login screen. Guest mode
// must therefore never be torn down just for being on /login; instead the
// gate redirects a guest on /login to the timeline (same destination the
// guest button navigates to). Leaving guest mode to actually log in goes
// through the banner, which exits guest before replacing to /login.

export type GateAction = 'wait' | 'none' | 'to-login' | 'to-home';

export interface GateState {
  hydrated: boolean;
  hasToken: boolean;
  guest: boolean;
  segments: string[];
}

// Routes a guest may open: public feeds, search (keyword local scan and
// thread-number jump over the read-only guest proxy), boards/categories/
// tags, read-only thread detail, and settings (theme only). Everything
// account-bound (compose, identities, my/*, rsa, notifications/profile
// tabs) is bounced back to the timeline even via deep link.
export function isGuestAllowedRoute(segments: string[]): boolean {
  const [first, second] = segments;
  if (!first) return true;
  if (first === '(tabs)') return !second || second === 'index' || second === 'trend' || second === 'search';
  return ['thread', 'category', 'tag', 'boards', 'settings', 'login'].includes(first);
}

export function gateAction({ hydrated, hasToken, guest, segments }: GateState): GateAction {
  if (!hydrated) return 'wait';
  const onLogin = segments[0] === 'login';
  if (guest && onLogin) return 'to-home';
  if (!hasToken && !guest && !onLogin) return 'to-login';
  if (guest && !isGuestAllowedRoute(segments)) return 'to-home';
  return 'none';
}
