/**
 * pi-global-footer
 *
 * Renders a two-line status footer for every session:
 *   Line 1 — working directory · git branch (dirty/ahead/behind) · session name
 *   Line 2 — token usage · tps · context window % · model name · thinking level
 *   Line 3 — extension statuses (when any are active)
 *
 * Git status is refreshed after every turn and on branch change events.
 * Token stats update in real-time during streaming.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createFooterRenderer } from "./footer";
import { readGitStatus } from "./git";
import { hasNerdFonts } from "./icons";
import { FooterState } from "./state";
import { TpsCalculator } from "./tps";
import type { GitStatus } from "./types";
import { installWorkingIndicator } from "./workingIndicator";

// ── Extension ──────────────────────────────────────────────────────────────────

export default function globalFooterExtension(pi: ExtensionAPI): void {
	installWorkingIndicator(pi);
	let tuiRef: { requestRender: () => void } | null = null;
	let gitStatus: GitStatus | null = null;
	let currentCwd = process.cwd();

	// TPS calculator for live throughput
	const tpsCalculator = new TpsCalculator();
	// Derived footer numbers, recomputed once per session mutation.
	const footerState = new FooterState();
	let latestCtx: any = null;

	// Active blocking prompt, fed by ui_prompt_start/ui_prompt_end. Covers built-in and
	// extension dialogs (select/confirm/input/editor/custom), not just our own.
	let waitingPrompt: { kind: "question" | "permission" | "auth"; title?: string } | undefined;

	const requestRender = () => tuiRef?.requestRender();
	let gitRefreshInFlight = false;
	const refreshGit = () => {
		if (gitRefreshInFlight) return;
		gitRefreshInFlight = true;
		void readGitStatus(currentCwd)
			.then((next) => {
				gitStatus = next;
				requestRender();
			})
			.finally(() => {
				gitRefreshInFlight = false;
			});
	};

	pi.on("session_start", async (_event, ctx) => {
		if (!ctx.hasUI) return;
		currentCwd = ctx.cwd;
		latestCtx = ctx;
		footerState.invalidate();
		refreshGit();

		ctx.ui.setFooter((tui, theme, footerData) => {
			tuiRef = tui;

			const descriptor = createFooterRenderer(
				ctx,
				() => gitStatus,
				requestRender,
				hasNerdFonts(),
				() => tpsCalculator.getState(),
				() => footerState.refresh(latestCtx),
				() => waitingPrompt,
			)(tui, theme, footerData);

			return {
				dispose() {
					descriptor.dispose();
					if (tuiRef === tui) tuiRef = null;
				},
				invalidate: descriptor.invalidate,
				render: descriptor.render,
			};
		});
	});

	pi.on("turn_end", async (_event, ctx) => {
		currentCwd = ctx.cwd;
		latestCtx = ctx;
		footerState.invalidate();
		refreshGit();
		requestRender();
	});

	pi.on("ui_prompt_start", async (event: any) => {
		waitingPrompt = { kind: event?.kind === "confirm" ? "permission" : "question", title: event?.title };
		requestRender();
	});

	pi.on("ui_prompt_end", async () => {
		waitingPrompt = undefined;
		requestRender();
	});

	pi.on("model_select", async (_event, ctx) => {
		currentCwd = ctx.cwd;
		latestCtx = ctx;
		footerState.invalidate();
		requestRender();
	});

	// ── TPS tracking during streaming ─────────────────────────────────────────

	pi.on("turn_start", (_event, ctx) => {
		if (ctx) latestCtx = ctx;
		footerState.invalidate();
		tpsCalculator.resetForTurn();
	});

	pi.on("message_update", (event) => {
		if (!tuiRef) return;
		if (event.message.role !== "assistant") return;
		tpsCalculator.onMessageUpdate(event.message);
		requestRender();
	});

	pi.on("message_end", (event, ctx) => {
		if (ctx) latestCtx = ctx;
		// Usage is finalised in place, so the message count alone will not detect it.
		footerState.invalidate();
		if (!tuiRef) return;
		if (event.message.role !== "assistant") return;
		tpsCalculator.onMessageEnd(event.message);
		requestRender();
	});

	pi.on("tool_execution_start", () => {
		tpsCalculator.onToolStart();
	});

	pi.on("tool_execution_end", () => {
		tpsCalculator.onToolEnd();
	});
}
