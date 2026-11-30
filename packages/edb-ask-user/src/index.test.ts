import { describe, expect, it } from "vitest";
import askUserExtension from "./index.js";

/** Minimal ExtensionAPI stub — only the surfaces ask-user touches. */
function harness() {
	const tools = new Map<string, any>();
	const pi = {
		registerTool: (definition: any) => {
			tools.set(definition.name, definition);
		},
		registerCommand: () => {},
		on: () => {},
		events: { on: () => {}, emit: () => {} },
	};
	askUserExtension(pi as any);
	const tool = tools.get("ask_user");
	if (!tool) throw new Error("ask_user tool was not registered");
	return tool;
}

type CustomOptions = {
	blocked?: { kind: string; message: string };
	overlay?: boolean;
	overlayOptions?: { anchor?: string; width?: number };
};

function uiCtx(result: any = { questions: [], answers: [], cancelled: false }) {
	const captured: { options?: CustomOptions; calls: number } = { calls: 0 };
	const ctx = {
		hasUI: true,
		mode: "tui",
		ui: {
			custom: async (_factory: unknown, options: CustomOptions) => {
				captured.calls += 1;
				captured.options = options;
				return result;
			},
		},
	} as any;
	return { ctx, captured };
}

const singleTextQuestion = {
	questions: [{ id: "name", label: "Name", type: "text" as const, prompt: "What is your name?" }],
};

describe("ask_user program status", () => {
	it("reports blocked:question to ctx.ui.custom", async () => {
		const tool = harness();
		const { ctx, captured } = uiCtx();

		await tool.execute("call-1", singleTextQuestion, undefined, undefined, ctx);

		expect(captured.calls).toBe(1);
		expect(captured.options?.blocked).toEqual({
			kind: "question",
			message: "Waiting for your answer",
		});
	});

	it("keeps the blocked status when the prompt is an overlay", async () => {
		const tool = harness();
		const { ctx, captured } = uiCtx();

		await tool.execute("call-2", { ...singleTextQuestion, overlay: true }, undefined, undefined, ctx);

		expect(captured.options?.blocked).toEqual({
			kind: "question",
			message: "Waiting for your answer",
		});
		expect(captured.options?.overlay).toBe(true);
		expect(captured.options?.overlayOptions?.anchor).toBe("center");
	});

	it("does not request overlay options for inline prompts", async () => {
		const tool = harness();
		const { ctx, captured } = uiCtx();

		await tool.execute("call-3", singleTextQuestion, undefined, undefined, ctx);

		expect(captured.options?.overlay).toBeUndefined();
		expect(captured.options?.overlayOptions).toBeUndefined();
	});

	it("returns the structured answer to the model", async () => {
		const tool = harness();
		const { ctx } = uiCtx({
			questions: [{ id: "name", label: "Name", type: "text", prompt: "What is your name?" }],
			answers: [{ id: "name", label: "Ada", wasCustom: true }],
			cancelled: false,
		});

		const result = await tool.execute("call-4", singleTextQuestion, undefined, undefined, ctx);

		expect(result.details.cancelled).toBe(false);
		expect(result.content[0].text).toContain("Name (name): user wrote: Ada");
	});

	it("surfaces cancellation without a pending status leak", async () => {
		const tool = harness();
		const { ctx } = uiCtx({ questions: [], answers: [], cancelled: true });

		const result = await tool.execute("call-5", singleTextQuestion, undefined, undefined, ctx);

		expect(result.details.cancelled).toBe(true);
		expect(result.content[0].text).toContain("cancelled");
	});
});

describe("ask_user guards", () => {
	it("refuses to open the UI without an interactive terminal", async () => {
		const tool = harness();
		const { ctx, captured } = uiCtx();
		ctx.hasUI = false;

		const result = await tool.execute("call-6", singleTextQuestion, undefined, undefined, ctx);

		expect(captured.calls).toBe(0);
		expect(result.details.cancelled).toBe(true);
		expect(result.content[0].text).toContain("requires an interactive terminal");
	});

	it("refuses to open the UI outside TUI mode", async () => {
		const tool = harness();
		const { ctx, captured } = uiCtx();
		ctx.mode = "rpc";

		const result = await tool.execute("call-8", singleTextQuestion, undefined, undefined, ctx);

		expect(captured.calls).toBe(0);
		expect(result.details.cancelled).toBe(true);
		expect(result.content[0].text).toContain("rpc mode");
	});

	it("rejects a choice question with no options before opening the UI", async () => {
		const tool = harness();
		const { ctx, captured } = uiCtx();

		const result = await tool.execute(
			"call-7",
			{ questions: [{ id: "env", label: "Env", type: "choice", prompt: "Which?" }] },
			undefined,
			undefined,
			ctx,
		);

		expect(captured.calls).toBe(0);
		expect(result.details.cancelled).toBe(true);
		expect(result.content[0].text).toContain("has no options");
	});
});
