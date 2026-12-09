# Changelog

## [Unreleased]

## [0.21.6] - 2026-12-09

## [0.21.5] - 2026-11-30

## [0.21.4] - 2026-11-30

### Added
- `/files <path>` opens the viewer focused on that file, with argument completions over the tracked paths.

### Fixed
- `/files` lists tracked files instead of opening the viewer outside the TUI, where `ctx.ui.custom()` degrades to `undefined` and the command did nothing.

### Changed
- The `/files` viewer reports `blocked: question` over OSC 7501 while it is open.

## [0.21.2] - 2026-11-30

### Changed
- Command renamed to `/files`; `/diff-files` remains as a deprecated alias.
- Widget now shows 5 files by default (was 8); override with `FILES_WIDGET_MAX_LINES` or `filesWidgetMaxLines`.
- Overflow line is now `… +N more (run /files)`.

### Fixed
- Diff bodies are sanitised: terminal control sequences in file content are stripped before they reach the viewer, so a colourised or binary file can no longer corrupt the screen or drive the terminal.

### Changed
- All git access is asynchronous. `git diff` no longer blocks the event loop, so the TUI stays responsive while the subprocess runs.
- Repository detection moved to session start instead of extension load.
- Opening the diff viewer computes per-file diffs concurrently instead of sequentially.

## [0.21.1] - 2026-08-06

## [0.21.0] - 2026-08-06

## [0.20.0] - 2026-08-03


## [0.20.1] - 2026-08-03

0.19.0] - 2026-08-03

## [0.17.0] - 2026-07-27

0.16.0] - 2026-06-22

## [0.12.0] - 2026-05-22

## [0.10.9] - 2026-05-18

## [0.10.8] - 2026-05-18

## [0.10.6] - 2026-05-15

## [0.10.5] - 2026-05-15

## [0.10.4] - 2026-05-15

## [0.10.3] - 2026-05-15

## [0.8.2] - 2026-05-11

## [0.8.1] - 2026-05-11

## [0.6.0] - 2026-05-11

### Changed
- Migrated all imports and peerDependencies from `@mariozechner/pi-*` to `@earendil-works/pi-*` namespace

## [0.5.1] - 2026-05-05

## [0.5.0] - 2026-05-05

### Fixed
- Open in editor (`o` key) now properly opens terminal editors like nvim by stopping the TUI first, matching pi core behavior

## [0.2.0] - 2026-04-29

### Added
- Initial release: session-scoped file change tracker via write/edit tool events and bash diff snapshots
- Live widget with flash notification on new files per turn
- Footer status bar with created/edited/deleted counts
- `/diff-files` command with full-screen list + inline diff viewer
- Filter by change type, open in editor support
- Configurable via env vars and `~/.pi/settings.json`
