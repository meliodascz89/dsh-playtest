# dsh-playtest

A host-only DeepSeek Harness plugin for fast, timed keyboard and mouse macros on macOS.

A computer-use agent normally waits for a model roundtrip between individual keys and clicks. That is too slow for playing a game while testing it. `playtest_macro` sends a whole compiled sequence — key holds, mouse-look moves, clicks, waits and scrolls — from one DSH call, without the model in the loop.

## Requirements

- macOS (tested on Apple Silicon, macOS 27)
- DeepSeek Harness `0.3.0-rc.4` or compatible `0.3.x`
- Accessibility permission for the process running DSH (System Settings → Privacy & Security → Accessibility); otherwise synthetic input cannot reach the target app
- Screen Recording permission for screenshots, if your macOS requires it for `/usr/sbin/screencapture`

The plugin only supports macOS. It is a host bundle with no UI, no network access and no external dependencies.

## Install

1. Clone this repository.
2. In DSH open **Plugins → Add plugin → local directory** and choose this checkout.
3. Or, from an agent with the plugin-manager tool: `plugin_manager action="install_bundle" target="/absolute/path/to/dsh-playtest"`.

After installation, `playtest_status`, `playtest_macro` and `playtest_screenshot` are available to agents in new and existing sessions.

Plugin-market index: <https://meliodascz89.github.io/dsh-playtest/index.json>

## Tools

### `playtest_status`

Reports Accessibility permission, the frontmost app, up to 80 running GUI apps (name, bundle id, pid) and display sizes. Call it first to get the exact app name or bundle id for `playtest_macro`.

### `playtest_macro`

Parameters:

| parameter | required | meaning |
|---|---|---|
| `app` | yes | Running app name or bundle id. It is activated and verified to be frontmost before any input. |
| `steps` | yes | JSON string containing an array of steps (see below). |
| `dryRun` | no | `true` validates and measures the sequence without sending input. |

Example — hold W for 1.2 s while turning the mouse for 300 ms, then click:

```json
[
  {"type":"keyDown","key":"w"},
  {"type":"wait","ms":1200},
  {"type":"mouseMove","dx":240,"dy":0,"durationMs":300},
  {"type":"mouseMove","dx":-40,"dy":0,"durationMs":120},
  {"type":"keyUp","key":"w"},
  {"type":"click","button":"left"}
]
```

Step types:

| `type` | fields | effect |
|---|---|---|
| `wait` | `ms` (0–60000) | sleep |
| `keyDown` / `keyUp` | `key` or `code` | press or release a key |
| `tap` | `key` or `code`, optional `holdMs` (default 80) | press, hold, release |
| `mouseMove` | `dx`, `dy`, optional `durationMs`, optional `steps` | move the pointer by a relative delta; with a duration the motion is interpolated in up to 240 steps of about 16 ms |
| `mouseDown` / `mouseUp` | optional `button`: `left` (default), `right`, `middle` | hold or release a mouse button |
| `click` | optional `button`, optional `holdMs` (default 60) | press, hold, release a mouse button at the current pointer position |
| `scroll` | `dy` (-50–50) | scroll by lines; positive scrolls up |

`key` accepts common names such as `w`, `a`, `s`, `d`, `space`, `shift`, `control`, `option`, `command`, `escape`, `tab`, `return`, arrows, `f1`–`f20`, digits and punctuation. Key names follow physical US-layout positions. Use `code` (macOS virtual key code, 0–127) for another layout or an exotic key. `steps` can also be an array in direct API use, but the model-facing parameter is JSON text.

Limits: 1200 input steps, total estimated duration up to 120 seconds. Every key or mouse button still held at the end is released automatically and listed in `autoReleased`. If the sequence fails halfway, the helper also tries to release held keys and buttons.

### `playtest_screenshot`

Captures the macOS display to a PNG. Optional `region` is `x,y,w,h` in screen points; optional `delayMs` waits up to 10 seconds first. It returns `path`, `width`, `height` and `bytes`. Use the normal image-reading tool to inspect the file. Without `path`, the PNG goes to the system temp directory.

## Example flow

1. `playtest_status` → find the target app name and confirm `accessibility: true`.
2. `playtest_macro` with `dryRun: true` to check timing and auto-release.
3. `playtest_macro` for the real input run.
4. `playtest_screenshot` → inspect the image → adjust the next scenario.

All synthetic input is global: whatever app is frontmost receives it. `playtest_macro` activates and verifies the named app first. Never use it with apps or online games where automation is prohibited, and use a throwaway save for tests.

## Limits

- This is input automation, not a game bot: there is no image recognition, path finding, memory reading, anti-cheat support or automatic state detection.
- It cannot interact with Windows or Linux targets; use it with a macOS app.
- Synthetic events can be ignored by apps that require additional permissions or by games with anti-cheat.
- One macro call blocks until the sequence finishes; maximum total duration is 120 seconds. Chain calls for longer tests.
- The plugin stores no data and makes no network requests. `playtest_status` reads the local app/window list, and screenshots are written only to the path you choose or to the system temp directory.

## Development

```bash
npm test   # pure Node tests: validation, key map, JXA generation
```

The live path was smoke-tested on macOS with a native text editor: app activation, a held W key, tap events, relative mouse movement, and PNG screenshot output.

Licence: MIT © 2026 Michal Ožuch
