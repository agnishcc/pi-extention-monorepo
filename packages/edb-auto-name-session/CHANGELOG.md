# Changelog

## [Unreleased]

## [0.21.6] - 2026-12-09

## [0.21.5] - 2026-11-30

## [0.21.4] - 2026-11-30

## [0.21.2] - 2026-11-30

### Added
- The completion notification now reports the model used and what naming cost: `Session named: <title> · <provider>/<model> · 812 tok · 1.3s`. It is transient only — no footer chip or status entry is left behind.

### Added
- `/autoname-sessions` opens an interactive panel: toggle automatic naming, pick the model from a fuzzy-searchable list, or name the session immediately. Toggles and model picks save as you change them; only Close and "name now" dismiss the panel.
- The model list marks the current choice and offers `Session model (default)` to follow whatever model the session uses.

### Added
- `/autoname` command: `status`, `model`, `on`, `off`, `now`, `reset`.
- `/autoname model` opens a picker over every model with working credentials, plus a "session model" option.
- Settings file at `$PI_CODING_AGENT_DIR/edb-auto-name-session.json`: `enabled`, `model`, `fallbackToSessionModel`, `maxChars`, `announce`. Package-owned so writes cannot race Pi's own `settings.json`.
- Fallback chain: configured model, then the session model when `fallbackToSessionModel` is on. The previous behaviour was a single hardcoded model that silently did nothing when unavailable.

### Changed
- The extension no longer touches the agent context at all: the `before_agent_start` handler that appended `Current session name: …` to the system prompt is gone. Naming runs in a side channel and nothing is injected.
- `maxChars` is configurable and applied by `sanitizeSessionName`.

### Changed
- Failures and configuration warnings (missing API key, unknown model, generation error) are reported through `logDiagnostic` instead of `console.warn`/`console.error`. This path runs on `message_end`, so the old behaviour wrote to stdout exactly while the TUI was rendering.

## [0.21.1] - 2026-08-06

## [0.21.0] - 2026-08-06

## [0.20.0] - 2026-08-03


## [0.20.1] - 2026-08-03

0.19.0] - 2026-08-03

## [0.17.0] - 2026-07-27

0.16.4] - 2026-07-27

## [0.16.3] - 2026-07-21

### Changed
- Increased `maxTokens` from 1024 to 32000 for more reliable session name generation from `opencode/big-pickle`
- Added console warnings when model lookup or API key retrieval fails for easier debugging

## [0.16.0] - 2026-06-22

## [0.12.0] - 2026-05-22

## [0.10.9] - 2026-05-18

## [0.10.8] - 2026-05-18

## [0.10.6] - 2026-05-15

## [0.10.5] - 2026-05-15

## [0.10.4] - 2026-05-15

## [0.10.3] - 2026-05-15

### Changed
- Improved session title generation prompt to prioritize searchable, specific names and use memorable funny coding-themed fallbacks for vague first messages.

## [0.8.2] - 2026-05-11

## [0.8.1] - 2026-05-11

## [0.7.0] - 2026-05-11

### Changed
- Auto-naming now runs asynchronously in the background instead of blocking the main thread. The `message_end` handler returns immediately, so the assistant can begin responding while the title generation is in flight.

## [0.6.0] - 2026-05-11

### Changed
- Migrated all imports and peerDependencies from `@mariozechner/pi-*` to `@earendil-works/pi-*` namespace

## [0.5.1] - 2026-05-05

### Added
- Expose the current session name to agents by appending it to the system prompt before agent startup.

## [0.5.0] - 2026-05-05

## [0.2.0] - 2026-04-29

### Added
- Initial release: replaces Pi's default first-message session label with a generated session title
- Uses the `opencode/big-pickle` model to generate a concise session title after the first user message
- Shows interactive notifications while auto-naming runs and when the session title is set
