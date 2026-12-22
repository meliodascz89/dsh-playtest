/**
 * dsh-playtest — fast, timed input macros and screenshots for macOS playtests.
 * Host-only plugin: three model-facing tools, no UI, no network.
 */

import { defineTool } from '@deepseek-ai/dsh-tools';
import { compileSequence, LIMITS } from './lib/macro.js';
import { status, runMacro, captureScreen, assertMac } from './lib/macos.js';

export const name = 'playtest';
export const inject = ['tools'];

function jsonOutput() {
  return {
    schema: { type: 'json' },
    render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
  };
}

const EXAMPLE = '[{"type":"keyDown","key":"w"},{"type":"wait","ms":1000},{"type":"mouseMove","dx":120,"dy":0,"durationMs":250},{"type":"keyUp","key":"w"},{"type":"click"}]';

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'playtest_status',
    description: 'Check macOS playtest prerequisites: Accessibility permission, the frontmost app, running GUI apps and display sizes. Call this before playtest_macro to get the exact app name or bundle id.',
    parameters: {},
    output: jsonOutput(),
    timeoutMs: 20_000,
    async execute(_args, exec) {
      const info = await status({ signal: exec.signal });
      return { ok: true, ...info };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'playtest_macro',
    description:
      'Run a timed keyboard and mouse macro inside a running macOS app or game. Activates the named app (or bundle id) and verifies it is frontmost before sending input. Use this instead of many separate CUA calls when a game needs holding keys, mouse-look moves, clicks and waits in one continuous sequence. ' +
      'steps is a JSON array of objects: wait {ms}; keyDown/keyUp {key or code}; tap {key or code, holdMs?}; mouseMove {dx,dy,durationMs?,steps?}; mouseDown/mouseUp {button?}; click {button?,holdMs?}; scroll {dy}. button is left (default), right or middle. ' +
      'Keys and mouse buttons still held at the end are released automatically. The total duration is limited to ' + (LIMITS.maxDurationMs / 1000) + ' seconds. Example: ' + EXAMPLE + '. Set dryRun=true to validate and measure without sending input.',
    parameters: {
      app: { type: 'string', required: true, description: 'Running app name or bundle id, e.g. the game name from playtest_status.' },
      steps: { type: 'string', required: true, description: 'JSON array of step objects. Example: ' + EXAMPLE },
      dryRun: { type: 'boolean', description: 'Validate and return the duration/auto-release list without sending input. Default false.' },
    },
    output: jsonOutput(),
    timeoutMs: 150_000,
    async execute(args, exec) {
      assertMac();
      const appQuery = String(args.app || '').trim();
      if (!appQuery) throw new Error('app is required');
      const compiled = compileSequence(args.steps);
      if (args.dryRun) {
        return { ok: true, dryRun: true, app: appQuery, eventCount: compiled.events.length, totalMs: compiled.totalMs, autoReleased: compiled.autoReleased };
      }
      const result = await runMacro({ appQuery, compiled, signal: exec.signal });
      return {
        ok: true, dryRun: false, app: result.app.name, bundleId: result.app.bundleId, pid: result.app.pid,
        totalMs: compiled.totalMs, eventCount: compiled.events.length, elapsedMs: result.elapsedMs,
        autoReleased: compiled.autoReleased,
      };
    },
  }));

  ctx.tools.register(defineTool({
    name: 'playtest_screenshot',
    description: 'Capture the macOS display to a PNG and return its path and size. Use the read_image tool to look at the screenshot. An optional region crops the capture; coordinates use macOS screen points.',
    parameters: {
      path: { type: 'string', description: 'Optional absolute or relative output path. A missing .png suffix is added. Default: a fresh file in the system temp directory.' },
      region: { type: 'string', description: 'Optional crop as x,y,w,h in macOS screen points. Omit for the whole main display.' },
      delayMs: { type: 'number', description: 'Optional delay before capture, 0–10000 ms. Default 0.' },
    },
    output: jsonOutput(),
    timeoutMs: 30_000,
    async execute(args, exec) {
      const shot = await captureScreen({ path: args.path, region: args.region, delayMs: args.delayMs === undefined ? 0 : args.delayMs, signal: exec.signal });
      return { ok: true, ...shot };
    },
  }));
}
