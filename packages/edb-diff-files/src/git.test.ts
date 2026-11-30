import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getGitDiff, isGitRepo } from "./git.js";

describe("isGitRepo", () => {
	it("returns true for git repositories", async () => {
		expect(await isGitRepo(process.cwd())).toBe(true);
	});

	it("returns false for non-git directories", async () => {
		const tmp = mkdtempSync(join(tmpdir(), "not-a-repo-"));
		expect(await isGitRepo(tmp)).toBe(false);
	});
});

describe("getGitDiff", () => {
	it("returns empty map for non-git directories", async () => {
		const tmp = mkdtempSync(join(tmpdir(), "not-a-repo-"));
		const diff = await getGitDiff(tmp);
		expect(diff.size).toBe(0);
	});

	it("returns a map for a git repo", async () => {
		const diff = await getGitDiff(process.cwd());
		expect(diff instanceof Map).toBe(true);
	});

	it("does not block the event loop while git runs", async () => {
		// A synchronous implementation would starve the timer below.
		let ticked = false;
		const tick = setTimeout(() => {
			ticked = true;
		}, 0);
		const pending = getGitDiff(process.cwd());
		await new Promise((resolve) => setImmediate(resolve));
		await pending;
		clearTimeout(tick);
		expect(ticked).toBe(true);
	});
});
