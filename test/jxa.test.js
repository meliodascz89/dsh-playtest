import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMacroScript, buildStatusScript, STATUS_MARKER, RESULT_MARKER } from '../lib/jxa.js';

test('status script asks for permissions, apps and displays', () => {
  const script = buildStatusScript();
  assert.match(script, /AXIsProcessTrusted/);
  assert.match(script, /runningApps/);
  assert.match(script, /NSScreen/);
  assert.ok(script.includes(STATUS_MARKER));
});

test('macro script embeds the app query and compiled input steps', () => {
  const script = buildMacroScript({ appQuery: 'Some Game', events: [{ type: 'wait', ms: 10 }, { type: 'keyDown', code: 13, name: 'w' }] });
  assert.match(script, /var appQuery="Some Game";/);
  assert.match(script, /"type":"keyDown"/);
  assert.match(script, /NSApplicationActivateIgnoringOtherApps/);
  assert.match(script, /Could not bring/);
  assert.match(script, /CGEventPost/);
  assert.ok(script.includes(RESULT_MARKER));
});
