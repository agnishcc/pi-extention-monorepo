# Changelog

## [Unreleased]

## [0.21.6] - 2026-12-09

## [0.21.5] - 2026-11-30

## [0.21.4] - 2026-11-30

## [0.21.2] - 2026-11-30

### Added
- `./text` export with `stripAnsi`, `sanitizeTerminalText`, `oneLine`, and `truncateWithEllipsis`. Six packages had their own ANSI handling; `stripAnsi` and the replay sanitizer are now single implementations with one test suite.

### Changed
- Package description now covers shared runtime utilities, not only versioned protocols.

### Added
- `logDiagnostic(scope, message, error)` and `diagnosticLogPath(scope)`: a file-backed diagnostics sink for extensions. A live session owns stdout and stderr, so writing there mid-render corrupts the transcript; this appends to `~/.pi/agent/logs/<scope>.log` instead. Never throws, never blocks, caps each file at 1 MB.

## [0.21.1] - 2026-08-06

## [0.21.0] - 2026-08-06

## [0.20.0] - 2026-08-03


## [0.20.1] - 2026-08-03

0.19.0] - 2026-08-03

### Added
- Versioned todo RPC v1: protocol constants, types and runtime validators shared by `edb-subagents` and `edb-todo`.
