#!/usr/bin/env node
/**
 * Local release: validate a package and make sure Pi is loading it from this
 * working tree.
 *
 * Pi loads a local `packages[]` entry in place, so "releasing locally" is not a
 * build-artifact step — it is validation plus a registration check. After this
 * runs, `/reload` inside Pi picks up the current source.
 *
 * Usage:
 *   node scripts/release-local.mjs edb-todo          # one package (short name ok)
 *   node scripts/release-local.mjs @agnishc/edb-todo # full package name ok
 *   node scripts/release-local.mjs --all             # every loadable package
 *   node scripts/release-local.mjs edb-todo --no-tests
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packagesDir = join(repoRoot, "packages");
const DEPRECATED = new Set(["edb-claude-proxy", "edb-gemini-proxy"]);

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((value) => value.startsWith("--")));
const names = argv.filter((value) => !value.startsWith("--"));
const runTests = !flags.has("--no-tests");

function fail(message) {
	console.error(`\n✗ ${message}`);
	process.exit(1);
}

function run(command, args, label) {
	process.stdout.write(`  ${label}… `);
	try {
		execFileSync(command, args, { cwd: repoRoot, stdio: "pipe" });
		process.stdout.write("ok\n");
		return true;
	} catch (error) {
		process.stdout.write("FAILED\n");
		const output = [error.stdout, error.stderr].filter(Boolean).map(String).join("\n").trim();
		if (output) console.error(output);
		return false;
	}
}

/** Every workspace directory that is a loadable extension. */
function loadable() {
	const found = new Map();
	for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const manifestPath = join(packagesDir, entry.name, "package.json");
		if (!existsSync(manifestPath)) continue;
		const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
		if (!Array.isArray(manifest.pi?.extensions) || manifest.pi.extensions.length === 0) continue;
		found.set(entry.name, { dirName: entry.name, name: manifest.name, deprecated: DEPRECATED.has(entry.name) });
	}
	return found;
}

const all = loadable();
const selected = [];

if (flags.has("--all")) {
	for (const pkg of all.values()) if (!pkg.deprecated) selected.push(pkg);
} else {
	if (names.length === 0) {
		console.error("Usage: node scripts/release-local.mjs <package|--all> [--no-tests]");
		console.error(`Loadable packages: ${[...all.keys()].join(", ")}`);
		process.exit(1);
	}
	for (const raw of names) {
		const short = raw.replace(/^@[^/]+\//, "");
		const pkg = all.get(short);
		if (!pkg) fail(`unknown package "${raw}" — expected one of: ${[...all.keys()].join(", ")}`);
		selected.push(pkg);
	}
}

console.log(`Local release of ${selected.length} package(s)\n`);

let failed = false;
if (!run("npx", ["tsc", "--noEmit", "-p", "tsconfig.base.json"], "typecheck (repo)")) failed = true;
if (
	!run("npx", ["biome", "check", "--error-on-warnings", ...selected.map((p) => join("packages", p.dirName))], "biome")
) {
	failed = true;
}
if (runTests) {
	const targets = selected.map((p) => join("packages", p.dirName));
	if (!run("npx", ["vitest", "run", ...targets, "--reporter=dot"], "tests")) failed = true;
}

if (failed) fail("validation failed — Pi will still load the source, but do not trust this state");

// Ensure every selected package is registered as a local path. Idempotent: the
// script only writes when something actually changes.
run("node", ["scripts/local-dev.mjs", "--apply", "--add-missing"], "register with Pi");

console.log("\n✓ Local release ready.");
for (const pkg of selected) console.log(`  ${pkg.name}  →  ${join(packagesDir, pkg.dirName)}`);
console.log("\nInside Pi: /reload   (restart Pi if packages were just added)");
