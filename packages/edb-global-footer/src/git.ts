import { execFile } from "node:child_process";
import type { GitStatus } from "./types";

// ── Git ────────────────────────────────────────────────────────────────────────

export function parseGitStatus(output: string): GitStatus {
	let branch: string | null = null;
	let dirty = false;
	let ahead = 0;
	let behind = 0;

	for (const line of output.split("\n")) {
		if (!line) continue;
		if (line.startsWith("# branch.head ")) {
			const head = line.slice("# branch.head ".length).trim();
			branch = head && !head.startsWith("(detached") ? head : null;
			continue;
		}
		if (line.startsWith("# branch.ab ")) {
			const match = line.match(/^# branch\.ab \+(\d+) -(\d+)$/);
			if (match) {
				ahead = Number(match[1]) || 0;
				behind = Number(match[2]) || 0;
			}
			continue;
		}
		if (!line.startsWith("# ")) dirty = true;
	}

	return { branch, dirty, ahead, behind };
}

/**
 * Read git status without blocking the event loop.
 *
 * The footer repaints many times a second; a synchronous `git status` on that
 * path stalls every frame in the pipeline behind a subprocess.
 */
export function readGitStatus(cwd: string): Promise<GitStatus | null> {
	return new Promise((resolve) => {
		execFile(
			"git",
			["status", "--porcelain=v2", "--branch"],
			{ cwd, timeout: 1000, windowsHide: true },
			(error, stdout) => {
				if (error) {
					resolve(null);
					return;
				}
				resolve(parseGitStatus(String(stdout).trimEnd()));
			},
		);
	});
}
