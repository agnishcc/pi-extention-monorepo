import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { RateWindow, UsageSnapshot } from "./common";
import { formatReset, readPiAuth } from "./common";

// OpenCode Go exposes one meter per quota window. Documented at
// https://opencode.ai/docs/console/go (GET with a Go personal/service key).
const USAGE_URL = "https://opencode.ai/inference/go/v1/usage";

const METERS: Array<{ key: string; label: string }> = [
	{ key: "rolling", label: "5h" },
	{ key: "weekly", label: "Week" },
	{ key: "monthly", label: "Month" },
];

function keyFromEntry(entry: any): string | undefined {
	if (typeof entry?.key === "string" && entry.key) return entry.key;
	if (typeof entry?.access === "string" && entry.access) return entry.access;
	return undefined;
}

function loadOpencodeGoKey(): string | undefined {
	const auth = readPiAuth();
	const fromPi = keyFromEntry(auth?.["opencode-go"]);
	if (fromPi) return fromPi;

	const opencodeAuthPath = path.join(os.homedir(), ".local", "share", "opencode", "auth.json");
	try {
		if (fs.existsSync(opencodeAuthPath)) {
			const data = JSON.parse(fs.readFileSync(opencodeAuthPath, "utf-8"));
			const fromOpencode = keyFromEntry(data?.["opencode-go"]);
			if (fromOpencode) return fromOpencode;
		}
	} catch {}

	if (process.env.OPENCODE_GO_API_KEY) return process.env.OPENCODE_GO_API_KEY;

	return undefined;
}

function toDate(value: unknown): Date | undefined {
	if (typeof value !== "string" || value.length === 0) return undefined;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * Map the Go usage payload to rate windows:
 * { usage: { rolling: { status, percent, resetsAt }, weekly: {...}, monthly: {...} } }
 */
export function parseOpencodeGoUsage(data: any): RateWindow[] {
	const usage = data?.usage;
	if (!usage || typeof usage !== "object") return [];

	const windows: RateWindow[] = [];
	for (const { key, label } of METERS) {
		const meter = usage[key];
		if (!meter || typeof meter !== "object") continue;

		const percent = typeof meter.percent === "number" ? meter.percent : Number(meter.percent);
		if (!Number.isFinite(percent)) continue;

		const usedPercent = meter.status === "rate-limited" ? 100 : Math.max(0, Math.min(100, percent));
		const resetsAt = toDate(meter.resetsAt);

		windows.push({
			label,
			usedPercent,
			resetDescription: resetsAt ? formatReset(resetsAt) : undefined,
			resetsAt,
		});
	}

	return windows;
}

export async function fetchOpencodeGoUsage(): Promise<UsageSnapshot> {
	const snapshot: UsageSnapshot = { provider: "opencode-go", displayName: "OpenCode Go", windows: [] };

	const apiKey = loadOpencodeGoKey();
	if (!apiKey) {
		return { ...snapshot, error: "No credentials" };
	}

	try {
		const controller = new AbortController();
		setTimeout(() => controller.abort(), 6000);

		const res = await fetch(USAGE_URL, {
			headers: {
				Authorization: `Bearer ${apiKey}`,
				Accept: "application/json",
				// Cloudflare intermittently challenges non-browser user agents on the gateway.
				"User-Agent":
					"Mozilla/5.0 (compatible; edb-usage-stats; +https://github.com/agnishcc/pi-extention-monorepo)",
			},
			signal: controller.signal,
		});

		if (res.status === 401) {
			return { ...snapshot, error: "Invalid API key" };
		}

		if (res.status === 403) {
			let message = "OpenCode Go subscription required";
			try {
				const body = (await res.json()) as any;
				message = body?.error?.message || body?.message || message;
			} catch {}
			return { ...snapshot, error: message };
		}

		if (!res.ok) {
			return { ...snapshot, error: `HTTP ${res.status}` };
		}

		const data = (await res.json()) as any;
		return { ...snapshot, windows: parseOpencodeGoUsage(data) };
	} catch (err) {
		const message = err instanceof Error ? err.message : "Failed to fetch";
		return { ...snapshot, error: message };
	}
}
