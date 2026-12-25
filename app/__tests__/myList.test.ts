import test from 'node:test';
import assert from 'node:assert/strict';
import { myListTitle } from '../src/utils/myList';

test('my/[type] header title matches the profile entry tapped', () => {
  assert.equal(myListTitle('threads'), '我发的帖');
  assert.equal(myListTitle('favorites'), '我的收藏');
  assert.equal(myListTitle('participate'), '我参与的');
  assert.equal(myListTitle('posts'), '我的回复');
});

test('unknown or missing type falls back to 我的', () => {
  assert.equal(myListTitle('nope'), '我的');
  assert.equal(myListTitle(undefined), '我的');
  assert.equal(myListTitle(null), '我的');
});
