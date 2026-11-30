/**
 * Shared text primitives for EDB extensions.
 *
 * Two different needs that used to be reimplemented per package:
 *
 *   1. **Measurement** — removing colour codes so a string can be padded to a
 *      column. Narrow on purpose: only SGR sequences, never touches content.
 *   2. **Replay** — rendering text the extension does not control (tool output,
 *      file content, system prompt) into the terminal. Must strip every control
 *      sequence, because replaying them corrupts the screen and lets the payload
 *      drive the terminal (OSC 52 clipboard writes, cursor and device queries).
 */

/** SGR colour/style sequences only. Safe for measuring text we coloured ourselves. */
const SGR_SEQUENCE = /\x1b\[[0-9;]*m/g;

const UNSAFE_TERMINAL_ESCAPE = new RegExp(
	"(?:\\u001B\\]|\\u009D)[\\s\\S]*?(?:\\u0007|\\u001B\\x5C|\\u009C)" +
		"|(?:\\u001B[PX^_]|\\u0090)[\\s\\S]*?(?:\\u001B\\x5C|\\u009C)" +
		"|(?:\\u001B\\[|\\u009B)[0-?]*[ -/]*[@-~]" +
		"|\\u001B[@-_]",
	"g",
);

/** Remove colour/style codes. Use before measuring or comparing rendered lines. */
export function stripAnsi(text: string): string {
	return text.replace(SGR_SEQUENCE, "");
}

/**
 * Remove terminal control sequences and normalise line endings.
 *
 * Use before painting or copying any text the extension does not own.
 */
export function sanitizeTerminalText(text: string): string {
	if (!text) return "";
	return text
		.replace(UNSAFE_TERMINAL_ESCAPE, "")
		.replace(/\x1B/g, "")
		.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, "")
		.replace(/\r\n/g, "\n")
		.replace(/\r/g, "\n");
}

/** Collapse whitespace into a single line. */
export function oneLine(value: unknown): string {
	return String(value ?? "")
		.replace(/\s+/g, " ")
		.trim();
}

/** Truncate with a trailing ellipsis when the text exceeds `max` characters. */
export function truncateWithEllipsis(text: string, max: number): string {
	if (max <= 0) return "";
	return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}
