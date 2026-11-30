import { describe, expect, it } from "vitest";
import todoExtension from "./index.js";

function harness() {
	const commands = new Map<string, any>();
	const tools = new Map<string, any>();
	const pi = {
		registerTool: (definition: any) => tools.set(definition.name, definition),
		registerCommand: (name: string, definition: any) => commands.set(name, definition),
		on: () => {},
		events: { on: () => {}, emit: () => {} },
	};
	todoExtension(pi as any);
	return { commands, tools };
}

describe("edb-todo registration", () => {
	it("registers the task tool surface", () => {
		const { tools } = harness();
		expect([...tools.keys()].sort()).toEqual([
			"TaskCreate",
			"TaskGet",
			"TaskList",
			"TaskOutput",
			"TaskStop",
			"TaskUpdate",
		]);
	});

	it("declares an output schema and returns structured tasks", async () => {
		const { tools } = harness();
		for (const name of ["TaskCreate", "TaskList", "TaskGet", "TaskUpdate"]) {
			expect(tools.get(name).outputSchema).toBeTruthy();
		}
		const list = await tools.get("TaskList").execute("call", {}, undefined, undefined, {} as any);
		expect(list.structuredContent).toEqual({ tasks: [] });
	});

	it("registers /tasks and keeps /todos as an alias", () => {
		const { commands } = harness();
		expect(commands.has("tasks")).toBe(true);
		expect(commands.has("todos")).toBe(true);
		expect(commands.get("todos").handler).toBe(commands.get("tasks").handler);
		expect(commands.get("todos").description).toContain("Deprecated alias");
	});
});

describe("edb-todo command completions", () => {
	it("omits completions when the task list is empty", () => {
		const { commands } = harness();
		expect(commands.get("tasks").getArgumentCompletions("")).toEqual([]);
	});
});
