import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FileTaskStore } from "./file-store.js";
import { TodoWidget } from "./state.js";
import { TaskService } from "./task-service.js";

const actor = { agentId: "root", runId: null };
const directories: string[] = [];

afterEach(async () => {
	await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

// Identity theme: assertions run against plain text, not escape sequences.
const theme = {
	fg: (_color: string, text: string) => text,
	bold: (text: string) => text,
	strikethrough: (text: string) => text,
};
const tui = { terminal: { columns: 120 }, requestRender: () => {} };

async function harness() {
	const directory = await mkdtemp(join(tmpdir(), "edb-todo-widget-"));
	directories.push(directory);
	const store = new FileTaskStore(join(directory, "tasks.json"));
	const service = new TaskService(store);
	const widget = new TodoWidget(store);

	let widgetFactory: any;
	widget.setUICtx({
		setWidget: (_key: string, factory: unknown) => {
			widgetFactory = factory;
		},
	} as any);

	/** Drive one render exactly as the Pi host would. */
	const render = (): string[] => {
		widget.update();
		expect(widgetFactory).toBeTypeOf("function");
		return widgetFactory(tui, theme).render();
	};

	return { store, service, widget, render };
}

const contents = (lines: string[]) => lines.slice(1).map((line) => line.trim());

describe("TodoWidget visible rows", () => {
	it("shows exactly five rows and one overflow line by default", async () => {
		const { service, render } = await harness();
		await service.createMany(
			Array.from({ length: 8 }, (_, index) => ({ content: `Task ${index + 1}` })),
			actor,
		);

		const lines = render();

		expect(lines).toHaveLength(7); // header + 5 rows + overflow
		expect(lines[0]).toContain("8 tasks");
		expect(contents(lines).slice(0, 5)).toEqual(["◻ Task 1", "◻ Task 2", "◻ Task 3", "◻ Task 4", "◻ Task 5"]);
		expect(lines[6]).toContain("… +3 more (run /tasks)");
	});

	it("reports the overflow count relative to the configured cap", async () => {
		const { service, widget, render } = await harness();
		await service.createMany(
			Array.from({ length: 9 }, (_, index) => ({ content: `Task ${index + 1}` })),
			actor,
		);
		widget.setMaxVisible(8);

		const lines = render();

		expect(lines).toHaveLength(10); // header + 8 rows + overflow
		expect(lines.at(-1)).toContain("… +1 more (run /tasks)");
	});

	it("falls back to five rows for invalid caps", async () => {
		const { service, widget, render } = await harness();
		await service.createMany(
			Array.from({ length: 6 }, (_, index) => ({ content: `Task ${index + 1}` })),
			actor,
		);
		widget.setMaxVisible(0);

		const lines = render();

		expect(lines).toHaveLength(7);
		expect(lines.at(-1)).toContain("… +1 more (run /tasks)");
	});

	it("renders no overflow line when every task fits", async () => {
		const { service, render } = await harness();
		await service.createMany([{ content: "One" }, { content: "Two" }], actor);

		const lines = render();

		expect(lines).toHaveLength(3);
		expect(lines.some((line) => line.includes("more"))).toBe(false);
	});
});

describe("TodoWidget active-task pinning", () => {
	it("keeps an in-progress task above the cut even when it is last", async () => {
		const { service, render } = await harness();
		await service.createMany(
			Array.from({ length: 7 }, (_, index) => ({ content: `Task ${index + 1}` })),
			actor,
		);
		await service.applyUpdate("t7", { status: "in_progress" } as any, actor);

		const lines = render();
		const visible = contents(lines).slice(0, 5);

		expect(visible.some((line) => line.includes("Task 7"))).toBe(true);
		expect(lines.at(-1)).toContain("… +2 more (run /tasks)");
	});

	it("pins the whole parent+subtask block and preserves relative order", async () => {
		const { service, render } = await harness();
		await service.create({ content: "Parent" }, actor); // t1
		await service.create({ content: "Child A", parentId: "t1" }, actor); // t2
		await service.create({ content: "Child B", parentId: "t1" }, actor); // t3
		await service.create({ content: "Other 1" }, actor); // t4
		await service.create({ content: "Other 2" }, actor); // t5

		const lines = render();
		const rows = lines.slice(1);

		expect(lines).toHaveLength(6); // header + 5 rows, nothing truncated
		expect(rows[0]).toContain("Parent");
		expect(rows[1]).toContain("Child A");
		expect(rows[1].startsWith("    ")).toBe(true);
		expect(rows[2]).toContain("Child B");
		expect(rows[3]).toContain("Other 1");
		expect(rows[4]).toContain("Other 2");
	});
});
