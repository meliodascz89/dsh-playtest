/** Pure validation and canonicalisation of a playtest macro. */

import { resolveKeyCode } from './keys.js';

export const LIMITS = Object.freeze({
  maxSteps: 1200,
  maxDurationMs: 120_000,
  maxWaitMs: 60_000,
  maxMoveDurationMs: 15_000,
  maxHoldMs: 5_000,
  maxMovePixels: 10_000,
  maxScroll: 50,
});

const BUTTONS = new Set(['left', 'right', 'middle']);

const TYPE_ALIASES = {
  wait: 'wait',
  keydown: 'keyDown',
  keyup: 'keyUp',
  tap: 'tap',
  mousemove: 'mouseMove',
  mousedown: 'mouseDown',
  mouseup: 'mouseUp',
  click: 'click',
  scroll: 'scroll',
};

const ALLOWED = {
  wait: new Set(['type', 'ms']),
  keydown: new Set(['type', 'key', 'code']),
  keyup: new Set(['type', 'key', 'code']),
  tap: new Set(['type', 'key', 'code', 'holdMs']),
  mousemove: new Set(['type', 'dx', 'dy', 'durationMs', 'steps']),
  mousedown: new Set(['type', 'button']),
  mouseup: new Set(['type', 'button']),
  click: new Set(['type', 'button', 'holdMs']),
  scroll: new Set(['type', 'dy']),
};

function finiteNumber(value, field, where) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(where + ': ' + field + ' must be a finite number');
  }
  return value;
}

function integerInRange(value, field, where, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(where + ': ' + field + ' must be an integer from ' + min + ' to ' + max);
  }
  return value;
}

function buttonOf(step, where) {
  const button = step.button === undefined ? 'left' : String(step.button).toLowerCase();
  if (!BUTTONS.has(button)) throw new Error(where + ': button must be left, right or middle');
  return button;
}

function keyOf(step, where) {
  let code;
  let name;
  if (step.code !== undefined) {
    code = resolveKeyCode(step.code);
    name = typeof step.key === 'string' && step.key.trim() ? step.key.trim().toLowerCase() : 'keycode:' + code;
  } else {
    if (typeof step.key !== 'string' || !step.key.trim()) throw new Error(where + ': key or code is required');
    name = step.key.trim().toLowerCase();
    code = resolveKeyCode(name);
  }
  return { code, name };
}

/** Parse the model-facing JSON string (or an already-parsed array in tests). */
export function parseSequence(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('steps must be a non-empty JSON array of step objects');
  }
  let parsed;
  try { parsed = JSON.parse(raw); } catch (error) {
    throw new Error('steps is not valid JSON: ' + error.message);
  }
  if (!Array.isArray(parsed)) throw new Error('steps must be a JSON array of step objects');
  return parsed;
}

/**
 * Validate steps, resolve keys, bound total duration and append auto-release
 * for anything still held at the end.
 */
