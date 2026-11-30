import { describe, expect, it } from "vitest";
import diffFilesExtension from "./index.js";

function harness() {
	const commands = new Map<string, any>();
	const pi = {
		registerCommand: (name: string, definition: any) => commands.set(name, definition),
		on: () => {},
		events: { on: () => {}, emit: () => {} },
	};
	diffFilesExtension(pi as any);
	return commands;
}

describe("edb-diff-files registration", () => {
	it("registers /files and keeps /diff-files as an alias", () => {
		const commands = harness();
		expect(commands.has("files")).toBe(true);
		expect(commands.has("diff-files")).toBe(true);
		expect(commands.get("diff-files").handler).toBe(commands.get("files").handler);
		expect(commands.get("diff-files").description).toContain("Deprecated alias");
	});

	it("offers argument completions for tracked files", () => {
		const commands = harness();
		expect(commands.get("files").getArgumentCompletions("")).toEqual([]);
	});

	it("reports blocked:question while the viewer waits for input", async () => {
		const commands = harness();
		const captured: { options?: any; calls: number } = { calls: 0 };
		const ctx = {
			hasUI: true,
			mode: "tui",
			ui: {
				custom: async (_factory: unknown, options: any) => {
					captured.calls += 1;
					captured.options = options;
					return undefined;
				},
				notify: () => {},
				setWidget: () => {},
			},
		};

		await commands.get("files").handler("", ctx);

		expect(captured.calls).toBe(1);
		expect(captured.options?.blocked).toEqual({ kind: "question", message: "Changed files" });
	});

	it("lists files instead of opening the viewer outside TUI mode", async () => {
		const commands = harness();
		const captured: { options?: any; calls: number; notices: string[] } = { calls: 0, notices: [] };
		const ctx = {
			hasUI: true,
			mode: "rpc",
			ui: {
				custom: async (_factory: unknown, options: any) => {
					captured.calls += 1;
					captured.options = options;
					return undefined;
				},
				notify: (message: string) => captured.notices.push(message),
				setWidget: () => {},
			},
		};

		await commands.get("files").handler("", ctx);

		expect(captured.calls).toBe(0);
		expect(captured.notices.join("\n")).toContain("No files changed yet.");
	});
});
