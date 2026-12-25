import test from 'node:test';
import assert from 'node:assert/strict';
import { computeKeyboardPadding } from '../src/utils/keyboard';

test('edge-to-edge (window does not resize): pad full keyboard minus inset', () => {
  assert.equal(
    computeKeyboardPadding({ keyboardHeight: 300, fullWindowHeight: 800, windowHeight: 800, bottomInset: 24 }),
    276,
  );
});

test('adjustResize already shrank window: no double padding', () => {
  assert.equal(
    computeKeyboardPadding({ keyboardHeight: 300, fullWindowHeight: 800, windowHeight: 500, bottomInset: 24 }),
    0,
  );
});

test('partial resize: pad only the remainder', () => {
  assert.equal(
    computeKeyboardPadding({ keyboardHeight: 300, fullWindowHeight: 800, windowHeight: 650, bottomInset: 0 }),
    150,
  );
});

test('keyboard hidden or tiny: never negative', () => {
  assert.equal(
    computeKeyboardPadding({ keyboardHeight: 0, fullWindowHeight: 800, windowHeight: 800, bottomInset: 24 }),
    0,
  );
  assert.equal(
    computeKeyboardPadding({ keyboardHeight: 20, fullWindowHeight: 800, windowHeight: 800, bottomInset: 24 }),
    0,
  );
});
