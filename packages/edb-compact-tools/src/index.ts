import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { installMessageRenderers, installToolRendererPatch } from "./patches.js";

/**
 * Restyles Pi's tool rows without re-registering a single tool.
 *
 * Every built-in tool keeps its own definition and executor; only the component
 * renderers are replaced. Tools from other extensions that declare
 * `renderShell: "self"` are left untouched.
 */
export default function compactTools(pi: ExtensionAPI): void {
	installToolRendererPatch(pi);
	installMessageRenderers(pi);
}
