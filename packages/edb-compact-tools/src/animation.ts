/**
 * Pending-row repaint scheduling.
 *
 * A tool row draws its pending indicator from the wall clock, but Pi only pushes
 * a repaint when args or partial results change. A silent call (a `bash` that
 * prints nothing for 30s) therefore leaves the indicator frozen on its first
 * frame. One timer per in-flight row, cleared as soon as the call settles.
 */

const INTERVAL_MS = 180;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export function schedulePendingRepaint(toolCallId: string, invalidate: () => void): void {
	if (timers.has(toolCallId)) return;
	const timer = setTimeout(() => {
		timers.delete(toolCallId);
		invalidate();
	}, INTERVAL_MS);
	timer.unref?.();
	timers.set(toolCallId, timer);
}

export function clearPendingRepaint(toolCallId: string): void {
	const timer = timers.get(toolCallId);
	if (timer === undefined) return;
	clearTimeout(timer);
	timers.delete(toolCallId);
}

export function clearAllPendingRepaints(): void {
	for (const timer of timers.values()) clearTimeout(timer);
	timers.clear();
}
