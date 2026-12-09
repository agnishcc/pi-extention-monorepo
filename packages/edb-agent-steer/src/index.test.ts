import { describe, expect, it, vi } from "vitest";
import steerExtension from "./index.js";

vi.mock("@earendil-works/pi-tui", () => ({
	matchesKey: () => false,
	truncateToWidth: (text: string) => text,
}));

const image = { type: "image", data: "aW1hZ2U=", mimeType: "image/png" };

type Choice = "steer" | "queue" | "edit" | "discard";

/** Fake Pi API: records sendUserMessage, notify and setEditorText calls, and answers the prompt with `choice`. */
function harness(choice: Choice) {
	let onInput: ((event: any, ctx: any) => Promise<any>) | undefined;
	const sent: { content: unknown; options: unknown }[] = [];
	const notices: { message: string; type?: string }[] = [];
	const editorTexts: string[] = [];
	const pi = {
		on: (name: string, handler: (event: any, ctx: any) => Promise<any>) => {
			if (name === "input") onInput = handler;
		},
		registerCommand: () => {},
		sendUserMessage: (content: unknown, options: unknown) => sent.push({ content, options }),
	};
	steerExtension(pi as any);
	const ctx = {
		hasUI: true,
		isIdle: () => false,
		ui: {
			custom: async () => choice,
			notify: (message: string, type?: string) => notices.push({ message, type }),
			setEditorText: (text: string) => editorTexts.push(text),
		},
	};
	const submit = (event: Record<string, unknown>) => onInput!({ type: "input", source: "interactive", ...event }, ctx);
	return { submit, sent, notices, editorTexts };
}

describe("steer input with attached images", () => {
	it("steer sends the text and attached images as one content array", async () => {
		const { submit, sent } = harness("steer");
		const result = await submit({ text: "look at this", images: [image] });
		expect(result).toEqual({ action: "handled" });
		expect(sent).toEqual([
			{ content: [{ type: "text", text: "look at this" }, image], options: { deliverAs: "steer" } },
		]);
	});

	it("queue sends the text and attached images as one content array", async () => {
		const { submit, sent } = harness("queue");
		const result = await submit({ text: "look at this", images: [image] });
		expect(result).toEqual({ action: "handled" });
		expect(sent).toEqual([
			{ content: [{ type: "text", text: "look at this" }, image], options: { deliverAs: "followUp" } },
		]);
	});

	it("text-only steer and queue send a plain string, as before", async () => {
		for (const [choice, deliverAs] of [
			["steer", "steer"],
			["queue", "followUp"],
		] as const) {
			const { submit, sent } = harness(choice);
			await submit({ text: "just text", images: [] });
			await submit({ text: "just text" });
			expect(sent).toEqual([
				{ content: "just text", options: { deliverAs } },
				{ content: "just text", options: { deliverAs } },
			]);
		}
	});

	it("edit restores the text and says the images were not kept", async () => {
		const { submit, sent, notices, editorTexts } = harness("edit");
		const result = await submit({ text: "look at this", images: [image] });
		expect(result).toEqual({ action: "handled" });
		expect(editorTexts).toEqual(["look at this"]);
		expect(sent).toEqual([]);
		expect(notices).toEqual([
			{
				message: "Text restored to the editor. Attached images were not kept; attach them again before sending.",
				type: "warning",
			},
		]);
	});

	it("edit without images restores the text silently", async () => {
		const { submit, editorTexts, notices } = harness("edit");
		await submit({ text: "just text" });
		expect(editorTexts).toEqual(["just text"]);
		expect(notices).toEqual([]);
	});
});
