import { describe, expect, it } from "vitest";
import { parseOpencodeGoUsage } from "./opencode-go.js";

describe("parseOpencodeGoUsage", () => {
	it("maps the rolling, weekly and monthly meters", () => {
		const windows = parseOpencodeGoUsage({
			usage: {
				rolling: { status: "ok", percent: 30, resetsAt: "2026-12-09T09:16:13.000Z" },
				weekly: { status: "ok", percent: 12, resetsAt: "2026-12-14T00:00:00.000Z" },
				monthly: { status: "ok", percent: 34, resetsAt: "2026-12-17T08:28:22.000Z" },
			},
		});

		expect(windows.map((w) => w.label)).toEqual(["5h", "Week", "Month"]);
		expect(windows.map((w) => w.usedPercent)).toEqual([30, 12, 34]);
		expect(windows.every((w) => w.resetsAt instanceof Date)).toBe(true);
		expect(windows.every((w) => typeof w.resetDescription === "string")).toBe(true);
	});

	it("forces 100% for a rate-limited meter", () => {
		const windows = parseOpencodeGoUsage({
			usage: { weekly: { status: "rate-limited", percent: 97, resetsAt: "2026-12-14T00:00:00.000Z" } },
		});

		expect(windows[0].usedPercent).toBe(100);
	});

	it("keeps zero-percent meters", () => {
		const windows = parseOpencodeGoUsage({
			usage: { rolling: { status: "ok", percent: 0, resetsAt: "2026-12-09T12:00:00.000Z" } },
		});

		expect(windows).toHaveLength(1);
		expect(windows[0].usedPercent).toBe(0);
	});

	it("ignores malformed reset timestamps", () => {
		const windows = parseOpencodeGoUsage({ usage: { rolling: { status: "ok", percent: 5, resetsAt: "nope" } } });

		expect(windows[0].resetsAt).toBeUndefined();
		expect(windows[0].resetDescription).toBeUndefined();
	});

	it("returns an empty list for an unexpected payload", () => {
		expect(parseOpencodeGoUsage({})).toEqual([]);
		expect(parseOpencodeGoUsage(null)).toEqual([]);
	});
});
