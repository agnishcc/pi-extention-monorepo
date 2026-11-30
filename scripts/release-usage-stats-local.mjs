#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageDir = join(repoRoot, "packages", "edb-usage-stats");
const packageJson = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8"));
const releaseRoot = join(homedir(), ".pi", "agent", "local-packages");
const releaseDir = join(releaseRoot, "edb-usage-stats");
const tempDir = join(releaseRoot, `.edb-usage-stats.tmp-${process.pid}`);
const previousDir = join(releaseRoot, ".edb-usage-stats.previous");

function run(command, args) {
	console.log(`$ ${command} ${args.join(" ")}`);
	execFileSync(command, args, { cwd: repoRoot, stdio: "inherit" });
}

console.log("Checking usage extension before local release...");
run("npx", ["vitest", "run", "packages/edb-usage-stats/src/index.test.ts"]);
run("npx", ["tsc", "--noEmit", "-p", "tsconfig.base.json"]);

mkdirSync(releaseRoot, { recursive: true });
rmSync(tempDir, { recursive: true, force: true });
rmSync(previousDir, { recursive: true, force: true });
mkdirSync(tempDir);

for (const entry of ["package.json", "README.md", "LICENSE", "CHANGELOG.md", "src", "extensions"]) {
	const source = join(packageDir, entry);
	if (!existsSync(source)) throw new Error(`Missing release file: ${source}`);
	cpSync(source, join(tempDir, entry), { recursive: true });
}

let movedCurrentRelease = false;
try {
	if (existsSync(releaseDir)) {
		renameSync(releaseDir, previousDir);
		movedCurrentRelease = true;
	}
	renameSync(tempDir, releaseDir);
} catch (error) {
	if (movedCurrentRelease && !existsSync(releaseDir)) renameSync(previousDir, releaseDir);
	throw error;
}

rmSync(previousDir, { recursive: true, force: true });
console.log(`Released @agnishc/edb-usage-stats ${packageJson.version} locally to ${releaseDir}`);
console.log("Restart Pi or reload the extension to use this release.");
