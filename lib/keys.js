/** macOS virtual key codes, selectable by name or raw number. */

function buildKeyCodes() {
  const keys = {
    // letters (US-layout physical positions; A=0 ... W=13)
    a: 0, s: 1, d: 2, f: 3, h: 4, g: 5, z: 6, x: 7, c: 8, v: 9, b: 11,
    q: 12, w: 13, e: 14, r: 15, y: 16, t: 17, o: 31, u: 32, i: 34, p: 35,
    l: 37, j: 38, k: 40, n: 45, m: 46,
    // digits and punctuation
    1: 18, 2: 19, 3: 20, 4: 21, 6: 22, 5: 23, 9: 25, 7: 26, 8: 28, 0: 29,
    '=': 24, '-': 27, ']': 30, '[': 33, "'": 39, ';': 41, '\\': 42,
    ',': 43, '/': 44, '.': 47, '`': 50,
    // editing / navigation
    return: 36, enter: 36, tab: 48, space: 49, backspace: 51, delete: 51, del: 51,
    escape: 53, esc: 53, forwarddelete: 117, home: 115, end: 119,
    pageup: 116, pagedown: 121, left: 123, right: 124, down: 125, up: 126,
    // modifiers
    command: 55, cmd: 55, meta: 55, leftcommand: 55, rightcommand: 54,
    shift: 56, leftshift: 56, rightshift: 60, caps: 57, capslock: 57,
    option: 58, alt: 58, leftoption: 58, rightoption: 61,
    control: 59, ctrl: 59, leftcontrol: 59, rightcontrol: 62, fn: 63,
    // function keys
    f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97, f7: 98, f8: 100,
    f9: 101, f10: 109, f11: 103, f12: 111, f13: 105, f14: 107, f15: 113,
    f16: 106, f17: 64, f18: 79, f19: 80, f20: 90,
    // media keys (useful for game-like test scenes)
    volumeup: 72, volumedown: 73, mute: 74,
  };
  Object.assign(keys, {
    minus: keys['-'], equal: keys['='], lbracket: keys['['], rbracket: keys[']'],
    backslash: keys['\\'], semicolon: keys[';'], quote: keys["'"], apostrophe: keys["'"],
    comma: keys[','], period: keys['.'], slash: keys['/'], grave: keys['`'], backtick: keys['`'],
  });
  return keys;
}

export const KEY_CODES = Object.freeze(buildKeyCodes());
export const KEY_NAMES = Object.freeze(Object.keys(KEY_CODES).sort());

/** Resolve a named key or a raw macOS virtual key code. */
export function resolveKeyCode(value) {
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 0 || value > 127) {
      throw new Error('key code must be an integer from 0 to 127');
    }
    return value;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('key is required');
  }
  const name = value.trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(KEY_CODES, name)) {
    throw new Error('unknown key "' + value + '"');
  }
  return KEY_CODES[name];
}
