import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { RateWindow, UsageSnapshot } from "./common";
import { formatReset, readPiAuth } from "./common";

// `token_plan/remains` is the endpoint used by MiniMax's own CLI; the legacy
// openplatform path returns the same shape and stays as a fallback.
const ENDPOINTS = [
	"https://api.minimax.io/v1/token_plan/remains",
	"https://api.minimax.io/v1/api/openplatform/coding_plan/remains",
];

const MODEL_LABELS: Record<string, string> = {
	general: "Coding",
	video: "Video",
};

// Server-side status codes used on both windows.
const STATUS_EXHAUSTED = 2;
const STATUS_UNLIMITED = 3;

interface ModelRemains {
	model_name?: string;
	current_interval_status?: number;
	current_weekly_status?: number;
	current_interval_remaining_percent?: number;
	current_weekly_remaining_percent?: number;
	current_interval_total_count?: number;
	current_weekly_total_count?: number;
	current_interval_usage_count?: number;
	current_weekly_usage_count?: number;
	remains_time?: number;
	weekly_remains_time?: number;
	end_time?: number;
	weekly_end_time?: number;
}

function loadMinimaxApiKey(): string | undefined {
	// pi auth.json first
	const auth = readPiAuth();
	if (auth?.["minimax-coding-plan"]?.key) return auth["minimax-coding-plan"].key;
	if (auth?.minimax?.key) return auth.minimax.key;
	if (auth?.minimax?.access) return auth.minimax.access;

	// Fallback to opencode auth
	const opencodeAuthPath = path.join(os.homedir(), ".local", "share", "opencode", "auth.json");
	try {
		if (fs.existsSync(opencodeAuthPath)) {
			const data = JSON.parse(fs.readFileSync(opencodeAuthPath, "utf-8"));
			if (data["minimax-coding-plan"]?.key) return data["minimax-coding-plan"].key;
			if (data.minimax?.key) return data.minimax.key;
		}
	} catch {}

	// Environment variable fallback
	if (process.env.MINIMAX_API_KEY) return process.env.MINIMAX_API_KEY;

	return undefined;
}

function clampPercent(value: number): number {
	return Math.max(0, Math.min(100, value));
}

/**
 * Compute a used percentage for one window.
 *
 * `*_remaining_percent` is authoritative: on current plans the total/usage counts
 * come back as 0, so dividing them yields 0% no matter how much is consumed.
 * The count fallback assumes the legacy coding_plan semantics where
 * `*_usage_count` is the *remaining* count.
 */
function windowUsedPercent(
	status: number | undefined,
	remainingPercent: number | undefined,
	total: number | undefined,
	usageCount: number | undefined,
): number | undefined {
	if (status === STATUS_EXHAUSTED) return 100;
	// Unlimited (or a bucket that is not part of this plan) has no meaningful bar.
	if (status === STATUS_UNLIMITED) return undefined;

	if (typeof remainingPercent === "number" && Number.isFinite(remainingPercent)) {
		return clampPercent(100 - remainingPercent);
	}

	if (typeof total === "number" && total > 0 && typeof usageCount === "number" && Number.isFinite(usageCount)) {
		return clampPercent(((total - usageCount) / total) * 100);
	}

	return undefined;
}

function resetDescription(remainsMs: number | undefined): string | undefined {
	if (typeof remainsMs !== "number" || !Number.isFinite(remainsMs) || remainsMs <= 0) return undefined;
	return formatReset(new Date(Date.now() + remainsMs));
}

function toDate(ms: number | undefined): Date | undefined {
	if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return undefined;
	const date = new Date(ms);
	return Number.isNaN(date.getTime()) ? undefined : date;
}

function modelWindows(model: ModelRemains): RateWindow[] {
	const windows: RateWindow[] = [];

	const interval = windowUsedPercent(
		model.current_interval_status,
		model.current_interval_remaining_percent,
		model.current_interval_total_count,
		model.current_interval_usage_count,
	);
	if (interval !== undefined) {
		windows.push({
			label: "5h",
			usedPercent: interval,
			resetDescription: resetDescription(model.remains_time),
			resetsAt: toDate(model.end_time),
		});
	}

	const weekly = windowUsedPercent(
		model.current_weekly_status,
		model.current_weekly_remaining_percent,
		model.current_weekly_total_count,
		model.current_weekly_usage_count,
	);
	if (weekly !== undefined) {
		windows.push({
			label: "Week",
			usedPercent: weekly,
			resetDescription: resetDescription(model.weekly_remains_time),
			resetsAt: toDate(model.weekly_end_time),
		});
	}

	return windows;
}

export function parseMinimaxUsage(data: any): RateWindow[] {
	const models: ModelRemains[] = Array.isArray(data?.model_remains) ? data.model_remains : [];
	if (models.length === 0) return [];

	const primary = models.find((m) => m.model_name === "general") ?? models[0];
	const windows = modelWindows(primary);

	// Other buckets (e.g. video) only appear when the plan actually meters them.
	for (const model of models) {
		if (model === primary) continue;
		const extra = modelWindows(model);
		if (extra.length === 0) continue;

		const label = MODEL_LABELS[model.model_name ?? ""] ?? model.model_name ?? "Other";
		for (const window of extra) {
			windows.push({ ...window, label: `${label} ${window.label}` });
		}
	}

	return windows;
}

export async function fetchMinimaxUsage(): Promise<UsageSnapshot> {
	const apiKey = loadMinimaxApiKey();
	if (!apiKey) {
		return { provider: "minimax", displayName: "MiniMax", windows: [], error: "No credentials" };
	}

	const headers = {
		Authorization: `Bearer ${apiKey}`,
		Accept: "application/json",
		"Content-Type": "application/json",
	};

	for (const endpoint of ENDPOINTS) {
		try {
			const controller = new AbortController();
			setTimeout(() => controller.abort(), 6000);

			const res = await fetch(endpoint, { headers, signal: controller.signal });
			if (!res.ok) continue;

			const data = (await res.json()) as any;

			// Validate response structure (some regions omit base_resp entirely).
			if (data?.base_resp && data.base_resp.status_code !== 0) continue;

			const models = Array.isArray(data?.model_remains) ? data.model_remains : [];
			if (models.length === 0) continue;

			return { provider: "minimax", displayName: "MiniMax", windows: parseMinimaxUsage(data) };
		} catch {}
	}

	return { provider: "minimax", displayName: "MiniMax", windows: [], error: "Failed to fetch" };
}
