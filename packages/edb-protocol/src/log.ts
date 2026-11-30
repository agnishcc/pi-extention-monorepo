import { appendFile, mkdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * Diagnostics sink for EDB extensions.
 *
 * A live Pi session owns stdout and stderr. Anything written there mid-render
 * lands in the middle of the transcript and corrupts the screen, so failures that
 * still need to be observable — a dead Postgres pool, a missing API key, a
 * malformed settings file — go to a file next to the agent directory instead.
 *
 * Contract: this must never throw, never block, and never write to a terminal.
 */

const MAX_FILE_BYTES = 1_000_000;

function agentDir(): string {
	const override = process.env.PI_CODING_AGENT_DIR;
	return override && override.length > 0 ? override : join(homedir(), ".pi", "agent");
}

function fileNameFor(scope: string): string {
	// Deliberately no dots: the scope is untrusted input and must not be able to
	// escape the log directory or masquerade as another file.
	const safe = scope.replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
	return `${safe.replace(/^-+|-+$/g, "") || "edb"}.log`;
}

function describe(error: unknown): string {
	if (error === undefined || error === null) return "";
	if (error instanceof Error) return error.stack ? `${error.message}\n${error.stack}` : error.message;
	if (typeof error === "object") {
		try {
			return JSON.stringify(error);
		} catch {
			return String(error);
		}
	}
	return String(error);
}

/** `undefined` = not resolved yet, `null` = disabled for this process. */
const sinks = new Map<string, { path: string; bytes: number } | null>();
let dirReady: Promise<unknown> | undefined;

function ensureDir(dir: string): Promise<unknown> {
	dirReady ??= mkdir(dir, { recursive: true }).catch(() => undefined);
	return dirReady;
}

async function append(scope: string, line: string): Promise<void> {
	const cached = sinks.get(scope);
	if (cached === null) return;
	const dir = join(agentDir(), "logs");
	try {
		await ensureDir(dir);
		let sink = cached;
		if (!sink) {
			const path = join(dir, fileNameFor(scope));
			const info = await stat(path).catch(() => undefined);
			sink = { path, bytes: info?.size ?? 0 };
			if (sink.bytes > MAX_FILE_BYTES) {
				sinks.set(scope, null);
				return;
			}
			sinks.set(scope, sink);
		}
		await appendFile(sink.path, line);
		sink.bytes += Buffer.byteLength(line);
		if (sink.bytes > MAX_FILE_BYTES) sinks.set(scope, null);
	} catch {
		// A broken diagnostics path must not become a second failure.
		sinks.set(scope, null);
	}
}

/**
 * Record a diagnostic without touching the terminal.
 *
 * @param scope Short stable identifier, used as the log file name.
 * @param message One-line description of what failed.
 * @param error Optional error or context object; its stack is preserved.
 */
export function logDiagnostic(scope: string, message: string, error?: unknown): void {
	try {
		const detail = describe(error);
		const line = `${new Date().toISOString()} [${scope}] ${message}${detail ? `: ${detail}` : ""}\n`;
		void append(scope, line);
	} catch {
		// Never propagate: diagnostics are best-effort by design.
	}
}

/** Absolute path of the log file for a scope, for user-facing hints. */
export function diagnosticLogPath(scope: string): string {
	return join(agentDir(), "logs", fileNameFor(scope));
}
