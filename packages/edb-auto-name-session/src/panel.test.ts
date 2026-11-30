import { describe, expect, it } from "vitest";
import { buildModelChoices } from "./models";
import { filterChoices, settingRows } from "./panel";

const choices = buildModelChoices({
	getAvailable: () => [
		{ provider: "opencode", id: "big-pickle" },
		{ provider: "openai-codex", id: "gpt-6.1-sol" },
		{ provider: "minimax", id: "MiniMax-M3.1-Flash" },
	],
});

describe("settingRows", () => {
	it("lists the settings in display order", () => {
		expect(settingRows().map((row) => row.id)).toEqual(["enabled", "model", "name", "close"]);
	});
});

describe("filterChoices", () => {
	it("keeps every entry — including the session-model sentinel — when the query is empty", () => {
		expect(filterChoices("", choices).map((choice) => choice.label)).toHaveLength(4);
		expect(filterChoices("   ", choices).map((choice) => choice.label)).toHaveLength(4);
	});

	it("fuzzy-matches on the provider/id label", () => {
		const result = filterChoices("bigpickle", choices).map((choice) => choice.label);
		expect(result).toContain("opencode/big-pickle");
		expect(result).not.toContain("minimax/MiniMax-M3.1-Flash");
	});

	it("matches by provider", () => {
		const result = filterChoices("codex", choices).map((choice) => choice.label);
		expect(result).toContain("openai-codex/gpt-6.1-sol");
	});

	it("returns nothing for a query that cannot match", () => {
		expect(filterChoices("zzzzz", choices)).toHaveLength(0);
	});

	it("does not mutate the input list", () => {
		const before = [...choices];
		filterChoices("codex", choices);
		expect(choices).toEqual(before);
	});
});
