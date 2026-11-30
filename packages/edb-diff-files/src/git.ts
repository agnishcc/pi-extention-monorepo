import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sanitizeTerminalText } from "@agnishc/edb-protocol/text";
import { ChangeType, type FileEntry, type GitDiffSnapshot } from "./types";

/**
 * Git access for this extension is asynchronous on purpose.
 *
 * Every hook here fires on a tool boundary: a synchronous `git diff` per bash
 * call blocks the event loop and therefore the TUI, so the interface freezes for
 * the duration of the subprocess. `execFile` moves that off the loop while
 * keeping the same semantics.
 */
/**
 * Diff bodies are file content, which can carry raw terminal control sequences
 * (a colourised source file, a binary, a captured terminal response). The viewer
 * paints them straight into the TUI, so strip before they reach the renderer.
 */
const sanitize = sanitizeTerminalText;

function run(args: string[], cwd: string, timeout = 10_000): Promise<string> {
	return new Promise((resolvePromise) => {
		execFile(
			"git",
			args,
			{ cwd, timeout, windowsHide: true, maxBuffer: 64 * 1024 * 1024 },
			// A non-zero exit still carries usable stdout (`git diff --no-index`).
			(_error, stdout) => resolvePromise(String(stdout ?? "")),
		);
	});
}

/**
 * Check if cwd is inside a git repository.
 */
export async function isGitRepo(cwd: string): Promise<boolean> {
	const output = await run(["rev-parse", "--is-inside-work-tree"], cwd, 5000);
	return output.trim() === "true";
}

/**
 * Parse `git diff --name-status HEAD` output into a map.
 *
 * Status codes:
 *   A = Added (Created)
 *   M = Modified (Edited)
 *   D = Deleted
 *   R = Renamed (treated as Added for the destination)
 *   C = Copied (treated as Added for the destination)
 *   T = Type change (treated as Edited)
 */
export async function getGitDiff(cwd: string): Promise<GitDiffSnapshot> {
	const snapshot: GitDiffSnapshot = new Map();
	const output = await run(["diff", "--name-status", "HEAD"], cwd);

	for (const line of output.trim().split("\n")) {
		if (!line.trim()) continue;

		// Format: "STATUS\tpath" or "R100\told\tnew"
		const parts = line.split("\t");
		const status = parts[0]?.trim();
		const path = parts.length >= 3 ? parts[2] : parts[1]; // rename: R100\told\tnew

		if (!status || !path) continue;

		const absPath = resolve(cwd, path);

		let changeType: ChangeType;
		switch (status[0]) {
			case "A":
			case "R": // rename destination = new file
			case "C": // copy destination = new file
				changeType = ChangeType.Created;
				break;
			case "D":
				changeType = ChangeType.Deleted;
				break;
			default:
				changeType = ChangeType.Edited;
				break;
		}

		snapshot.set(absPath, changeType);
	}

	return snapshot;
}

/**
 * Unified diff for a single tracked file.
 */
export async function getFileDiff(cwd: string, entry: FileEntry): Promise<string[]> {
	try {
		if (entry.changeType === ChangeType.Created) {
			// Diff against /dev/null for a proper unified-diff header. git exits 1
			// when the files differ, which is the normal case.
			const stdout = await run(["diff", "--no-index", "/dev/null", entry.path], cwd);
			if (stdout.trim()) return sanitize(stdout).split("\n");

			const content = sanitize(readFileSync(entry.path, "utf-8"));
			return [`--- /dev/null`, `+++ b/${entry.relPath}`, ...content.split("\n").map((l) => `+${l}`)];
		}

		// Edited or Deleted — git diff HEAD shows both staged and unstaged changes
		const stdout = await run(["diff", "HEAD", "--", entry.path], cwd);
		if (stdout.trim()) return sanitize(stdout).split("\n");
		return ["(no changes detected vs HEAD)"];
	} catch {
		return ["(error computing diff)"];
	}
}
