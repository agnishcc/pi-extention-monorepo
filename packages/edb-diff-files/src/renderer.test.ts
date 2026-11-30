import { describe, expect, it } from "vitest";
import { renderWidget } from "./renderer.js";
import { ChangeType, type Colors, type FileEntry, type WidgetConfig } from "./types.js";

const colors: Colors = {
	fgCreated: "",
	fgEdited: "",
	fgDeleted: "",
	fgHeader: "",
	fgMuted: "",
	fgDim: "",
	rst: "",
};

const config: WidgetConfig = {
	maxLines: 5,
	showHeader: true,
	includeDeleted: false,
	cwd: "/repo",
};

const entries = (count: number, changeType = ChangeType.Edited): FileEntry[] =>
	Array.from({ length: count }, (_, index) => ({
		path: `/repo/src/file-${index + 1}.ts`,
		relPath: `src/file-${index + 1}.ts`,
		changeType,
	}));

describe("renderWidget", () => {
	it("shows five file rows plus a single overflow line by default", () => {
		const lines = renderWidget(entries(7), colors, config);

		expect(lines).toHaveLength(7); // header + 5 rows + overflow
		expect(lines[0]).toBe("7 files changed");
		expect(lines.slice(1, 6)).toEqual([
			" ~ src/file-1.ts",
			" ~ src/file-2.ts",
			" ~ src/file-3.ts",
			" ~ src/file-4.ts",
			" ~ src/file-5.ts",
		]);
		expect(lines[6]).toBe("  … +2 more (run /files)");
	});

	it("omits the overflow line when every file fits", () => {
		const lines = renderWidget(entries(3, ChangeType.Created), colors, config);

		expect(lines).toHaveLength(4);
		expect(lines[0]).toBe("3 files changed");
		expect(lines[1]).toBe(" + src/file-1.ts");
		expect(lines.some((line) => line.includes("more"))).toBe(false);
	});

	it("counts overflow after filtering deleted entries", () => {
		const mixed: FileEntry[] = [
			...entries(2, ChangeType.Created),
			...entries(2, ChangeType.Deleted),
			...entries(2, ChangeType.Edited),
		];

		const lines = renderWidget(mixed, colors, config);

		expect(lines[0]).toBe("4 files changed");
		expect(lines).toHaveLength(5); // header + 4 rows, no overflow
		expect(lines.some((line) => line.includes("- src/file"))).toBe(false);
	});

	it("honours a custom maxLines", () => {
		const lines = renderWidget(entries(10), colors, { ...config, maxLines: 2 });

		expect(lines).toHaveLength(4); // header + 2 rows + overflow
		expect(lines.at(-1)).toBe("  … +8 more (run /files)");
	});

	it("renders nothing when there are no visible entries", () => {
		expect(renderWidget([], colors, config)).toEqual([]);
		expect(renderWidget(entries(1, ChangeType.Deleted), colors, config)).toEqual([]);
	});

	it("skips the header when showHeader is false", () => {
		const lines = renderWidget(entries(6), colors, { ...config, showHeader: false });

		expect(lines).toHaveLength(6); // 5 rows + overflow
		expect(lines[0]).toBe(" ~ src/file-1.ts");
		expect(lines.at(-1)).toBe("  … +1 more (run /files)");
	});
});
