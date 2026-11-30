import { initTheme } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import compactTools from "./index.js";
import { resetBuiltinNamesForTests, shouldStyleTool } from "./patches.js";
import { sanitizeToolOutput } from "./text.js";
import type { CompactTheme } from "./types.js";

initTheme("dark");

// ── Harness ──────────────────────────────────────────────────────
//
// The tool surface is claimed through the native registerToolRenderer resolver,
// so tests drive the resolver directly instead of inspecting prototypes.

type Resolver = (
	toolName: string,
	next: () => { renderShell?: "default" | "self" } | undefined,
) => { renderShell?: "default" | "self"; renderCall: any; renderResult: any } | undefined;

const theme: CompactTheme = {
	fg: (_color: any, text: string) => text,
	bg: (_color: any, text: string) => text,
	bold: (text: string) => text,
};

const builtinTools = ["read", "bash", "edit", "write", "grep", "find", "ls"].map((name) => ({
	name,
	sourceInfo: { source: "builtin", path: `builtin:${name}` },
}));

function harness(tools: any[] = builtinTools) {
	let resolver: Resolver | undefined;
	const events = new Map<string, Array<(...args: unknown[]) => void>>();
	const pi = {
		on(name: string, handler: (...args: unknown[]) => void) {
			const list = events.get(name) ?? [];
			list.push(handler);
			events.set(name, list);
		},
		getAllTools: () => tools,
		registerToolRenderer(candidate: Resolver) {
			resolver = candidate;
		},
	} as any;

	const test = {
		pi,
		tools,
		resolve(toolName: string, downstream?: { renderShell?: "default" | "self" }) {
			if (!resolver) throw new Error("resolver was not registered");
			return resolver(toolName, () => downstream);
		},
		emit(name: string, ...args: unknown[]) {
			for (const handler of events.get(name) ?? []) handler(...args);
		},
	};
	compactTools(pi);
	return test;
}

function renderFor(toolName: string, result: any = { content: [{ type: "text", text: "one\ntwo" }] }): string {
	const entry = harness().resolve(toolName);
	if (!entry) throw new Error("expected the tool to be styled");
	const context = { args: {}, toolCallId: `call-${toolName}`, isError: false, invalidate: () => {} };
	return entry.renderResult(result, { expanded: false, isPartial: false }, theme, context).render(80).join("\n");
}

describe("tool renderer resolver", () => {
	it("claims Pi's render shell for built-in tools", () => {
		const entry = harness().resolve("read");
		expect(entry?.renderShell).toBe("self");
	});

	it("restyles edit even though Pi's definition declares renderShell: self", () => {
		const entry = harness().resolve("edit", { renderShell: "self" });
		expect(entry?.renderShell).toBe("self");
		expect(renderFor("edit")).toContain("● ");
	});

	it("leaves extension tools that bring their own shell alone", () => {
		expect(harness().resolve("custom_card", { renderShell: "self" })).toBeUndefined();
	});

	it("styles extension tools that do not declare a shell", () => {
		expect(harness().resolve("custom_tool", { renderShell: "default" })).toBeDefined();
	});

	it("styles everything while the registry is unknown", () => {
		resetBuiltinNamesForTests();
		expect(shouldStyleTool("custom_card", { renderShell: "self" })).toBe(true);
	});

	it("renders the compact row and status line", () => {
		const rendered = renderFor("read");
		expect(rendered).toContain("● ");
		expect(rendered).toContain("└─");
	});

	it("refuses to render for a tool it does not style", () => {
		expect(harness().resolve("custom_card", { renderShell: "self" })).toBeUndefined();
	});

	it("learns the built-in set again on session_start", () => {
		resetBuiltinNamesForTests();
		const tools: any[] = [];
		const test = harness(tools);
		// Empty registry -> unknown -> styles everything.
		expect(test.resolve("mystery", { renderShell: "self" })).toBeDefined();
		tools.push(...builtinTools);
		test.emit("session_start", {}, { hasUI: false, ui: {} });
		expect(test.resolve("mystery", { renderShell: "self" })).toBeUndefined();
		expect(test.resolve("edit", { renderShell: "self" })).toBeDefined();
	});
});

describe("sanitizeToolOutput", () => {
	it("strips OSC, CSI and control sequences", () => {
		const hostile = "safe\x1b]52;c;cGF5bG9hZA==\x07text\x1b[31mred\x1b[0m\x07end";
		expect(sanitizeToolOutput(hostile)).toBe("safetextredend");
	});

	it("normalises carriage returns", () => {
		expect(sanitizeToolOutput("a\r\nb\rc")).toBe("a\nb\nc");
	});
});
