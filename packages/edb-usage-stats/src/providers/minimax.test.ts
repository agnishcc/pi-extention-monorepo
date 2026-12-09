import { describe, expect, it } from "vitest";
import { parseMinimaxUsage } from "./minimax.js";

function general(overrides: Record<string, any> = {}) {
	return {
		model_name: "general",
		current_interval_status: 1,
		current_interval_remaining_percent: 96,
		current_interval_total_count: 0,
		current_interval_usage_count: 0,
		remains_time: 60 * 60 * 1000,
		end_time: Date.now() + 60 * 60 * 1000,
		current_weekly_status: 1,
		current_weekly_remaining_percent: 99,
		current_weekly_total_count: 0,
		current_weekly_usage_count: 0,
		weekly_remains_time: 24 * 60 * 60 * 1000,
		weekly_end_time: Date.now() + 24 * 60 * 60 * 1000,
		...overrides,
	};
}

function video(overrides: Record<string, any> = {}) {
	return {
		model_name: "video",
		current_interval_status: 3,
		current_interval_remaining_percent: 100,
		current_interval_total_count: 0,
		current_interval_usage_count: 0,
		current_weekly_status: 3,
		current_weekly_remaining_percent: 100,
		current_weekly_total_count: 0,
		current_weekly_usage_count: 0,
		...overrides,
	};
}

describe("parseMinimaxUsage", () => {
	it("uses remaining percentages when totals are zero", () => {
		const windows = parseMinimaxUsage({ model_remains: [general(), video()] });

		expect(windows.map((w) => w.label)).toEqual(["5h", "Week"]);
		expect(windows[0].usedPercent).toBeCloseTo(4);
		expect(windows[1].usedPercent).toBeCloseTo(1);
		expect(windows[0].resetDescription).toBeTruthy();
		expect(windows[1].resetDescription).toBeTruthy();
	});

	it("prefers the percentage over counts when both are present", () => {
		const windows = parseMinimaxUsage({
			model_remains: [general({ current_interval_remaining_percent: 50, current_interval_total_count: 100 })],
		});

		expect(windows[0].usedPercent).toBeCloseTo(50);
	});

	it("treats status 2 as exhausted", () => {
		const windows = parseMinimaxUsage({
			model_remains: [general({ current_interval_status: 2, current_interval_remaining_percent: 12 })],
		});

		expect(windows[0].usedPercent).toBe(100);
	});

	it("skips unlimited buckets that are not part of the plan", () => {
		const windows = parseMinimaxUsage({ model_remains: [video(), general()] });

		expect(windows.map((w) => w.label)).toEqual(["5h", "Week"]);
	});

	it("falls back to counts when percentages are missing", () => {
		const windows = parseMinimaxUsage({
			model_remains: [
				general({
					current_interval_remaining_percent: undefined,
					current_interval_total_count: 100,
					current_interval_usage_count: 25,
				}),
			],
		});

		expect(windows[0].usedPercent).toBeCloseTo(75);
	});

	it("prefixes labels for additional metered buckets", () => {
		const windows = parseMinimaxUsage({
			model_remains: [general(), video({ current_interval_status: 1, current_interval_remaining_percent: 50 })],
		});

		expect(windows.map((w) => w.label)).toEqual(["5h", "Week", "Video 5h"]);
		expect(windows[2].usedPercent).toBeCloseTo(50);
	});

	it("returns an empty list for an unexpected payload", () => {
		expect(parseMinimaxUsage({})).toEqual([]);
		expect(parseMinimaxUsage(null)).toEqual([]);
	});
});
