#!/usr/bin/env node
/**
 * Point Pi at this repo's working tree instead of published npm packages.
 *
 * Pi resolves a `packages[]` entry that is not `npm:`/`git:`/`http:` as a local
 * path and loads it *in place* — nothing is copied. So a working-tree path gives
 * live extensions: edit, then `/reload` inside Pi.
 *
 * Usage:
 *   node scripts/local-dev.mjs            # dry run (default)
 *   node scripts/local-dev.mjs --apply    # back up settings.json, then rewrite
 *   node scripts/local-dev.mjs --revert   # restore the most recent backup
 *   node scripts/local-dev.mjs --check    # verify every entry resolves
 *
 * Non-EDB entries (npm:pi-extmgr, npm:pi-btw, …) are never touched.
 */
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packagesDir = join(repoRoot, "packages");
const agentDir = process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
const settingsPath = join(agentDir, "settings.json");
const backupPath = join(agentDir, "settings.local-dev.backup.json");

/** Deprecated packages stay out unless explicitly requested. */
const DEPRECATED = new Set(["edb-claude-proxy", "edb-gemini-proxy"]);

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const revert = args.has("--revert");
const check = args.has("--check");
const addMissing = args.has("--add-missing");

function readSettings() {
	if (!existsSync(settingsPath)) {
		console.error(`No settings file at ${settingsPath}`);
		process.exit(1);
	}
	return JSON.parse(readFileSync(settingsPath, "utf8"));
}

/** Workspace packages that are loadable extensions, keyed by npm name. */
function localExtensions() {
	const map = new Map();
	for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const dir = join(packagesDir, entry.name);
		const manifestPath = join(dir, "package.json");
		if (!existsSync(manifestPath)) continue;
		const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
		// A package without a `pi` block is a library, not an extension.
		if (!Array.isArray(manifest.pi?.extensions) || manifest.pi.extensions.length === 0) continue;
		map.set(manifest.name, { name: manifest.name, dirName: entry.name, dir, deprecated: DEPRECATED.has(entry.name) });
	}
	return map;
}

/** @returns {{ name: string, from: string, to: string, note?: string } | { stale: string, entry: string }} */
function planEntry(entry, locals) {
	const isNpmEdb = entry.startsWith("npm:@agnishc/");
	const isLocalEdb = !entry.startsWith("npm:") && !entry.startsWith("git:") && entry.includes("edb-");

	if (!isNpmEdb && !isLocalEdb) return { name: entry, from: entry, to: entry };

	const name = isNpmEdb ? entry.slice("npm:".length).split("@").slice(0, 2).join("@") : null;
	const match = name ? locals.get(name) : [...locals.values()].find((candidate) => entry.includes(candidate.dirName));

	if (!match) return { stale: entry, entry };
	if (match.deprecated) return { name: match.name, from: entry, to: entry, note: "deprecated — skipped" };
	if (entry === match.dir) return { name: match.name, from: entry, to: entry, note: "already local" };
	return { name: match.name, from: entry, to: match.dir };
}

function dryRun(settings, locals) {
	const entries = settings.packages ?? [];
	const results = entries.map((entry) => planEntry(entry, locals));
	const installed = new Set(results.filter((r) => r.name).map((r) => r.name));

	const changes = results.filter((r) => r.to && r.to !== r.from);
	const isLocalEntry = (value) => !value.startsWith("npm:") && !value.startsWith("git:") && !value.startsWith("http");
	const already = results.filter((r) => r.name && r.to === r.from && isLocalEntry(r.to));
	const untouched = results.filter((r) => r.name && r.to === r.from && !isLocalEntry(r.to));
	const dropped = results.filter((r) => r.stale);
	const available = [...locals.values()].filter((p) => !installed.has(p.name) && !p.deprecated);

	const lines = [];
	if (changes.length) {
		lines.push("Rewrite to working tree:");
		for (const c of changes) lines.push(`  ${c.name}\n    ${c.from}\n    -> ${c.to}`);
	}
	if (already.length) {
		lines.push("", "Already local:");
		for (const a of already) lines.push(`  ${a.name}`);
	}
	if (untouched.length) {
		lines.push("", "Left alone (not EDB packages):");
		for (const u of untouched) lines.push(`  ${u.from}`);
	}
	if (dropped.length) {
		lines.push("", "Dropped — no matching package in this repo:");
		for (const d of dropped) lines.push(`  ${d.entry}`);
	}
	if (available.length) {
		lines.push("", `${addMissing ? "Adding" : "In the repo but not installed"}:`);
		for (const a of available) lines.push(`  ${a.name}${addMissing ? " (will be appended)" : `  (${a.dir})`}`);
	}
	lines.push("", `Settings: ${settingsPath}`);
	lines.push(apply ? "" : "Dry run. Re-run with --apply to write (a backup is kept).");
	console.log(lines.join("\n"));

	// Stale entries cannot resolve, so they are removed rather than rewritten.
	const kept = results.filter((r) => !r.stale).map((r) => r.to ?? r.from);
	if (addMissing) kept.push(...available.map((a) => a.dir));
	return { next: kept, changed: changes.length > 0 || dropped.length > 0 || (addMissing && available.length > 0) };
}

function verify(settings, locals) {
	let failures = 0;
	for (const entry of settings.packages ?? []) {
		const plan = planEntry(entry, locals);
		const target = plan.to ?? entry;
		const isLocal = !target.startsWith("npm:") && !target.startsWith("git:") && !target.startsWith("http");
		if (!isLocal) continue;
		if (!existsSync(target)) {
			console.log(`MISSING  ${target}`);
			failures++;
			continue;
		}
		const manifestPath = join(target, "package.json");
		if (!existsSync(manifestPath)) {
			console.log(`NO MANIFEST  ${target}`);
			failures++;
			continue;
		}
		const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
		for (const rel of manifest.pi?.extensions ?? []) {
			const entryPath = join(target, rel);
			const ok = existsSync(entryPath);
			if (!ok) failures++;
			console.log(`${ok ? "ok      " : "MISSING "} ${manifest.name} -> ${rel}`);
		}
	}
	console.log(failures === 0 ? "\nAll local entries resolve." : `\n${failures} problem(s) found.`);
	return failures === 0;
}

const settings = readSettings();
const locals = localExtensions();

if (revert) {
	if (!existsSync(backupPath)) {
		console.error(`No backup at ${backupPath}`);
		process.exit(1);
	}
	copyFileSync(backupPath, settingsPath);
	console.log(`Restored ${settingsPath} from ${backupPath}`);
	process.exit(0);
}

if (check) process.exit(verify(settings, locals) ? 0 : 1);

const { next, changed } = dryRun(settings, locals);

if (apply) {
	if (!changed) {
		console.log("\nNothing to change.");
		process.exit(0);
	}
	copyFileSync(settingsPath, backupPath);
	const updated = { ...settings, packages: next };
	writeFileSync(settingsPath, `${JSON.stringify(updated, null, 2)}\n`);
	console.log(`\nWrote ${settingsPath}`);
	console.log(`Backup: ${backupPath}`);
	console.log("Restart Pi (settings are read at startup), then /reload after edits.");
}
