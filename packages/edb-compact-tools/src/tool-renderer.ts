import { keyHint } from "@earendil-works/pi-coding-agent";
import { clearPendingRepaint, schedulePendingRepaint } from "./animation.js";
import { BranchToolBlock, EmptyBlock } from "./branch-tool-block.js";
import { MAX_EXPANDED_LINES } from "./constants.js";
import { formatExpandedLines } from "./expanded-lines.js";
import { cleanToolOutputText, lineCount, previewLines, textContent } from "./text.js";
import { callLabel, purple, summaryFor, toolColor, toolDisplayName } from "./tool-meta.js";
import type { CompactTheme, ToolBlockKind } from "./types.js";

// ── Color resolution ─────────────────────────────────────────────

function resolveColor(toolName: string, args?: any, override?: string): string {
	if (override) return override;
	return toolColor(toolName, args);
}

function makeColorFn(color: string, theme: CompactTheme): (text: string) => string {
	return color === "purple" ? purple : (text: string) => theme.fg(color, text);
}

// ── Line builders ────────────────────────────────────────────────

function topLine(_toolName: string, theme: CompactTheme, label: string, _args?: any): string {
	return theme.fg("toolOutput", label);
}

function midLine(_toolName: string, theme: CompactTheme, text: string): string {
	return theme.fg("toolOutput", text);
}

function mutedLine(theme: CompactTheme, text: string): string {
	return theme.fg("muted", text);
}

function bottomLine(_toolName: string, _theme: CompactTheme, text = ""): string {
	return text.trimEnd();
}

// ── Block builders ───────────────────────────────────────────────

function toolText(
	kind: ToolBlockKind,
	toolName: string,
	lines: string[],
	theme: CompactTheme,
	borderColor: string,
	args?: any,
	options?: { pending?: boolean; shimmerText?: string },
): BranchToolBlock {
	const color = resolveColor(toolName, args, borderColor);
	return new BranchToolBlock(kind, lines, theme, makeColorFn(color, theme), options);
}

// ── Renderers ────────────────────────────────────────────────────

export function renderCall(_toolName: string, _args: any, _theme: CompactTheme, _context: any) {
	return new EmptyBlock();
}

export function renderResult(toolName: string, result: any, options: any, theme: CompactTheme, context: any) {
	const args = context?.args;
	const toolCallId: string | undefined = typeof context?.toolCallId === "string" ? context.toolCallId : undefined;

	if (options?.isPartial) {
		const partialText = cleanToolOutputText(textContent(result));
		const mode = toolName === "bash" ? "tail" : "head";
		const preview = partialText.trim()
			? previewLines(partialText, mode, 5).map((line) => midLine(toolName, theme, line))
			: [];
		// Keep the pending indicator moving while the call produces no output.
		if (toolCallId) schedulePendingRepaint(toolCallId, () => context?.invalidate?.());
		return toolText(
			"full",
			toolName,
			[
				topLine(toolName, theme, callLabel(toolName, args), args),
				...preview,
				bottomLine(toolName, theme, theme.fg("muted", "running…")),
			],
			theme,
			"muted",
			args,
			{ pending: true, shimmerText: toolDisplayName(toolName, args) },
		);
	}

	if (toolCallId) clearPendingRepaint(toolCallId);

	const summary = summaryFor(toolName, result);
	const text = textContent(result);
	const failed = Boolean(context?.isError || result?.isError);
	const statusColor = failed ? "error" : "success";
	const statusIcon = failed ? "✗" : "✓";
	const expandHint = options?.expanded ? "" : ` ${keyHint("app.tools.expand", "expand")}`;

	const top = topLine(toolName, theme, callLabel(toolName, args), args);
	const bottom = bottomLine(
		toolName,
		theme,
		`${theme.fg(statusColor, statusIcon)} ${theme.fg("toolOutput", summary)}${expandHint}`,
	);
	const borderColor = failed ? "error" : toolColor(toolName, args) === "purple" ? "purple" : "success";

	if (!options?.expanded || !text.trim()) {
		return toolText("full", toolName, [top, bottom], theme, borderColor, args, {
			shimmerText: toolDisplayName(toolName, args),
		});
	}

	const diff = toolName === "edit" && typeof result?.details?.diff === "string" ? result.details.diff : "";
	const previewText = diff || text;
	const lines = formatExpandedLines(toolName, previewText, theme, args);
	if (lineCount(previewText) > MAX_EXPANDED_LINES) {
		const omitted = lineCount(previewText) - MAX_EXPANDED_LINES;
		lines.push(mutedLine(theme, `… ${omitted} more line(s)`));
	}
	lines.unshift(top);
	lines.push(bottomLine(toolName, theme, `${theme.fg(statusColor, statusIcon)} ${theme.fg("toolOutput", summary)}`));
	return toolText("full", toolName, lines, theme, borderColor, args, { shimmerText: toolDisplayName(toolName, args) });
}
