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
});
