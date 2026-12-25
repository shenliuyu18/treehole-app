import test from 'node:test';
import assert from 'node:assert/strict';
import { gateAction, isGuestAllowedRoute } from '../src/auth/gate';

const base = { hydrated: true, hasToken: false, guest: false, segments: ['login'] };

test('regression v1.0.1: guest tapped on login goes home, never torn down', () => {
  // enterGuest() runs before router.replace('/') lands, so the gate first
  // observes guest=true while segments still point at /login.
  assert.equal(gateAction({ ...base, guest: true, segments: ['login'] }), 'to-home');
  // Once navigation lands on the timeline, guest stays.
  assert.equal(gateAction({ ...base, guest: true, segments: ['(tabs)'] }), 'none');
  assert.equal(gateAction({ ...base, guest: true, segments: ['(tabs)', 'index'] }), 'none');
});

test('unauthenticated non-guest is sent to login, except on login itself', () => {
  assert.equal(gateAction({ ...base, segments: ['(tabs)'] }), 'to-login');
  assert.equal(gateAction({ ...base, segments: ['login'] }), 'none');
});

test('guest deep links to account-bound routes bounce home', () => {
  for (const seg of [['compose'], ['identities'], ['my', 'posts'], ['rsa'], ['(tabs)', 'profile'], ['(tabs)', 'notifications']]) {
    assert.equal(gateAction({ ...base, guest: true, segments: seg }), 'to-home', seg.join('/'));
  }
  // Search is guest-accessible: local keyword scan + number jump only use
  // read-only proxy methods (GetLatestThreads/GetThread).
  for (const seg of [['thread', '1'], ['category', '2'], ['tag', '3'], ['boards'], ['settings'], ['(tabs)', 'trend'], ['(tabs)', 'search']]) {
    assert.equal(gateAction({ ...base, guest: true, segments: seg }), 'none', seg.join('/'));
  }
});

test('logged-in user is never redirected; unhydrated waits', () => {
  assert.equal(gateAction({ ...base, hasToken: true, segments: ['(tabs)', 'profile'] }), 'none');
  assert.equal(gateAction({ ...base, hydrated: false, segments: ['(tabs)'] }), 'wait');
});

test('isGuestAllowedRoute root and tabs index', () => {
  assert.equal(isGuestAllowedRoute([]), true);
  assert.equal(isGuestAllowedRoute(['(tabs)']), true);
});
