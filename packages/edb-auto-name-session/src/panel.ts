import { fuzzyFilter, Input, Key, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { AutoNameConfig, ModelRef } from "./config";
import { formatModelRef, type ModelChoice, SESSION_MODEL_LABEL } from "./models";

/**
 * Interactive settings panel for automatic session naming.
 *
 * Pi exposes no settings-panel primitive, so this is a plain `Component`: it owns
 * navigation, renders itself, and reports the chosen action through `emit`. The
 * command handler performs the writes and naming so the panel stays free of I/O.
 */

export type PanelAction =
	| { type: "close" }
	| { type: "toggle"; enabled: boolean }
	| { type: "model"; ref: ModelRef | null }
	| { type: "name-now" };

export type PanelOptions = {
	config: AutoNameConfig;
	choices: ModelChoice[];
	sessionModel?: { provider?: string; id?: string };
	emit: (action: PanelAction) => void;
};

type Mode = "settings" | "model";

const MODEL_VISIBLE = 10;

/** Rows in the settings view, in display order. */
export function settingRows(): Array<{ id: "enabled" | "model" | "name" | "close" }> {
	return [{ id: "enabled" }, { id: "model" }, { id: "name" }, { id: "close" }];
}

/** Fuzzy-filter the model list; empty query keeps every entry. */
export function filterChoices(query: string, choices: ModelChoice[]): ModelChoice[] {
	const trimmed = query.trim();
	return trimmed ? fuzzyFilter(choices, trimmed, (choice) => choice.label) : [...choices];
}

export function createPanel(tui: any, theme: any, options: PanelOptions) {
	const config = { ...options.config };
	const rows = settingRows();
	const searchInput = new Input();
	searchInput.focused = true;

	let mode: Mode = "settings";
	let selectedIndex = 0;
	let modelIndex = 0;
	let scrollOffset = 0;
	let filtered: ModelChoice[] = [...options.choices];

	const dim = (text: string) => theme.fg("dim", text);
	const muted = (text: string) => theme.fg("muted", text);
	const accent = (text: string) => theme.fg("accent", text);
	const success = (text: string) => theme.fg("success", text);

	function clamp(value: number, min: number, max: number): number {
		return Math.max(min, Math.min(value, max));
	}

	function modelLabel(): string {
		const configured = config.model;
		if (configured) return formatModelRef(configured);
		const active = options.sessionModel;
		return active?.provider && active?.id ? `session model · ${active.provider}/${active.id}` : "session model";
	}

	function rowText(index: number): string {
		const row = rows[index]!;
		if (row.id === "enabled") return config.enabled ? success("enabled") : muted("disabled");
		if (row.id === "model") return accent(modelLabel());
		return "";
	}

	function rowTitle(index: number): string {
		const row = rows[index]!;
		if (row.id === "enabled") return "Automatic naming";
		if (row.id === "model") return "Model";
		if (row.id === "name") return "Name this session now";
		return "Close";
	}

	function renderSettings(width: number): string[] {
		const lines: string[] = [];
		for (let index = 0; index < rows.length; index++) {
			const active = index === selectedIndex;
			const cursor = active ? accent("❯") : " ";
			const title = active ? theme.bold(rowTitle(index)) : rowTitle(index);
			const suffix = rowText(index);
			const left = `${cursor} ${title}`;
			const gap = Math.max(1, width - visibleWidth(left) - visibleWidth(suffix) - 2);
			lines.push(`${truncateToWidth(`${left}${" ".repeat(gap)}${suffix}`, width)}`);
		}
		return lines;
	}

	function renderModelList(width: number): string[] {
		const lines: string[] = [`  ${muted("type to filter · ↑↓ move · enter select · esc back")}`, ""];
		const prompt = searchInput.render(Math.max(8, width - 4));
		lines.push(...prompt.map((line) => `  ${line}`));
		if (filtered.length === 0) {
			lines.push("", dim("  no matching model"));
			return lines;
		}
		const visible = filtered.slice(scrollOffset, scrollOffset + MODEL_VISIBLE);
		for (let offset = 0; offset < visible.length; offset++) {
			const choice = visible[offset]!;
			const index = scrollOffset + offset;
			const active = index === modelIndex;
			const cursor = active ? accent("❯") : " ";
			const isCurrent = choice.label === formatModelRef(config.model);
			const mark = isCurrent ? success(" ●") : "";
			const label = active ? theme.bold(choice.label) : choice.label;
			lines.push(truncateToWidth(`  ${cursor} ${label}${mark}`, width));
		}
		const hidden = filtered.length - (scrollOffset + visible.length);
		if (hidden > 0) lines.push(dim(`  … ${hidden} more`));
		return lines;
	}

	function syncScroll(): void {
		if (modelIndex < scrollOffset) scrollOffset = modelIndex;
		if (modelIndex >= scrollOffset + MODEL_VISIBLE) scrollOffset = modelIndex - MODEL_VISIBLE + 1;
	}

	function activateSettings(): void {
		const row = rows[selectedIndex]!;
		if (row.id === "enabled") {
			config.enabled = !config.enabled;
			options.emit({ type: "toggle", enabled: config.enabled });
			return;
		}
		if (row.id === "model") {
			mode = "model";
			filtered = filterChoices("", options.choices);
			modelIndex = Math.max(
				0,
				filtered.findIndex((choice) => choice.label === formatModelRef(config.model)),
			);
			scrollOffset = 0;
			searchInput.setValue("");
			syncScroll();
			return;
		}
		if (row.id === "name") {
			options.emit({ type: "name-now" });
			return;
		}
		options.emit({ type: "close" });
	}

	function handleSettingsInput(data: string): void {
		if (matchesKey(data, Key.up) || data === "k") {
			selectedIndex = clamp(selectedIndex - 1, 0, rows.length - 1);
			return;
		}
		if (matchesKey(data, Key.down) || data === "j") {
			selectedIndex = clamp(selectedIndex + 1, 0, rows.length - 1);
			return;
		}
		if (data === " " || matchesKey(data, Key.enter) || matchesKey(data, Key.return)) {
			activateSettings();
			return;
		}
		options.emit({ type: "close" });
	}

	function handleModelInput(data: string): void {
		if (matchesKey(data, Key.escape)) {
			mode = "settings";
			return;
		}
		if (matchesKey(data, Key.up)) {
			modelIndex = clamp(modelIndex - 1, 0, Math.max(0, filtered.length - 1));
			syncScroll();
			return;
		}
		if (matchesKey(data, Key.down)) {
			modelIndex = clamp(modelIndex + 1, 0, Math.max(0, filtered.length - 1));
			syncScroll();
			return;
		}
		if (matchesKey(data, Key.enter) || matchesKey(data, Key.return)) {
			const choice = filtered[modelIndex];
			if (!choice) return;
			config.model = choice.ref;
			options.emit({ type: "model", ref: choice.ref });
			mode = "settings";
			return;
		}
		searchInput.handleInput(data);
		filtered = filterChoices(searchInput.getValue(), options.choices);
		modelIndex = 0;
		scrollOffset = 0;
	}

	return {
		render(width: number): string[] {
			const header = `${accent("Auto-name sessions")}${dim(
				mode === "model" ? "  ·  model" : "",
			)}${config.enabled ? "" : dim("  ·  off")}`;
			const body = mode === "model" ? renderModelList(width) : renderSettings(width);
			const hints =
				mode === "model"
					? dim(`"${SESSION_MODEL_LABEL}" follows the session`)
					: dim("↑↓ move · space/enter toggle · esc close");
			return [
				truncateToWidth(header, width),
				dim("─".repeat(width)),
				...body,
				"",
				truncateToWidth(`  ${hints}`, width),
			];
		},

		handleInput(data: string): void {
			const escapes = matchesKey(data, Key.escape) || matchesKey(data, Key.ctrl("c"));
			if (escapes) {
				if (mode === "model") {
					mode = "settings";
					return;
				}
				options.emit({ type: "close" });
				return;
			}
			if (mode === "model") handleModelInput(data);
			else handleSettingsInput(data);
			tui.requestRender();
		},

		invalidate(): void {
			searchInput.invalidate();
		},
	};
}
