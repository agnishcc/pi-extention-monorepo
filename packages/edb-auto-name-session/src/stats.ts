/**
 * Human-readable stats for a completed naming run.
 *
 * Naming is a background side quest — the user never asked for it, so the only
 * useful feedback is "it happened, it cost this much, it took this long".
 */

export type NamingStats = {
	totalTokens: number;
	elapsedMs: number;
};

export type NamingReport = NamingStats & {
	name: string;
	/** `provider/model-id` of the model that produced the title. */
	modelLabel: string;
};

export function formatDuration(ms: number): string {
	if (!Number.isFinite(ms) || ms < 0) return "?";
	if (ms < 1_000) return `${Math.round(ms)}ms`;
	const seconds = ms / 1_000;
	if (seconds < 10) return `${seconds.toFixed(1)}s`;
	if (seconds < 60) return `${Math.round(seconds)}s`;
	const minutes = Math.floor(seconds / 60);
	return `${minutes}m ${Math.round(seconds % 60)}s`;
}

export function formatTokenCount(tokens: number): string {
	if (!Number.isFinite(tokens) || tokens < 0) return "?";
	if (tokens < 1_000) return `${Math.round(tokens)}`;
	if (tokens < 10_000) return `${(tokens / 1_000).toFixed(1)}k`;
	return `${Math.round(tokens / 1_000)}k`;
}

/** `812 tok · 1.3s` — deliberately terse. */
export function formatNamingStats(stats: NamingStats): string {
	return `${formatTokenCount(stats.totalTokens)} tok · ${formatDuration(stats.elapsedMs)}`;
}

/** Full completion line: what it was named, by which model, at what cost. */
export function formatNamingMessage(report: NamingReport): string {
	return `Session named: ${report.name} · ${report.modelLabel} · ${formatNamingStats(report)}`;
}
