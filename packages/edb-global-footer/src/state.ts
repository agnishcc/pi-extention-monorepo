import type { AssistantMessage } from "@earendil-works/pi-ai";
import { buildSessionContext } from "@earendil-works/pi-coding-agent";
import type { ThinkingLevel } from "./types";

/**
 * Derived footer numbers, computed once per session mutation instead of once per
 * repaint.
 *
 * `render()` used to walk the whole session three times per frame — once to
 * aggregate token usage, once to rebuild the session context for the thinking
 * level, once to reverse-scan for the agent mode. With the shimmer timer and
 * streaming updates that was ~10-15 full walks per second on a hot path that
 * grows with session length.
 *
 * The cache key is `messageCount:leafId`, which is O(1) to read, plus explicit
 * invalidation from the events that mutate a message in place (`message_end`).
 */

const AGENT_MODE_ENTRY_TYPE = "agent-mode:active";

export type FooterSnapshot = {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	cost: number;
	cacheHitRate: number | undefined;
	thinkingLevel: ThinkingLevel;
	agentMode: string | null;
};

const EMPTY: FooterSnapshot = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	cost: 0,
	cacheHitRate: undefined,
	thinkingLevel: "off",
	agentMode: null,
};

function activeAgentMode(entries: any[]): string | null {
	for (let i = entries.length - 1; i >= 0; i--) {
		const entry = entries[i];
		if (entry?.type !== "custom" || entry.customType !== AGENT_MODE_ENTRY_TYPE) continue;
		const mode = entry.data?.mode;
		if (mode === null) return null;
		if (typeof mode === "string" && mode.length > 0) return mode;
	}
	return null;
}

function computeSnapshot(ctx: any, entries: any[]): FooterSnapshot {
	let input = 0;
	let output = 0;
	let cacheRead = 0;
	let cacheWrite = 0;
	let cost = 0;
	let cacheHitRate: number | undefined;

	for (const entry of entries) {
		if (entry?.type !== "message" || entry.message.role !== "assistant") continue;
		const message = entry.message as AssistantMessage;
		if (message.stopReason === "error" || message.stopReason === "aborted") continue;
		input += message.usage.input;
		output += message.usage.output;
		cacheRead += message.usage.cacheRead;
		cacheWrite += message.usage.cacheWrite;
		cost += message.usage.cost.total;
		const promptTokens = message.usage.input + message.usage.cacheRead + message.usage.cacheWrite;
		cacheHitRate = promptTokens > 0 ? (message.usage.cacheRead / promptTokens) * 100 : undefined;
	}

	let thinkingLevel: ThinkingLevel = "off";
	try {
		const context = buildSessionContext(entries as any, ctx.sessionManager.getLeafId?.() ?? null);
		thinkingLevel = (context.thinkingLevel || "off") as ThinkingLevel;
	} catch {
		// A partial session must not break the footer.
	}

	return {
		input,
		output,
		cacheRead,
		cacheWrite,
		cost,
		cacheHitRate,
		thinkingLevel,
		agentMode: activeAgentMode(entries),
	};
}

export class FooterState {
	private key: string | undefined;
	private snapshot: FooterSnapshot = EMPTY;

	/** Called from event handlers; the next render recomputes once. */
	invalidate(): void {
		this.key = undefined;
	}

	/** O(1) when nothing changed since the last call. */
	refresh(ctx: any): FooterSnapshot {
		const entries: any[] = ctx?.sessionManager?.getEntries?.() ?? [];
		const leafId = ctx?.sessionManager?.getLeafId?.() ?? null;
		const key = `${entries.length}:${leafId}`;
		if (key === this.key) return this.snapshot;
		this.snapshot = computeSnapshot(ctx, entries);
		this.key = key;
		return this.snapshot;
	}

	get(): FooterSnapshot {
		return this.snapshot;
	}
}
