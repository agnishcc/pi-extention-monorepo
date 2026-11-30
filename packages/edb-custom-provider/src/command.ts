import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { DynamicBorder, getSettingsListTheme } from "@earendil-works/pi-coding-agent";
import { Container, type SettingItem, SettingsList, Text } from "@earendil-works/pi-tui";
import { PROVIDERS } from "./providers/index";
import { loadSettings, saveSettings } from "./settings";

export function registerCustomProvidersCommand(pi: ExtensionAPI): void {
	pi.registerCommand("custom-providers", {
		description: "Select custom providers available in pi",
		handler: async (_args: string, ctx: ExtensionCommandContext) => {
			if (!ctx.hasUI) {
				ctx.ui.notify("/custom-providers requires the interactive UI", "warning");
				return;
			}

			let enabledProviders = loadSettings().enabledProviders;
			await (ctx.ui as any).custom(
				(tui: any, theme: any, _keybindings: any, done: () => void) => {
					const items: SettingItem[] = PROVIDERS.map((provider) => ({
						id: provider.id,
						label: provider.label,
						currentValue: enabledProviders.includes(provider.id) ? "enabled" : "disabled",
						values: ["enabled", "disabled"],
					}));
					const container = new Container();
					container.addChild(new DynamicBorder((s: string) => theme.fg("accent", s)));
					container.addChild(new Text(theme.fg("accent", theme.bold(" Custom Providers")), 1, 0));
					container.addChild(new Text(theme.fg("dim", " Enter toggle · ↑↓ navigate · Esc close"), 1, 0));
					const settingsList = new SettingsList(
						items,
						Math.min(PROVIDERS.length + 2, 12),
						getSettingsListTheme(),
						(id, value) => {
							const provider = PROVIDERS.find((entry) => entry.id === id);
							if (!provider) return;
							const next =
								value === "enabled"
									? [...new Set([...enabledProviders, id])]
									: enabledProviders.filter((enabled) => enabled !== id);
							if (value === "disabled" && ctx.model?.provider === id) {
								ctx.ui.notify(
									`The active model uses ${provider.label}; switching it may interrupt the current session.`,
									"warning",
								);
							}
							enabledProviders = next;
							saveSettings({ enabledProviders });
							if (value === "enabled") provider.register(pi);
							else pi.unregisterProvider(id);
						},
						done,
					);
					container.addChild(settingsList);
					container.addChild(new DynamicBorder((s: string) => theme.fg("accent", s)));
					return {
						render: (width: number) => container.render(width),
						handleInput: (data: string) => {
							settingsList.handleInput?.(data);
							tui.requestRender();
						},
						invalidate: () => container.invalidate(),
					};
				},
				{
					overlay: true,
					overlayOptions: { anchor: "center", width: "60%", maxHeight: "80%" },
				},
			);
		},
	});
}
