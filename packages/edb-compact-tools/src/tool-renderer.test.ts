import { describe, expect, it } from "vitest";
import { renderResult } from "./tool-renderer.js";
import type { CompactTheme } from "./types.js";

const theme: CompactTheme = {
	fg: (_color, text) => text,
	bold: (text) => text,
};

function textResult(text: string) {
	return { content: [{ type: "text", text }] };
}

describe("renderResult expanded views", () => {
	it("renders read output with line numbers", () => {
		const block = renderResult("read", textResult("alpha\nbeta"), { expanded: true }, theme, {
			args: { path: "file.ts" },
		});
		const lines = block.render(80).join("\n");
		expect(lines).toContain("1 alpha");
		expect(lines).toContain("2 beta");
	});

	it("renders ls output with file and folder icons", () => {
		const block = renderResult("ls", textResult("src/\npackage.json"), { expanded: true }, theme, {
			args: { path: "." },
		});
		const lines = block.render(80).join("\n");
		expect(lines).toContain("📁 src/");
		expect(lines).toContain("📄 package.json");
	});

	it("renders grep output with path and line metadata", () => {
		const block = renderResult("grep", textResult("src/a.ts:12:const value = 1"), { expanded: true }, theme, {
			args: { pattern: "value", path: "src" },
		});
		const lines = block.render(80).join("\n");
		expect(lines).toContain("src/a.ts:12:const value = 1");
	});
});

// ── edit diffs ──────────────────────────────────────────────────────────────

/** Records which theme colour each fragment asked for. */
const marking: CompactTheme = {
	fg: (color, text) => `{${String(color)}}${text}`,
	bold: (text) => text,
};

function diffResult(diff: string) {
	return { content: [{ type: "text", text: "Successfully edited" }], details: { diff } };
}

describe("renderResult edit diffs", () => {
	const diff = [
		"diff --git a/src/a.ts b/src/a.ts",
		"--- a/src/a.ts",
		"+++ b/src/a.ts",
		"@@ -1,2 +1,2 @@",
		" context",
		"-const a = 1;",
		"+const a = 2;",
	].join("\n");

	const lines = () =>
		renderResult("edit", diffResult(diff), { expanded: true }, marking, { args: { path: "src/a.ts" } }).render(80);

	it("colours added and removed lines distinctly", () => {
		expect(lines().join("\n")).toContain("{toolDiffAdded}+const a = 2;");
		expect(lines().join("\n")).toContain("{toolDiffRemoved}-const a = 1;");
	});

	it("does not treat file headers as content changes", () => {
		const rendered = lines().join("\n");
		expect(rendered).toContain("{dim}--- a/src/a.ts");
		expect(rendered).toContain("{dim}+++ b/src/a.ts");
	});

	it("marks hunk headers and metadata", () => {
		const rendered = lines().join("\n");
		expect(rendered).toContain("{accent}@@ -1,2 +1,2 @@");
		expect(rendered).toContain("{muted}diff --git a/src/a.ts b/src/a.ts");
	});

	it("leaves context lines on the default tool colour", () => {
		expect(lines().join("\n")).toContain("{toolOutput} context");
	});
});
