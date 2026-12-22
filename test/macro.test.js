import test from 'node:test';
import assert from 'node:assert/strict';
import { compileSequence, parseSequence, LIMITS } from '../lib/macro.js';
import { resolveKeyCode } from '../lib/keys.js';

test('key names resolve to macOS virtual key codes including modifiers', () => {
  assert.equal(resolveKeyCode('w'), 13);
  assert.equal(resolveKeyCode(' W '), 13);
  assert.equal(resolveKeyCode('escape'), 53);
  assert.equal(resolveKeyCode('leftshift'), 56);
  assert.equal(resolveKeyCode('code' in {} ? 'x' : 'space'), 49);
  assert.equal(resolveKeyCode(13), 13);
  assert.throws(() => resolveKeyCode('not-a-key'), /unknown key/);
  assert.throws(() => resolveKeyCode(999), /integer from 0 to 127/);
});

test('wait, keys and mouse move compile with a bounded duration', () => {
  const result = compileSequence(JSON.stringify([
    { type: 'keyDown', key: 'w' },
    { type: 'wait', ms: 500 },
    { type: 'mouseMove', dx: 120, dy: -30, durationMs: 320 },
    { type: 'keyUp', key: 'w' },
  ]));
  assert.equal(result.totalMs, 820);
  assert.deepEqual(result.events.map((e) => e.type), ['keyDown', 'wait', 'mouseMove', 'keyUp']);
  assert.equal(result.events[2].steps, 20);
  assert.deepEqual(result.autoReleased, []);
});

test('keys and buttons still held at the end are released automatically', () => {
  const result = compileSequence([
    { type: 'keydown', key: 'w' },
    { type: 'mousedown', button: 'left' },
    { type: 'wait', ms: 100 },
  ]);
  assert.deepEqual(result.autoReleased, [
    { kind: 'key', name: 'w' },
    { kind: 'button', name: 'left' },
  ]);
  assert.equal(result.events[result.events.length - 1].auto, true);
  assert.equal(result.events.filter((e) => e.type === 'keyUp').length, 1);
  assert.equal(result.events.filter((e) => e.type === 'mouseUp').length, 1);
});

test('tap and click add their default hold times', () => {
  const result = compileSequence([
    { type: 'tap', key: 'space' },
    { type: 'click' },
    { type: 'click', button: 'right', holdMs: 200 },
  ]);
  assert.equal(result.totalMs, 80 + 60 + 200);
  assert.equal(result.events[0].holdMs, 80);
  assert.equal(result.events[1].holdMs, 60);
  assert.equal(result.events[2].button, 'right');
});

test('malformed sequences and unknown fields are rejected with a step number', () => {
  assert.throws(() => parseSequence('{bad json'), /not valid JSON/);
  assert.throws(() => compileSequence('[]'), /at least one step/);
  assert.throws(() => compileSequence([{ type: 'teleport' }]), /Step 1: unknown type/);
  assert.throws(() => compileSequence([{ type: 'wait', ms: 10, delay: 2 }]), /unexpected field "delay"/);
  assert.throws(() => compileSequence([{ type: 'keyDown', key: 'w' }, { type: 'keyDown', key: 'w' }]), /already down/);
  assert.throws(() => compileSequence([{ type: 'mouseDown', button: 'left' }, { type: 'click' }]), /already down/);
  assert.throws(() => compileSequence([{ type: 'wait', ms: 300000 }]), /ms must be between/);
});

test('the total duration is capped', () => {
  const twoMinutes = compileSequence([{ type: 'wait', ms: 60000 }, { type: 'wait', ms: 60000 }]);
  assert.equal(twoMinutes.totalMs, LIMITS.maxDurationMs);
  assert.throws(() => compileSequence([{ type: 'wait', ms: 60000 }, { type: 'wait', ms: 60000 }, { type: 'wait', ms: 1 }]), /too long/);
});

test('a raw numeric key code can be used for layout-specific keys', () => {
  const result = compileSequence([{ type: 'tap', code: 13, key: 'physical-w' }]);
  assert.equal(result.events[0].code, 13);
  assert.equal(result.events[0].name, 'physical-w');
});
