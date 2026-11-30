import { describe, expect, it } from "vitest";
import { FooterState } from "./state.js";

function usage(input: number, output: number, cacheRead = 0, cacheWrite = 0, cost = 0) {
	return { input, output, cacheRead, cacheWrite, cost: { total: cost } };
}

function assistantEntry(u: ReturnType<typeof usage>, stopReason = "stop") {
	return { type: "message", message: { role: "assistant", stopReason, usage: u } };
}

function ctxFor(entries: any[], leafId = "leaf-1") {
	return { sessionManager: { getEntries: () => entries, getLeafId: () => leafId } };
}

describe("FooterState", () => {
	it("aggregates assistant usage and skips aborted or errored messages", () => {
		const state = new FooterState();
		const ctx = ctxFor([
			assistantEntry(usage(100, 50, 20, 10, 0.5)),
			assistantEntry(usage(10, 10), "aborted"),
			assistantEntry(usage(10, 10), "error"),
		]);
		const snapshot = state.refresh(ctx);
		expect(snapshot.input).toBe(100);
		expect(snapshot.output).toBe(50);
		expect(snapshot.cacheRead).toBe(20);
		expect(snapshot.cacheWrite).toBe(10);
		expect(snapshot.cost).toBeCloseTo(0.5);
	});

	it("reuses the snapshot while the session shape is unchanged", () => {
		const state = new FooterState();
		const entries = [assistantEntry(usage(1, 1))];
		const first = state.refresh(ctxFor(entries));
		const second = state.refresh(ctxFor(entries));
		expect(second).toBe(first);
	});

	it("recomputes after invalidation, so in-place usage updates are picked up", () => {
		const state = new FooterState();
		const entries = [assistantEntry(usage(1, 1))];
		const first = state.refresh(ctxFor(entries));
		entries[0]!.message.usage = usage(90, 1) as any;
		state.invalidate();
		const second = state.refresh(ctxFor(entries));
		expect(second).not.toBe(first);
		expect(second.input).toBe(90);
	});

	it("recomputes when the message count changes", () => {
		const state = new FooterState();
		const entries: any[] = [];
		expect(state.refresh(ctxFor(entries)).input).toBe(0);
		entries.push(assistantEntry(usage(7, 3)));
		expect(state.refresh(ctxFor(entries)).input).toBe(7);
	});

	it("resolves the most recent agent mode and honours the clear marker", () => {
		const state = new FooterState();
		const entries = [
			{ type: "custom", customType: "agent-mode:active", data: { mode: "plan" } },
			{ type: "custom", customType: "agent-mode:active", data: { mode: "build" } },
		];
		expect(state.refresh(ctxFor(entries)).agentMode).toBe("build");

		entries.push({ type: "custom", customType: "agent-mode:active", data: { mode: null } } as any);
		state.invalidate();
		expect(state.refresh(ctxFor(entries)).agentMode).toBeNull();
	});
});
