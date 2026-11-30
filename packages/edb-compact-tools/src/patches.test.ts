import { initTheme, ToolExecutionComponent } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it } from "vitest";
import compactTools from "./index.js";
import { sanitizeToolOutput } from "./text.js";

initTheme("dark");

const ui = { requestRender() {} } as any;

const builtinTools = ["read", "bash", "edit", "write", "grep", "find", "ls"].map((name) => ({
	name,
	sourceInfo: { source: "builtin", path: `builtin:${name}` },
}));

function install(tools: any[] = builtinTools) {
	const events = new Map<string, Array<(...args: unknown[]) => void>>();
	compactTools({
		on(name: string, handler: (...args: unknown[]) => void) {
			const list = events.get(name) ?? [];
			list.push(handler);
			events.set(name, list);
		},
		getAllTools: () => tools,
	} as any);
	return (name: string, ...args: unknown[]) => {
		for (const handler of events.get(name) ?? []) handler(...args);
	};
}

function renderTool(name: string, toolDefinition?: any): string {
	const component = new ToolExecutionComponent(name, `call-${name}`, {}, {}, toolDefinition, ui, process.cwd());
	component.updateResult({ content: [{ type: "text", text: "one\ntwo" }] } as any, false);
	return component.render(80).join("\n");
}

const cleanups: Array<() => void> = [];

afterEach(() => {
	while (cleanups.length > 0) cleanups.pop()?.();
});

describe("tool renderer patch", () => {
	it("restyles built-in tools without re-registering them", () => {
		const emit = install();
		cleanups.push(() => emit("session_shutdown"));
		const rendered = renderTool("read");
		expect(rendered).toContain("● ");
		expect(rendered).toContain("└─");
	});

	it("restyles edit, whose built-in definition declares renderShell: self", () => {
		const emit = install();
		cleanups.push(() => emit("session_shutdown"));
		// Pi's built-in edit tool ships its own diff UI and sets renderShell: "self".
		// Only an extension-supplied definition may opt out of restyling.
		const rendered = renderTool("edit");
		expect(rendered).toContain("● ");
		expect(rendered).toContain("└─");
	});

	it("restyles edit on the 1.3 component shape (no builtInToolDefinition field)", () => {
		const emit = install();
		cleanups.push(() => emit("session_shutdown"));
		emit("session_start", {}, { hasUI: false });
		// SDK 1.3 dropped builtInToolDefinition: the component keeps a single
		// toolDefinition handed in by the session registry, and for a built-in that
		// object carries renderShell: "self".
		const editDefinition = { name: "edit", label: "edit", description: "", parameters: {}, renderShell: "self" };
		const rendered = renderTool("edit", editDefinition);
		expect(rendered).toContain("● ");
		expect(rendered).toContain("└─");
	});

	it("restyles edit when Pi passes its definition through toolDefinition", () => {
		const emit = install();
		cleanups.push(() => emit("session_shutdown"));
		// Interactive mode hands the session registry's definition in as
		// `toolDefinition` (interactive-mode.js: `new ToolExecutionComponent(...,
		// this.getRegisteredToolDefinition(name), ...)`), and for a built-in that
		// object is the built-in definition with renderShell: "self".
		const editDefinition = { name: "edit", label: "edit", description: "", parameters: {}, renderShell: "self" };
		const rendered = renderTool("edit", editDefinition);
		expect(rendered).toContain("● ");
		expect(rendered).toContain("└─");
	});

	it("leaves tools that declare their own render shell alone", () => {
		const emit = install();
		cleanups.push(() => emit("session_shutdown"));
		const definition = {
			name: "custom_card",
			label: "custom",
			description: "",
			parameters: {},
			renderShell: "self",
			renderCall: () => ({ render: () => ["ORIGINAL"], invalidate() {} }),
			execute: async () => ({ content: [] }),
		};
		const rendered = renderTool("custom_card", definition);
		expect(rendered).toContain("ORIGINAL");
		expect(rendered).not.toContain("● ");
	});

	it("restores the original renderers on shutdown", () => {
		const emit = install();
		const prototype = ToolExecutionComponent.prototype as any;
		const installed = prototype.getCallRenderer;
		emit("session_shutdown");
		expect(prototype.getCallRenderer).not.toBe(installed);
	});

	it("re-installs cleanly after shutdown", () => {
		const first = install();
		first("session_shutdown");
		const second = install();
		cleanups.push(() => second("session_shutdown"));
		expect(renderTool("bash")).toContain("● ");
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
