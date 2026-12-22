# Changelog

## [0.1.1] — 2026-12-22

- Cleaner app-not-running error (no temporary script path, only regular GUI apps listed).
- Tidier key-map unit test.

## [0.1.0] — 2026-12-22

- Initial public release: `playtest_status`, `playtest_macro`, `playtest_screenshot`.
- Timed key holds, taps, relative mouse movement, mouse buttons, clicks, scroll and waits in one call.
- Explicit target app activation and frontmost verification; auto-release of keys/buttons held at the end.
- macOS JXA backend with no external dependencies and no network access.
- 9 pure Node tests.
