import {
	AssistantMessageComponent,
	type ExtensionAPI,
	ToolExecutionComponent,
	UserMessageComponent,
} from "@earendil-works/pi-coding-agent";
import { Markdown } from "@earendil-works/pi-tui";
import { clearAllPendingRepaints } from "./animation.js";
import {
	ASSISTANT_MESSAGE_PATCH_SYMBOL,
	TOOL_EXECUTION_PATCH_SYMBOL,
	USER_MESSAGE_MARKER_SYMBOL,
	USER_MESSAGE_PATCH_SYMBOL,
} from "./constants.js";
import { DottedParagraph, frameUserMessage, randomUserMessageMarker, ThinkingParagraph } from "./message-frame.js";
import { renderCall, renderResult } from "./tool-renderer.js";
import type { CompactTheme } from "./types.js";

// ── Shared state ─────────────────────────────────────────────────

let activeTheme: CompactTheme | undefined;

function fallbackTheme(): CompactTheme {
	return {
		fg: (_color: any, text: string) => text,
		bg: (_color: any, text: string) => text,
		bold: (text: string) => text,
	};
}

// ── Tool renderer patch ──────────────────────────────────────────
//
// Rendering is taken over at the component level only. No built-in tool is
// re-registered: `ToolExecutionComponent.updateDisplay()` resolves its renderers
// through these four prototype methods on every args/result/expand change, so
// patching them captures every tool — built-in and extension alike — without
// owning any tool name in the registry.
//
// Ownership rules:
//   * Tools that declare `renderShell: "self"` draw their own framing; we step
//     aside so other extensions keep their cards.
//   * The patch chains to whatever was installed before it (`downstream`) and
//     only restores a method it still owns, so unloading cannot clobber another
//     extension's patch.

type ToolRenderMethods = {
	hasRendererDefinition: (...args: any[]) => any;
	getRenderShell: (...args: any[]) => any;
	getCallRenderer: (...args: any[]) => any;
	getResultRenderer: (...args: any[]) => any;
};

type ToolRendererPatch = {
	version: 1;
	prototype: any;
	active: boolean;
	downstream: ToolRenderMethods;
	installed: ToolRenderMethods;
};

const PATCH_METHODS = ["hasRendererDefinition", "getRenderShell", "getCallRenderer", "getResultRenderer"] as const;

function prototypeMethods(prototype: any): ToolRenderMethods | undefined {
	if (!prototype) return undefined;
	for (const method of PATCH_METHODS) {
		if (typeof prototype[method] !== "function") return undefined;
	}
	return {
		hasRendererDefinition: prototype.hasRendererDefinition,
		getRenderShell: prototype.getRenderShell,
		getCallRenderer: prototype.getCallRenderer,
		getResultRenderer: prototype.getResultRenderer,
	};
}

/** Pin the patch slot on globalThis so `/reload` finds the previous install. */
type PatchSlots = { [TOOL_EXECUTION_PATCH_SYMBOL]?: ToolRendererPatch };

function patchSlot(): PatchSlots {
	return globalThis as unknown as PatchSlots;
}

function previousPatch(): ToolRendererPatch | undefined {
	const candidate = patchSlot()[TOOL_EXECUTION_PATCH_SYMBOL];
	if (!candidate || candidate.version !== 1) return undefined;
	return candidate;
}

/**
 * If the recorded patch is still mounted, hand back its downstream methods so
 * the new install layers on top of the true originals instead of itself.
 */
function downstreamFor(
	prototype: any,
	current: ToolRenderMethods,
	previous: ToolRendererPatch | undefined,
): ToolRenderMethods {
	if (!previous || !previous.active || previous.prototype !== prototype) return current;
	const chained: any = {};
	for (const method of PATCH_METHODS) {
		chained[method] = current[method] === previous.installed[method] ? previous.downstream[method] : current[method];
	}
	return chained as ToolRenderMethods;
}

/** Restore only the methods this patch still owns. */
function restorePatch(patch: ToolRendererPatch): void {
	if (!patch.active) return;
	patch.active = false;
	for (const method of PATCH_METHODS) {
		if (patch.prototype[method] === patch.installed[method]) {
			patch.prototype[method] = patch.downstream[method];
		}
	}
}

