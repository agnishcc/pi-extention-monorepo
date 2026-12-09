# Changelog

## [Unreleased]

## [0.21.7] - 2026-12-09

### Note
- Republished as 0.21.7: the registry rejected 0.21.6 as "previously staged" by a
  different credential, and staged versions cannot be cleared from this token. No code change
  from 0.21.6.

## [0.21.6] - 2026-12-09

## [0.21.5] - 2026-11-30

## [0.21.4] - 2026-11-30

## [0.21.2] - 2026-11-30

### Changed
- Comparison failures are reported through `logDiagnostic` instead of `console.error`. The `console.log` in the no-UI branch is intentional and unchanged: with no TUI, stdout is the output channel.

### Added
- `/prompt-diff` (alias `/system-prompt-diff`) command with a tabbed overlay showing a summary, a line-by-line diff, your active system prompt, and the bundled default prompt
- Pi installation directory is now discovered automatically across global npm, pnpm, yarn, bun, standalone binaries, and development checkouts

### Changed
- Startup alert now points to `/prompt-diff` so upstream changes can be reviewed in place

## [0.21.1] - 2026-08-06

## [0.21.0] - 2026-08-06

## [0.20.0] - 2026-08-03


## [0.20.1] - 2026-08-03

0.19.0] - 2026-08-03

## [0.17.0] - 2026-07-27

0.16.0] - 2026-06-22

## [0.14.0] - 2026-05-23

- Initial release: alert when Pi's bundled default system prompt source changes.
