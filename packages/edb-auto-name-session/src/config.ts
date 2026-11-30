import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/**
 * Package-owned settings, deliberately *not* stored in Pi's `settings.json`.
 *
 * Pi keeps its own copy of `settings.json` in memory and can rewrite the file
 * while a session is live, so an extension writing there risks losing the write.
 * A separate file is safe to write at any time.
 */

export type ModelRef = { provider: string; id: string };

export type AutoNameConfig = {
	/** Master switch. When false, nothing is generated and nothing is injected. */
	enabled: boolean;
	/** `null` follows the session model (or the fallback chain). */
	model: ModelRef | null;
	/** When the configured model is unavailable, fall back instead of giving up. */
	fallbackToSessionModel: boolean;
	/** Hard cap on the generated title. */
	maxChars: number;
	/** Notify in the TUI when a name is applied. */
	announce: boolean;
};

/** A cheap model was the previous hardcoded choice; keep it, but now overridable. */
export const DEFAULT_CONFIG: AutoNameConfig = {
	enabled: true,
	model: { provider: "opencode", id: "big-pickle" },
	fallbackToSessionModel: true,
	maxChars: 60,
	announce: true,
};

const MIN_CHARS = 10;
const MAX_CHARS = 80;

export function configPath(): string {
	const dir = process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
	return join(dir, "edb-auto-name-session.json");
}

function asModelRef(value: unknown): ModelRef | null {
	if (!value || typeof value !== "object") return null;
	const provider = (value as ModelRef).provider;
	const id = (value as ModelRef).id;
	if (typeof provider !== "string" || typeof id !== "string") return null;
	if (!provider.trim() || !id.trim()) return null;
	return { provider: provider.trim(), id: id.trim() };
}

/** Accept partial or hand-edited files without ever throwing. */
export function normalizeConfig(raw: unknown): AutoNameConfig {
	const source = (raw && typeof raw === "object" ? raw : {}) as Partial<AutoNameConfig>;
	const maxChars = Number(source.maxChars);

	return {
		enabled: typeof source.enabled === "boolean" ? source.enabled : DEFAULT_CONFIG.enabled,
		// An explicit `null` means "follow the session model" and must be preserved,
		// so only a missing key falls back to the default.
		model: "model" in source ? asModelRef(source.model) : DEFAULT_CONFIG.model,
		fallbackToSessionModel:
			typeof source.fallbackToSessionModel === "boolean"
				? source.fallbackToSessionModel
				: DEFAULT_CONFIG.fallbackToSessionModel,
		maxChars:
			Number.isFinite(maxChars) && maxChars >= MIN_CHARS
				? Math.min(Math.round(maxChars), MAX_CHARS)
				: DEFAULT_CONFIG.maxChars,
		announce: typeof source.announce === "boolean" ? source.announce : DEFAULT_CONFIG.announce,
	};
}

export function loadConfig(): AutoNameConfig {
	try {
		return normalizeConfig(JSON.parse(readFileSync(configPath(), "utf8")));
	} catch {
		return { ...DEFAULT_CONFIG };
	}
}

export function saveConfig(config: AutoNameConfig): void {
	const path = configPath();
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
}
