# Changelog

## [Unreleased]

## [0.21.6] - 2026-12-09

## [0.21.5] - 2026-11-30

## [0.21.4] - 2026-11-30

### Changed
- Tool rendering is claimed through Pi's native `registerToolRenderer` resolver instead of patching
  `ToolExecutionComponent.prototype`. Returning `renderShell: "self"` is what removes Pi's Box
  framing, so `hasRendererDefinition`/`getRenderShell`/`getCallRenderer`/`getResultRenderer` patches
  and their `globalThis` chaining slot are gone. Built-in detection now comes from
  `pi.getAllTools()`/`sourceInfo`, so `edit` is still restyled while another extension's own card is
  left alone.

### Note
- User-message framing and assistant `●`/`✻` paragraphs have no native equivalent and remain
  component patches (`UserMessageComponent.render`, `AssistantMessageComponent.updateContent`).

## [0.21.2] - 2026-11-30

### Fixed
- `edit` rows are restyled on Pi 1.3. The opt-out rule keyed off `component.builtInToolDefinition`, a field that exists in SDK 0.83 but was removed in 1.3 — where `ToolExecutionComponent` keeps a single `toolDefinition` handed in by the session registry, and that object carries `renderShell: "self"` for edit. The field was always `undefined` at runtime, so edit kept Pi's native card. Built-in names are now resolved from `pi.getAllTools()` via `sourceInfo` (`source === "builtin"` or a `builtin:` path prefix), and an unresolved registry now means "style everything" instead of "yield".

### Fixed
- `edit` rows are restyled again. Pi passes the built-in definition through **both** `toolDefinition` (session registry, `interactive-mode.js`) and `builtInToolDefinition` (component lookup), so any check based on `renderShell === "self"` still exempted edit, whose built-in definition sets it. The opt-out now keys off built-in versus extension-supplied: a present `builtInToolDefinition` means the name is a Pi built-in and is always styled; only extension-supplied definitions may opt out.

### Fixed
- `edit` rows are restyled again. Pi's built-in edit definition sets `renderShell: "self"` (it ships its own diff UI and a `prepareArguments` shim), and the opt-out guard treated that as "do not restyle me", so edit kept the native card while every other tool used the compact row. Only an extension-supplied definition now counts as an opt-out.

### Fixed
- Expanded `edit` output is rendered as a unified diff. It previously fell through to the generic formatter, which failed to JSON-parse the diff and painted every line the same colour — no added/removed distinction, and file headers were indistinguishable from content.

### Removed
- The full-width horizontal rules and spacer lines above and below every tool row. Rows are now just the `●` call line and the `└─` status line; Pi's own component spacing separates them.

### Changed
- Take over rendering at the component level only. The seven built-in tools are no longer re-registered, so Pi keeps its own definitions, executors, and prompt text.
- Patch `hasRendererDefinition` and `getRenderShell` alongside the call/result renderers, so tools without a custom renderer also take the compact path.
- Tools whose definition declares `renderShell: "self"` are left untouched.
- The patch chains to the previously installed renderer and only restores methods it still owns, so unloading no longer disables another extension's renderer.
- Pending rows request a repaint on a timer so a silent call no longer shows a frozen indicator.

### Fixed
- Tool output is sanitised before it is measured or painted: OSC, CSI, DCS, and control sequences are stripped, so colourised output or a `cat` of a binary cannot corrupt the screen or drive the terminal.
- `grep` expansion no longer loses its base colour after the first match (a nested `theme.fg` let the inner foreground reset win).

### Removed
- Dead `ToolBlock` class, `registerDelegatingTool`, and the unused assistant emoji/marker constants.

## [0.21.1] - 2026-08-06

## [0.21.0] - 2026-08-06

## [0.20.0] - 2026-08-03


## [0.20.1] - 2026-08-03

0.19.0] - 2026-08-03

## [0.17.0] - 2026-07-27

0.16.0] - 2026-06-22

## [0.14.2] - 2026-05-23

### Changed
- Remove emoji tool icons from registry. Render tool display name bold in pending shimmer and result top line instead.

### Added
- `shimmerText` option on `BranchToolBlock` — renders the tool name bold-colored in the top line alongside content.

## [0.12.0] - 2026-05-22

### Added
- Unit tests for new rendering modules

### Changed
- Modularized frame rendering with paragraph classes and per-tool views

## [0.10.9] - 2026-05-18

## [0.10.8] - 2026-05-18

## [0.11.0] - 2026-05-18

### Changed
- **Breaking:** Modularized codebase into 9 focused modules for better maintainability
  - `types.ts` — shared TypeScript types (`CompactTheme`, `BuiltinToolName`, `BuiltinTool`, `ToolBlockKind`)
  - `constants.ts` — rendering limits, patch symbols, emoji sets, OSC133 markers, ANSI codes
  - `text.ts` — text utility functions (`oneLine`, `clip`, `lineCount`, `textContent`, etc.)
  - `tool-meta.ts` — tool metadata registry with per-tool colors, icons, labels, and summaries
  - `tool-block.ts` — `EmptyBlock` and `ToolBlock` classes (box-drawing renderer)
  - `tool-renderer.ts` — `renderCall` and `renderResult` functions
  - `message-frame.ts` — message framing functions for user/assistant messages
  - `patches.ts` — tool and message renderer installation
  - `index.ts` — thin entry point

### Added
- Purple outline color for `read` tool when reading skill files (`.agents/skills/` or `.pi/agent/skills/`)
- `tool-meta.ts` uses a declarative registry object pattern for tool metadata
- `frameAssistantMessage` export (renamed from `_frameAssistantMessage`)

## [0.10.6] - 2026-05-15

## [0.10.5] - 2026-05-15

### Changed
- Brightened call label and status summary colors (`dim`/`muted` → `toolOutput`) for improved legibility
- Removed background fill from expanded body lines — output now renders on terminal background for better contrast
- Added blank line after separator and after closing box border for visual breathing room
- Reduced max line width from 180 to 120 characters
- Added `promptSnippet` forwarded from built-in tool definitions so overridden tools (`bash`, `read`, `grep`, `find`, `ls`, `edit`, `write`) still appear in the system prompt's Available tools section

## 0.1.0

- Initial compact outlined renderers for `read`, `bash`, `grep`, `find`, and `ls`.
