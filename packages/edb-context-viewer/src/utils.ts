/**
 * Shared utility helpers for edb-context-viewer.
 */

/** Format a token count as a human-readable string (e.g. 45k, 1.2M). */
export const formatTokens = (n: number | null | undefined): string => {
	if (n == null) return "N/A";
	if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
	if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
	return n.toString();
};

// ── Terminal escape sanitisation ─────────────────────────────────
//
// Everything this overlay shows — the system prompt, tool results, message
// history — is arbitrary text. Replaying raw control sequences into the TUI
// corrupts the screen and lets the payload drive the terminal (OSC 52 clipboard
// writes, cursor/device queries). Strip before styling and before copying.

export { sanitizeTerminalText as sanitizeDisplayText } from "@agnishc/edb-protocol/text";
