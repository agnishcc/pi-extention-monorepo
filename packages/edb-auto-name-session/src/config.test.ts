import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, normalizeConfig } from "./config";
import { buildModelChoices, describeModel, formatModelRef, parseModelLabel, resolveModel } from "./models";

describe("normalizeConfig", () => {
	it("returns defaults for junk input", () => {
		expect(normalizeConfig(null)).toEqual(DEFAULT_CONFIG);
		expect(normalizeConfig("nope")).toEqual(DEFAULT_CONFIG);
		expect(normalizeConfig(42)).toEqual(DEFAULT_CONFIG);
	});

	it("preserves an explicit null model as follow-the-session", () => {
		expect(normalizeConfig({ model: null }).model).toBeNull();
		// A missing key keeps the default model instead.
		expect(normalizeConfig({}).model).toEqual(DEFAULT_CONFIG.model);
	});

	it("drops malformed model refs", () => {
		expect(normalizeConfig({ model: { provider: "", id: "x" } }).model).toBeNull();
		expect(normalizeConfig({ model: { provider: "p" } }).model).toBeNull();
	});

	it("clamps maxChars into a sane range", () => {
		expect(normalizeConfig({ maxChars: 5 }).maxChars).toBe(DEFAULT_CONFIG.maxChars);
		expect(normalizeConfig({ maxChars: 1000 }).maxChars).toBe(80);
		expect(normalizeConfig({ maxChars: 32 }).maxChars).toBe(32);
		expect(normalizeConfig({ maxChars: "wide" }).maxChars).toBe(DEFAULT_CONFIG.maxChars);
	});

	it("keeps boolean switches only when they are booleans", () => {
		expect(normalizeConfig({ enabled: false }).enabled).toBe(false);
		expect(normalizeConfig({ enabled: "false" }).enabled).toBe(DEFAULT_CONFIG.enabled);
		expect(normalizeConfig({ announce: false }).announce).toBe(false);
	});
});

describe("model labels", () => {
	it("round-trips provider/id", () => {
		expect(parseModelLabel("opencode/big-pickle")).toEqual({ provider: "opencode", id: "big-pickle" });
		expect(parseModelLabel("openai-codex/gpt-6.1-sol")).toEqual({
			provider: "openai-codex",
			id: "gpt-6.1-sol",
		});
	});

	it("maps the sentinel and junk labels to the session model", () => {
		expect(parseModelLabel("Session model (default)")).toBeNull();
		expect(parseModelLabel("")).toBeNull();
		expect(parseModelLabel("noslash")).toBeNull();
		expect(parseModelLabel("/leading")).toBeNull();
		expect(parseModelLabel("trailing/")).toBeNull();
	});

	it("formats refs and the fallback label", () => {
		expect(formatModelRef({ provider: "a", id: "b" })).toBe("a/b");
		expect(formatModelRef(null)).toBe("Session model (default)");
	});
});

describe("buildModelChoices", () => {
	it("puts the sentinel first and sorts the rest", () => {
		const registry = {
			getAvailable: () => [
				{ provider: "z", id: "one" },
				{ provider: "a", id: "two" },
				{ provider: "", id: "broken" },
			],
		};
		const labels = buildModelChoices(registry).map((choice) => choice.label);
		expect(labels).toEqual(["Session model (default)", "a/two", "z/one"]);
	});

	it("survives a registry without getAvailable", () => {
		expect(buildModelChoices(undefined).map((choice) => choice.label)).toEqual(["Session model (default)"]);
	});
});

describe("resolveModel", () => {
	const registry = {
		find: (provider: string, id: string) =>
			provider === "opencode" && id === "big-pickle" ? { provider, id } : undefined,
	};
	const sessionModel = { provider: "session", id: "model" };

	it("prefers the configured model when it exists", () => {
		expect(resolveModel(registry, DEFAULT_CONFIG, sessionModel)).toEqual({
			provider: "opencode",
			id: "big-pickle",
		});
	});

	it("falls back to the session model when the configured one is missing", () => {
		const config = { ...DEFAULT_CONFIG, model: { provider: "gone", id: "model" } };
		expect(resolveModel(registry, config, sessionModel)).toEqual(sessionModel);
	});

	it("gives up instead of falling back when fallback is disabled", () => {
		const config = {
			...DEFAULT_CONFIG,
			model: { provider: "gone", id: "model" },
			fallbackToSessionModel: false,
		};
		expect(resolveModel(registry, config, sessionModel)).toBeUndefined();
	});

	it("uses the session model when none is configured", () => {
		expect(resolveModel(registry, { ...DEFAULT_CONFIG, model: null }, sessionModel)).toEqual(sessionModel);
	});
});

describe("describeModel", () => {
	it("describes the fallback chain", () => {
		expect(describeModel(DEFAULT_CONFIG, { provider: "openai-codex", id: "gpt" })).toBe(
			"opencode/big-pickle · falls back to session model",
		);
	});

	it("describes the session model", () => {
		expect(describeModel({ ...DEFAULT_CONFIG, model: null }, { provider: "p", id: "m" })).toBe("session model (p/m)");
	});
});
