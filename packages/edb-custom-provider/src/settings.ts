import * as fs from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { PROVIDERS } from "./providers/index";

export interface CustomProviderSettings {
	enabledProviders: string[];
}

function settingsPath(): string {
	return join(getAgentDir(), "edb-custom-provider.json");
}

export function loadSettings(): CustomProviderSettings {
	try {
		const data = JSON.parse(fs.readFileSync(settingsPath(), "utf-8"));
		if (Array.isArray(data.enabledProviders)) {
			const available = new Set(PROVIDERS.map((provider) => provider.id));
			return {
				enabledProviders: data.enabledProviders.filter(
					(id: unknown) => typeof id === "string" && available.has(id),
				),
			};
		}
	} catch {
		// Missing or invalid settings preserve the historical all-enabled behavior.
	}
	return { enabledProviders: PROVIDERS.map((provider) => provider.id) };
}

export function saveSettings(settings: CustomProviderSettings): void {
	const file = settingsPath();
	fs.mkdirSync(getAgentDir(), { recursive: true });
	fs.writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
}
