import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { clearAllPendingRepaints } from "./animation.js";
import { installMessageRenderers, refreshBuiltinNames, shouldStyleTool } from "./patches.js";
import { renderCall, renderResult } from "./tool-renderer.js";

/**
 * Restyles Pi's tool rows without re-registering a single tool.
 *
 * Rendering is claimed through the native `registerToolRenderer` resolver:
 * returning `renderShell: "self"` is what drops Pi's Box framing, so no
 * component patching is involved for tools. Every built-in tool keeps its own
 * definition and executor; tools from other extensions that declare
 * `renderShell: "self"` are left untouched. Message framing (user cards,
 * assistant paragraphs) has no native equivalent and is still patched.
 */
export default function compactTools(pi: ExtensionAPI): void {
	installMessageRenderers(pi);

	// The opt-out rule needs to know which names Pi ships; the registry is only
	// authoritative once the session exists.
	refreshBuiltinNames(pi);
	pi.on("session_start", () => refreshBuiltinNames(pi));
	pi.on("session_shutdown", () => clearAllPendingRepaints());

	pi.registerToolRenderer((toolName, next) => {
		if (!shouldStyleTool(toolName, next())) return undefined;
		return {
			renderShell: "self",
			renderCall: (args, theme, context) => renderCall(toolName, args, theme, context),
			renderResult: (result, options, theme, context) => renderResult(toolName, result, options, theme, context),
		};
	});
}
