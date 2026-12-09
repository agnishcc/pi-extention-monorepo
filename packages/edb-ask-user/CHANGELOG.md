# Changelog

## [Unreleased]

## [0.21.6] - 2026-12-09

## [0.21.5] - 2026-11-30

## [0.21.4] - 2026-11-30

### Fixed
- `ask_user` fails with a clear message outside the TUI (`rpc`/`json`/`print`). `ctx.ui.custom()` degrades to `undefined` there, which previously surfaced as an unexplained cancellation.

## [0.21.2] - 2026-11-30

### Added
- Native Pi program status: `ctx.ui.custom()` now receives `blocked: { kind: "question", message: "Waiting for your answer" }`, so terminals supporting OSC 7501 (e.g. rex) show Pi as blocked while a questionnaire is waiting. Pi clears the record when the dialog closes — no custom OSC or event-bus code.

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

## [0.2.0] - 2026-04-29

### Changed
- Replaced question-level `allowOther` with option-level `isOther` boolean on `QuestionOption`
- Free-text input is always guaranteed for choice questions: if no option is marked `isOther: true`, a default "Type something." option is auto-appended; if an option is marked `isOther: true`, it replaces the default (eliminating redundant options)
- Updated prompt guidelines to document the `isOther` field

### Added
- Initial release: `ask_user` tool with text and choice question types
- Single-question focused UI and multi-question tabbed wizard
- `isOther` / inline editor for choice questions
- Submit review tab showing all answers before submission