/**
 * A tool that asks for its own render shell brings its own framing. Leave it
 * alone — that is how an extension declares "do not restyle me".
 *
 * Pi's built-in `edit` also declares `renderShell: "self"` because it ships a
 * native diff UI, so only a non-builtin may opt out.
 */
function declaresOwnShell(component: any): boolean {
	const declared = component?.toolDefinition?.renderShell ?? component?.builtInToolDefinition?.renderShell;
	if (declared !== "self") return false;
	// Unknown registry: prefer styling, because a wrong guess strands a built-in
	// on Pi's native renderer.
	if (builtinToolNames === null) return false;
	return !builtinToolNames.has(toolNameOf(component));
}

function shouldStyle(component: any, patch: ToolRendererPatch): boolean {
	if (!patch.active) return false;
	return !declaresOwnShell(component);
}

function toolNameOf(component: any): string {
	const name = component?.toolName ?? component?.toolDefinition?.name ?? component?.builtInToolDefinition?.name;
	return typeof name === "string" && name.length > 0 ? name : "tool";
}

/**
 * Names Pi itself ships, resolved from the tool registry rather than hardcoded.
 *
 * `null` means "not known yet".
 *
 * This cannot read `component.builtInToolDefinition`: that field exists in SDK
 * 0.83 but was removed in 1.3, where `ToolExecutionComponent` keeps a single
 * `toolDefinition` handed in by the session registry. Reading it silently
 * returned `undefined` on 1.3 and left `edit` on the native renderer.
 */
let builtinToolNames: Set<string> | null = null;

function refreshBuiltinToolNames(pi: ExtensionAPI): void {
	try {
		const tools = typeof pi.getAllTools === "function" ? pi.getAllTools() : [];
		if (!Array.isArray(tools) || tools.length === 0) return;
		const names = tools
			.filter((tool: any) => {
				const source = tool?.sourceInfo?.source;
				const path = tool?.sourceInfo?.path;
				return source === "builtin" || (typeof path === "string" && path.startsWith("builtin:"));
			})
			.map((tool: any) => String(tool?.name ?? ""))
			.filter((name: string) => name.length > 0);
		if (names.length > 0) builtinToolNames = new Set(names);
	} catch {
		// Leave it unknown; styling every tool is the safe failure mode.
	}
}

export function installToolRendererPatch(pi: ExtensionAPI): void {
	const prototype = ToolExecutionComponent?.prototype as any;
	const current = prototypeMethods(prototype);
	if (!prototype || !current) return;

	const previous = previousPatch();
	const downstream = downstreamFor(prototype, current, previous);
	// A live patch from a previous module instance would keep this module's theme
	// state stranded in the old closure; unwind it before installing fresh.
	if (previous?.active) restorePatch(previous);

	const patch: ToolRendererPatch = {
		version: 1,
		prototype,
		active: true,
		downstream,
		installed: undefined as unknown as ToolRenderMethods,
	};

	patch.installed = {
		hasRendererDefinition: function (this: any, ...args: any[]) {
			if (shouldStyle(this, patch)) return true;
			return patch.downstream.hasRendererDefinition.apply(this, args);
		},
		getRenderShell: function (this: any, ...args: any[]) {
			if (shouldStyle(this, patch)) return "self";
			return patch.downstream.getRenderShell.apply(this, args);
		},
		getCallRenderer: function (this: any, ...args: any[]) {
			if (shouldStyle(this, patch)) {
				const toolName = toolNameOf(this);
				return (callArgs: any, theme: CompactTheme, context: any) => renderCall(toolName, callArgs, theme, context);
			}
			return patch.downstream.getCallRenderer.apply(this, args);
		},
		getResultRenderer: function (this: any, ...args: any[]) {
			if (shouldStyle(this, patch)) {
				const toolName = toolNameOf(this);
				return (result: any, options: any, theme: CompactTheme, context: any) =>
					renderResult(toolName, result, options, theme, context);
			}
			return patch.downstream.getResultRenderer.apply(this, args);
		},
	};

	for (const method of PATCH_METHODS) prototype[method] = (patch.installed as any)[method];
	patchSlot()[TOOL_EXECUTION_PATCH_SYMBOL] = patch;

	// Resolve which names Pi ships as built-ins: the opt-out rule needs it, and the
	// registry is authoritative once the session starts.
	refreshBuiltinToolNames(pi);
	pi.on("session_start", () => refreshBuiltinToolNames(pi));

	const uninstall = () => {
		clearAllPendingRepaints();
		restorePatch(patch);
		if (patchSlot()[TOOL_EXECUTION_PATCH_SYMBOL] === patch) {
			delete patchSlot()[TOOL_EXECUTION_PATCH_SYMBOL];
		}
	};
	pi.on("session_shutdown", uninstall);
}

