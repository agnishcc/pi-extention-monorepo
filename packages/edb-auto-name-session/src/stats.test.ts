import { describe, expect, it } from "vitest";
import { formatDuration, formatNamingMessage, formatNamingStats, formatTokenCount } from "./stats";

describe("formatDuration", () => {
	it("uses milliseconds under a second", () => {
		expect(formatDuration(0)).toBe("0ms");
		expect(formatDuration(420)).toBe("420ms");
	});

	it("uses one decimal for short waits", () => {
		expect(formatDuration(1_300)).toBe("1.3s");
		expect(formatDuration(9_940)).toBe("9.9s");
	});

	it("drops the decimal from ten seconds up", () => {
		expect(formatDuration(10_000)).toBe("10s");
		expect(formatDuration(59_400)).toBe("59s");
	});

	it("switches to minutes past a minute", () => {
		expect(formatDuration(60_000)).toBe("1m 0s");
		expect(formatDuration(125_000)).toBe("2m 5s");
	});

	it("does not render nonsense", () => {
		expect(formatDuration(Number.NaN)).toBe("?");
		expect(formatDuration(-5)).toBe("?");
	});
});

describe("formatTokenCount", () => {
	it("prints small counts exactly", () => {
		expect(formatTokenCount(0)).toBe("0");
		expect(formatTokenCount(812)).toBe("812");
	});

	it("compacts thousands", () => {
		expect(formatTokenCount(1_200)).toBe("1.2k");
		expect(formatTokenCount(9_900)).toBe("9.9k");
		expect(formatTokenCount(34_500)).toBe("35k");
	});

	it("does not render nonsense", () => {
		expect(formatTokenCount(Number.NaN)).toBe("?");
		expect(formatTokenCount(-1)).toBe("?");
	});
});

describe("formatNamingStats", () => {
	it("combines tokens and duration for a one-line chip", () => {
		expect(formatNamingStats({ totalTokens: 812, elapsedMs: 1_300 })).toBe("812 tok · 1.3s");
		expect(formatNamingStats({ totalTokens: 34_500, elapsedMs: 12_000 })).toBe("35k tok · 12s");
	});
});

describe("formatNamingMessage", () => {
	it("names the session, the model, and the cost", () => {
		expect(
			formatNamingMessage({
				name: "Mystery Bug Goblin",
				modelLabel: "opencode/big-pickle",
				totalTokens: 812,
				elapsedMs: 1_300,
			}),
		).toBe("Session named: Mystery Bug Goblin · opencode/big-pickle · 812 tok · 1.3s");
	});

	it("keeps a fallback session model visible", () => {
		expect(
			formatNamingMessage({
				name: "Refactor Harness",
				modelLabel: "openai-codex/gpt-6-luna",
				totalTokens: 1_200,
				elapsedMs: 420,
			}),
		).toBe("Session named: Refactor Harness · openai-codex/gpt-6-luna · 1.2k tok · 420ms");
	});
});