export function compileSequence(raw) {
  const input = parseSequence(raw);
  if (input.length === 0) throw new Error('steps must contain at least one step');
  if (input.length > LIMITS.maxSteps) throw new Error('steps may contain at most ' + LIMITS.maxSteps + ' steps');

  const events = [];
  const heldKeys = new Map();
  const heldButtons = new Set();
  let totalMs = 0;

  for (let index = 0; index < input.length; index++) {
    const step = input[index];
    const where = 'Step ' + (index + 1);
    if (!step || typeof step !== 'object' || Array.isArray(step)) throw new Error(where + ': step must be an object');
    const rawType = typeof step.type === 'string' ? step.type.trim().toLowerCase() : '';
    const type = TYPE_ALIASES[rawType];
    if (!type) throw new Error(where + ': unknown type; use wait, keyDown, keyUp, tap, mouseMove, mouseDown, mouseUp, click or scroll');
    for (const key of Object.keys(step)) {
      if (!ALLOWED[rawType].has(key)) throw new Error(where + ': unexpected field "' + key + '" for ' + rawType);
    }

    if (type === 'wait') {
      const ms = Math.round(finiteNumber(step.ms, 'ms', where));
      if (ms < 0 || ms > LIMITS.maxWaitMs) throw new Error(where + ': ms must be between 0 and ' + LIMITS.maxWaitMs);
      events.push({ type: 'wait', ms });
      totalMs += ms;
      continue;
    }
    if (type === 'keyDown' || type === 'keyUp') {
      const key = keyOf(step, where);
      if (type === 'keyDown') {
        if (heldKeys.has(key.code)) throw new Error(where + ': key ' + key.name + ' is already down');
        heldKeys.set(key.code, key.name);
      } else {
        heldKeys.delete(key.code);
      }
      events.push({ type, code: key.code, name: key.name });
      continue;
    }
    if (type === 'tap') {
      const key = keyOf(step, where);
      const holdMs = step.holdMs === undefined ? 80 : Math.round(finiteNumber(step.holdMs, 'holdMs', where));
      if (holdMs < 0 || holdMs > LIMITS.maxHoldMs) throw new Error(where + ': holdMs must be between 0 and ' + LIMITS.maxHoldMs);
      events.push({ type: 'tap', code: key.code, name: key.name, holdMs });
      totalMs += holdMs;
      continue;
    }
    if (type === 'mouseMove') {
      const dx = finiteNumber(step.dx, 'dx', where);
      const dy = finiteNumber(step.dy, 'dy', where);
      if (Math.abs(dx) > LIMITS.maxMovePixels || Math.abs(dy) > LIMITS.maxMovePixels) throw new Error(where + ': dx/dy magnitude is limited to ' + LIMITS.maxMovePixels);
      const durationMs = step.durationMs === undefined ? 0 : Math.round(finiteNumber(step.durationMs, 'durationMs', where));
      if (durationMs < 0 || durationMs > LIMITS.maxMoveDurationMs) throw new Error(where + ': durationMs must be between 0 and ' + LIMITS.maxMoveDurationMs);
      let steps = durationMs === 0 ? 1 : Math.max(1, Math.ceil(durationMs / 16));
      if (step.steps !== undefined) steps = integerInRange(step.steps, 'steps', where, 1, 240);
      steps = Math.min(240, Math.max(1, steps));
      events.push({ type: 'mouseMove', dx, dy, durationMs, steps });
      totalMs += durationMs;
      continue;
    }
    if (type === 'mouseDown') {
      const button = buttonOf(step, where);
      if (heldButtons.has(button)) throw new Error(where + ': mouse button ' + button + ' is already down');
      heldButtons.add(button);
      events.push({ type: 'mouseDown', button });
      continue;
    }
    if (type === 'mouseUp') {
      const button = buttonOf(step, where);
      heldButtons.delete(button);
      events.push({ type: 'mouseUp', button });
      continue;
    }
    if (type === 'click') {
      const button = buttonOf(step, where);
      if (heldButtons.has(button)) throw new Error(where + ': mouse button ' + button + ' is already down');
      const holdMs = step.holdMs === undefined ? 60 : Math.round(finiteNumber(step.holdMs, 'holdMs', where));
      if (holdMs < 0 || holdMs > LIMITS.maxHoldMs) throw new Error(where + ': holdMs must be between 0 and ' + LIMITS.maxHoldMs);
      events.push({ type: 'click', button, holdMs });
      totalMs += holdMs;
      continue;
    }
    if (type === 'scroll') {
      const dy = integerInRange(step.dy, 'dy', where, -LIMITS.maxScroll, LIMITS.maxScroll);
      events.push({ type: 'scroll', dy });
      continue;
    }
  }

  const autoReleased = [];
  for (const [code, name] of heldKeys) {
    events.push({ type: 'keyUp', code, name, auto: true });
    autoReleased.push({ kind: 'key', name });
  }
  for (const button of heldButtons) {
    events.push({ type: 'mouseUp', button, auto: true });
    autoReleased.push({ kind: 'button', name: button });
  }

  totalMs = Math.round(totalMs);
  if (totalMs > LIMITS.maxDurationMs) throw new Error('the macro is too long: total duration ' + totalMs + ' ms exceeds ' + LIMITS.maxDurationMs + ' ms');
  if (events.length > LIMITS.maxSteps + 8) throw new Error('the macro expands to too many events');

  return { events, totalMs, autoReleased, inputSteps: input.length };
}
