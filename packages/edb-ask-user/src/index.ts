/**
 * pi-ask-user
 *
 * Provides an `ask_user` tool that lets the LLM ask the user structured
 * questions directly in the terminal UI — without an extra model round-trip.
 *
 * Supports three question modes (freely mixed in one call):
 *   - text    : free-form text input via inline editor
 *   - choice  : pick from a numbered option list (single or multiple-select)
 *
 * Single question   → focused UI, no tab bar, immediate return on answer
 * Multiple questions / any multiple-select → tab-based wizard with a Submit tab
 */

import {
	DEFAULT_MAX_BYTES,
	DEFAULT_MAX_LINES,
	type ExtensionAPI,
	formatSize,
	truncateHead,
} from "@earendil-works/pi-coding-agent";
import { createAskUserComponent } from "./component";
import { renderCall, renderResult } from "./render";
import { AskUserParams } from "./schemas";
import type { AskQuestion, AskResult } from "./types";
import { acquireModalLock, isModalActive, sleep, writeTempJson } from "./utils";

// ── Extension ──────────────────────────────────────────────────────────────────

export default function askUserExtension(pi: ExtensionAPI): void {
	pi.registerTool({
		name: "ask_user",
		label: "Ask User",
		description:
			"Ask the user one or more structured questions directly in the terminal UI. " +
			"Supports free-text input, multiple-choice option lists (single or multi-select), " +
			"and multi-step questionnaires.",
		promptSnippet: "Ask the user a question or questionnaire and get structured answers",
		promptGuidelines: [
			"Use ask_user whenever you need information, a preference, or confirmation — not questions in your response text (avoids an extra LLM round-trip).",
			"Single free-form question → type: 'text'. Multiple-choice → type: 'choice' with options. Pass several questions together for a multi-step flow.",
			"Set multiple: true on a choice question for checkbox-style multi-select.",
			"Choice questions always include a free-text option: 'Type something.' by default; mark your own option isOther: true (e.g. 'Other'), and use customLabel/customPlaceholder to rename it.",
			"Use the header field to title the prompt (e.g. 'Deployment settings').",
			"Set overlay: true for prominent confirmations or when terminal context should stay visible.",
		],
		parameters: AskUserParams,

		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			// ── Guard: interactive mode only ──────────────────────────────────
			if (!ctx.hasUI) {
				return {
					content: [
						{
							type: "text",
							text: "Error: ask_user requires an interactive terminal (UI not available).",
						},
					],
					details: { questions: [], answers: [], cancelled: true } satisfies AskResult,
				};
			}

			// ctx.ui.custom() degrades to `undefined` outside the TUI, which would turn into a
			// "cancelled" result with no way to answer. Fail loudly instead.
			if (ctx.mode !== "tui") {
				return {
					content: [
						{
							type: "text",
							text: `Error: ask_user needs the TUI; it cannot show prompts in ${ctx.mode} mode.`,
						},
					],
					details: { questions: [], answers: [], cancelled: true } satisfies AskResult,
				};
			}

			if (params.questions.length === 0) {
				return {
					content: [{ type: "text", text: "Error: No questions provided." }],
					details: { questions: [], answers: [], cancelled: true } satisfies AskResult,
				};
			}

			// Validate choice questions have options
			for (const q of params.questions) {
				if (q.type === "choice" && (!q.options || q.options.length === 0)) {
					return {
						content: [
							{
								type: "text",
								text: `Error: Question "${q.id}" is type 'choice' but has no options.`,
							},
						],
						details: { questions: [], answers: [], cancelled: true } satisfies AskResult,
					};
				}
			}

			// ── Queue behind any active modal ─────────────────────────────────
			while (isModalActive()) {
				if (signal?.aborted) {
					return {
						content: [{ type: "text", text: "Error: Tool call aborted while waiting for active modal." }],
						details: { questions: [], answers: [], cancelled: true } satisfies AskResult,
					};
				}
				await sleep(100);
			}

			// Normalise questions (fill in derived defaults)
			const questions: AskQuestion[] = params.questions.map((q, i) => ({
				...q,
				label: q.label || `Q${i + 1}`,
			})) as AskQuestion[];

			const useOverlay = params.overlay ?? false;
			// Native Pi program status (OSC 7501): terminals that support it (e.g. rex) show Pi as
			// blocked with kind "question" while the questionnaire waits. Pi clears the record on done().
			const customOpts = {
				blocked: { kind: "question" as const, message: "Waiting for your answer" },
				...(useOverlay
					? {
							overlay: true,
							overlayOptions: {
								anchor: "center" as const,
								maxHeight: "80%" as `${number}%`,
								width: 96,
							},
						}
					: {}),
			};

			// ── Acquire modal lock + save hardware cursor ─────────────────────
			const releaseModalLock = acquireModalLock();
			let restoreHardwareCursor: (() => void) | undefined;

			let result: AskResult;
			try {
				result = await ctx.ui.custom<AskResult>((tui, theme, _kb, done) => {
					const prev = (tui as any).getShowHardwareCursor?.();
					if (prev !== undefined) {
						(tui as any).setShowHardwareCursor?.(true);
						restoreHardwareCursor = () => (tui as any).setShowHardwareCursor?.(prev);
					}
					return createAskUserComponent(tui, theme, done, questions, {
						header: params.header,
						useOverlay,
					});
				}, customOpts);
			} finally {
				restoreHardwareCursor?.();
				releaseModalLock();
			}

			// ── Build response for LLM ────────────────────────────────────────
			if (result.cancelled) {
				return {
					content: [{ type: "text", text: "User cancelled the prompt." }],
					details: result satisfies AskResult,
				};
			}

			const lines = result.answers.map((a) => {
				const q = questions.find((x) => x.id === a.id);
				const label = q?.label ?? a.id;
				if (a.labels && a.labels.length > 1) {
					const parts = a.labels.map((lbl, i) => {
						const idx = a.optionIndices?.[i];
						return idx ? `${idx}. ${lbl}` : lbl;
					});
					return `${label} (${a.id}): user selected: ${parts.join(", ")}`;
				}
				if (a.wasCustom) return `${label} (${a.id}): user wrote: ${a.label}`;
				return `${label} (${a.id}): user selected: ${a.optionIndex}. ${a.label}`;
			});

			const text = lines.join("\n");

			// ── Truncate large responses ──────────────────────────────────────
			const full = JSON.stringify(result, null, 2);
			const truncation = truncateHead(full, { maxBytes: DEFAULT_MAX_BYTES, maxLines: DEFAULT_MAX_LINES });

			if (!truncation.truncated) {
				return {
					content: [{ type: "text", text }],
					details: result satisfies AskResult,
				};
			}

			const artifact = await writeTempJson(full);
			const omittedLines = Math.max(0, truncation.totalLines - truncation.outputLines);
			const omittedBytes = Math.max(0, truncation.totalBytes - truncation.outputBytes);
			const artifactNote = artifact.path
				? ` Full output saved to: ${artifact.path}`
				: artifact.error
					? ` Full output preservation failed: ${artifact.error}`
					: "";
			const truncationNotice =
				`[Output truncated: showing ${truncation.outputLines} of ${truncation.totalLines} lines ` +
				`(${formatSize(truncation.outputBytes)} of ${formatSize(truncation.totalBytes)}). ` +
				`${omittedLines} lines (${formatSize(omittedBytes)}) omitted.${artifactNote}]`;

			return {
				content: [{ type: "text", text: `${text}\n\n${truncationNotice}` }],
				details: result satisfies AskResult,
			};
		},

		renderCall,
		renderResult,
	});
}
