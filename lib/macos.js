/** macOS backend: osascript/JXA for input, screencapture for screenshots. */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, statSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { buildStatusScript, buildMacroScript, STATUS_MARKER, RESULT_MARKER } from './jxa.js';

const execFileP = promisify(execFile);
const OSA = '/usr/bin/osascript';
const SCREENCAPTURE = '/usr/sbin/screencapture';

export function assertMac() {
  if (process.platform !== 'darwin') throw new Error('playtest currently supports macOS only (darwin required)');
}

function cleanError(error) {
  let text = String(error && error.stderr ? error.stderr : error && error.message ? error.message : error).trim();
  text = text.replace(/^[\s\S]*?: execution error:\s*/, '');
  text = text.replace(/^(?:Error:\s*)+/, '');
  return text.replace(/\s+\(\d+\)\s*$/, '').trim();
}

function parseMarker(stdout, marker) {
  const index = String(stdout).lastIndexOf(marker);
  if (index < 0) throw new Error('macOS helper returned no result (stdout: ' + String(stdout).trim().slice(0, 500) + ')');
  const line = String(stdout).slice(index + marker.length).split('\n')[0].trim();
  try { return JSON.parse(line); } catch (error) { throw new Error('macOS helper returned malformed JSON: ' + error.message); }
}

async function runScript(script, { signal, timeoutMs = 30_000 } = {}) {
  assertMac();
  const scratch = mkdtempSync(join(tmpdir(), 'dsh-playtest-'));
  const scriptPath = join(scratch, 'action.js');
  writeFileSync(scriptPath, script, { encoding: 'utf8', mode: 0o600 });
  try {
    const { stdout, stderr } = await execFileP(OSA, ['-l', 'JavaScript', scriptPath], {
      encoding: 'utf8', timeout: timeoutMs, maxBuffer: 1024 * 1024, signal,
    });
    // JXA's console.log writes to stderr, not stdout. Return both for marker parsing.
    return String(stdout || '') + '\n' + String(stderr || '');
  } catch (error) {
    if (signal && signal.aborted) throw error;
    throw new Error(cleanError(error));
  } finally {
    try { rmSync(scratch, { recursive: true, force: true }); } catch (error) { /* best effort */ }
  }
}

export async function status({ signal } = {}) {
  const stdout = await runScript(buildStatusScript(), { signal, timeoutMs: 15_000 });
  return parseMarker(stdout, STATUS_MARKER);
}

export async function runMacro({ appQuery, compiled, signal }) {
  const script = buildMacroScript({ appQuery, events: compiled.events });
  const stdout = await runScript(script, { signal, timeoutMs: compiled.totalMs + 25_000 });
  return parseMarker(stdout, RESULT_MARKER);
}

function pngSize(buffer) {
  if (!buffer || buffer.length < 24) return null;
  if (buffer.subarray(1, 4).toString('ascii') !== 'PNG') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function parseRegion(region) {
  if (region === undefined || region === null || region === '') return undefined;
  if (typeof region !== 'string') throw new Error('region must be the string x,y,w,h');
  const pieces = region.split(',').map((piece) => Number(piece.trim()));
  if (pieces.length !== 4 || pieces.some((n) => !Number.isFinite(n))) throw new Error('region must be the string x,y,w,h');
  if (!Number.isInteger(pieces[0]) || !Number.isInteger(pieces[1]) || !Number.isInteger(pieces[2]) || !Number.isInteger(pieces[3]) || pieces[2] <= 0 || pieces[3] <= 0) {
    throw new Error('region x,y,w,h must be integers and w/h must be positive');
  }
  return pieces.join(',');
}

export async function captureScreen({ path, region, delayMs = 0, signal } = {}) {
  assertMac();
  if (!Number.isFinite(delayMs) || delayMs < 0 || delayMs > 10_000) throw new Error('delayMs must be between 0 and 10000');
  if (delayMs > 0) {
    await new Promise((done, fail) => {
      const timer = setTimeout(done, delayMs);
      if (signal) signal.addEventListener('abort', () => { clearTimeout(timer); fail(signal.reason || new Error('Aborted')); }, { once: true });
    });
  }
  let out = path ? resolve(String(path)) : '';
  if (!out) {
    const outDir = join(tmpdir(), 'dsh-playtest');
    mkdirSync(outDir, { recursive: true, mode: 0o700 });
    out = join(outDir, 'screen-' + Date.now() + '.png');
  }
  if (!out.toLowerCase().endsWith('.png')) out += '.png';
  mkdirSync(dirname(out), { recursive: true });
  const args = ['-x', '-t', 'png'];
  const crop = parseRegion(region);
  if (crop) args.push('-R', crop);
  args.push(out);
  try {
    await execFileP(SCREENCAPTURE, args, { encoding: 'utf8', timeout: 20_000, maxBuffer: 1024 * 1024, signal });
  } catch (error) {
    if (signal && signal.aborted) throw error;
    throw new Error('screencapture failed: ' + cleanError(error));
  }
  if (!existsSync(out) || statSync(out).size === 0) throw new Error('screencapture produced no image at ' + out);
  const size = pngSize(readFileSync(out));
  if (!size) throw new Error('screencapture did not produce a PNG at ' + out);
  return { path: out, ...size, bytes: statSync(out).size, region: crop || null };
}
