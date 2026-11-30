/**
 * pi-custom-provider
 *
 * Registers custom model providers for pi.
 * Each provider is a separate file in this directory.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { registerCustomProvidersCommand } from "./command";
import { PROVIDERS } from "./providers/index";
import { loadSettings } from "./settings";

export default function customProviderExtension(pi: ExtensionAPI): void {
	const enabledProviders = new Set(loadSettings().enabledProviders);
	for (const provider of PROVIDERS) {
		if (enabledProviders.has(provider.id)) provider.register(pi);
	}
	registerCustomProvidersCommand(pi);
}
