import { AssistantMessageComponent, type ExtensionAPI, UserMessageComponent } from "@earendil-works/pi-coding-agent";
import { Markdown } from "@earendil-works/pi-tui";
import { ASSISTANT_MESSAGE_PATCH_SYMBOL, USER_MESSAGE_MARKER_SYMBOL, USER_MESSAGE_PATCH_SYMBOL } from "./constants.js";
import { DottedParagraph, frameUserMessage, randomUserMessageMarker, ThinkingParagraph } from "./message-frame.js";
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

// ── Built-in name resolution ─────────────────────────────────────
//
// The resolver only receives a tool name, so the "extension tool declared
// renderShell: self, leave it alone" rule needs to know which names Pi ships.
// Resolved from the tool registry rather than hardcoded.
//
// `null` means "not known yet": styling everything is the safe failure mode,
// because a wrong guess would strand a built-in on Pi's native renderer.

let builtinNames: Set<string> | null = null;

export function refreshBuiltinNames(pi: ExtensionAPI): void {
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
		if (names.length > 0) builtinNames = new Set(names);
	} catch {
		// Leave it unknown; styling every tool is the safe failure mode.
	}
}

/** Test seam: forget the registry-derived name set. */
export function resetBuiltinNamesForTests(): void {
	builtinNames = null;
}

/**
 * Whether this tool row should take the compact renderer.
 *
 * A tool that declares `renderShell: "self"` brings its own framing, unless it
 * is one of Pi's built-ins (`edit` ships its own diff UI and sets self, but we
 * still restyle it).
 */
export function shouldStyleTool(
	toolName: string,
	downstream: { renderShell?: "default" | "self" } | undefined,
): boolean {
	if (downstream?.renderShell === "self" && builtinNames !== null && !builtinNames.has(toolName)) {
		return false;
	}
	return true;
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