// ── Message renderer patches ─────────────────────────────────────

export function installMessageRenderers(pi: ExtensionAPI): void {
	const userProto = UserMessageComponent?.prototype as any;
	if (userProto && !userProto[USER_MESSAGE_PATCH_SYMBOL] && typeof userProto.render === "function") {
		const originalRender = userProto.render as (width: number) => string[];
		userProto.render = function compactUserMessageRender(this: any, width: number): string[] {
			const box = this?.contentBox;
			if (box) {
				box.paddingY = 0;
				box.setBgFn?.(undefined);
				box.invalidate?.();
			}
			const frameWidth = Math.max(1, width - 1);
			if (!this[USER_MESSAGE_MARKER_SYMBOL]) this[USER_MESSAGE_MARKER_SYMBOL] = randomUserMessageMarker();
			const rendered = originalRender.call(this, Math.max(1, frameWidth - 2));
			return frameUserMessage(
				rendered,
				frameWidth,
				activeTheme ?? fallbackTheme(),
				this[USER_MESSAGE_MARKER_SYMBOL],
			);
		};
		userProto[USER_MESSAGE_PATCH_SYMBOL] = { originalRender };
	}

	const assistantProto = AssistantMessageComponent?.prototype as any;
	if (
		assistantProto &&
		!assistantProto[ASSISTANT_MESSAGE_PATCH_SYMBOL] &&
		typeof assistantProto.updateContent === "function"
	) {
		const originalUpdateContent = assistantProto.updateContent;
		assistantProto.updateContent = function compactAssistantUpdateContent(this: any, message: any): void {
			originalUpdateContent.call(this, message);
			const container = this?.contentContainer;
			if (!container?.children) return;
			const markdownTheme = this?.markdownTheme;
			for (let i = container.children.length - 1; i >= 0; i--) {
				const child = container.children[i];
				if (!(child instanceof Markdown)) continue;
				const markdownChild = child as any;
				const text = markdownChild.text;
				if (typeof text !== "string" || text.length === 0) continue;
				const isThinking = Boolean(markdownChild.defaultTextStyle?.italic);
				container.children[i] = isThinking
					? new ThinkingParagraph(text, markdownTheme, markdownChild.defaultTextStyle)
					: new DottedParagraph(text, markdownTheme);
			}
		};
		assistantProto[ASSISTANT_MESSAGE_PATCH_SYMBOL] = { originalUpdateContent };
	}

	pi.on("session_start", (_event, ctx) => {
		if (ctx.hasUI) activeTheme = ctx.ui.theme as unknown as CompactTheme;
	});
	pi.on("session_shutdown", () => {
		const userState = userProto?.[USER_MESSAGE_PATCH_SYMBOL];
		if (userState) {
			userProto.render = userState.originalRender;
			delete userProto[USER_MESSAGE_PATCH_SYMBOL];
		}
		const assistantState = assistantProto?.[ASSISTANT_MESSAGE_PATCH_SYMBOL];
		if (assistantState) {
			assistantProto.updateContent = assistantState.originalUpdateContent;
			delete assistantProto[ASSISTANT_MESSAGE_PATCH_SYMBOL];
		}
		activeTheme = undefined;
	});
}
