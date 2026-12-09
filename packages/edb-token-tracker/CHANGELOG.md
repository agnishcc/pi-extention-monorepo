# Changelog

## [Unreleased]

## [0.21.6] - 2026-12-09

## [0.21.5] - 2026-11-30

## [0.21.4] - 2026-11-30

## [0.21.2] - 2026-11-30

### Changed
- Postgres pool and write failures are reported through `logDiagnostic` instead of `console.error`.

## [0.21.1] - 2026-08-06

## [0.21.0] - 2026-08-06

## [0.20.0] - 2026-08-03


## [0.20.1] - 2026-08-03

0.19.0] - 2026-08-03

## [0.18.2] - 2026-07-28

### Changed

- Replace the shared SQLite write target with Postgres for reliable concurrent token usage writes.
- Add Postgres-backed `/token-db` metrics and schema initialization.

## [0.18.1] - 2026-07-28

### Changed

- Switch SQLite backend from `bun:sqlite` to `node:sqlite`. The extension now loads cleanly when pi runs under Node.js (no Bun runtime required). `node:sqlite` honours `busy_timeout` for cross-process writes, so the multi-session contention case is handled natively rather than via retry.

## [0.17.0] - 2026-07-27

0.16.4] - 2026-07-27

### Added

- Initial release — per-turn token usage tracker for main agent and subagents
- SQLite-backed storage at `~/.pi/token-usage.db`
- Listens to `message_end` (main agent) and `subagents:usage` (subagent) events
- Appends to `token_detailed` table with `session_id`, `model`, `caller`, and all token types
