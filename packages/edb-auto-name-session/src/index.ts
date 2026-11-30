import { logDiagnostic } from "@agnishc/edb-protocol/log";
import { complete } from "@earendil-works/pi-ai/compat";
import type { ExtensionAPI, ExtensionCommandContext, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { configPath, DEFAULT_CONFIG, loadConfig, saveConfig } from "./config";
import { buildModelChoices, describeModel, formatModelRef, resolveModel } from "./models";
import { createPanel, type PanelAction } from "./panel";
import { formatNamingMessage, formatNamingStats } from "./stats";
import { extractUserText, firstUserPrompt, sanitizeSessionName, shouldArmAutoNaming } from "./title";

const SYSTEM_PROMPT = `You create searchable session titles for coding and technical work.
The user uses these titles later to find old sessions, so prefer memorable, specific words over generic summaries.
Return exactly one title based only on the user's first message.

Rules:
- Prefer 2 to 6 words
- Use Title Case
- Include the task, feature, bug, file, package, command, model, or error when clear
- Avoid generic titles like Coding Help, Fix Bug, Update Code, or New Session
- If the message is vague, conversational, or lacks a clear task, return a funny but compact coding-themed title
- Funny fallback titles should be memorable, not random; examples: Mystery Bug Goblin, Keyboard Goblin Hour, Undefined Behavior Club
- No quotes
- No markdown
- No labels like Title:
- No trailing punctuation
- Maximum 60 characters`;

/**
 * Generation budget. Generous on purpose: the configured model may be a reasoning
 * model that spends its output on thinking before emitting the title.
 */
const MAX_TOKENS = 32_000;

const SUBCOMMANDS = [
	{ value: "status", label: "status", description: "Show the current settings" },
	{ value: "model", label: "model", description: "Pick the model used to name sessions" },
	{ value: "on", label: "on", description: "Enable automatic naming" },
	{ value: "off", label: "off", description: "Disable automatic naming" },
	{ value: "now", label: "now", description: "Name this session right now" },
	{ value: "reset", label: "reset", description: "Restore default settings" },
];

const USAGE = `Usage: /autoname-sessions [${SUBCOMMANDS.map((item) => item.value).join("|")}]`;

type NamingResult = Parameters<typeof formatNamingMessage>[0];

export default function autoNameSessionExtension(pi: ExtensionAPI): void {
	let sessionToken = 0;
	let armed = false;
	let pending = false;

	pi.registerCommand("autoname-sessions", {
		description: "Configure automatic session naming",
		getArgumentCompletions: (prefix) =>
			SUBCOMMANDS.filter((item) => item.value.startsWith(prefix.trim().toLowerCase())),
		handler: async (args, ctx) => {
			const subcommand = args.trim().toLowerCase().split(/\s+/)[0] ?? "";

			// No argument (or "status") opens the panel; the subcommands remain for
			// scripting and for terminals where the picker is awkward.
			if (subcommand === "" || subcommand === "status") {
				if (!ctx.hasUI) {
					ctx.ui.notify(statusText(ctx), "info");
					return;
				}
				await openPanel(pi, ctx);
				return;
			}

			const config = loadConfig();
			switch (subcommand) {
				case "on":
					saveConfig({ ...config, enabled: true });
					ctx.ui.notify("Auto-naming enabled", "info");
					return;
				case "off":
					saveConfig({ ...config, enabled: false });
					ctx.ui.notify("Auto-naming disabled", "info");
					return;
				case "reset":
					saveConfig({ ...DEFAULT_CONFIG });
					ctx.ui.notify(`Auto-naming reset to defaults\nmodel: ${formatModelRef(DEFAULT_CONFIG.model)}`, "info");
					return;
				case "now":
					await nameNow(pi, ctx);
					return;
				default:
					ctx.ui.notify(USAGE, "warning");
			}
		},
	});

	pi.on("session_start", async (_event, ctx) => {
		sessionToken += 1;
		armed = loadConfig().enabled && shouldArmAutoNaming(ctx.sessionManager.getBranch(), pi.getSessionName());
		pending = false;
	});

	pi.on("session_shutdown", async () => {
		sessionToken += 1;
		armed = false;
		pending = false;
	});

	pi.on("message_end", async (event, ctx) => {
		if (pending || pi.getSessionName()) return;
		if (event.message.role !== "user") return;

		const config = loadConfig();
		if (!config.enabled) return;
		if (!armed) return;

		const prompt = extractUserText(event.message.content);
		armed = false;
		if (!prompt) return;

		pending = true;
		const token = sessionToken;
		const announce = ctx.hasUI && config.announce;
		if (announce) ctx.ui.notify("Auto-naming session…", "info");

		// Fire-and-forget: the handler returns immediately so naming never blocks
		// the turn, and the name is applied when the request resolves.
		void generateSessionName(prompt, ctx, config)
			.then((result) => {
				if (!result || token !== sessionToken || pi.getSessionName()) return;
				pi.setSessionName(result.name);
				announceNaming(result, ctx, announce);
			})
			.catch((error: unknown) => {
				logDiagnostic("edb-auto-name-session", "Failed to generate session name", error);
			})
			.finally(() => {
				if (token === sessionToken) pending = false;
			});
	});
}

function statusText(ctx: ExtensionContext): string {
	const config = loadConfig();
	return [
		`auto-name: ${config.enabled ? "on" : "off"}`,
		`model: ${describeModel(config, ctx.model)}`,
		`max chars: ${config.maxChars}`,
		`announce: ${config.announce ? "on" : "off"}`,
		`settings: ${configPath()}`,
	].join("\n");
}

/**
 * Settings panel. Toggles and model picks are persisted as they happen so the
 * panel stays open; only Close and "name now" dismiss it.
 */
async function openPanel(pi: ExtensionAPI, ctx: ExtensionCommandContext): Promise<void> {
	let nameAfterClose = false;

	await ctx.ui.custom<void>((tui: any, theme: any, _kb: any, done: () => void) => {
		const emit = (action: PanelAction) => {
			switch (action.type) {
				case "toggle":
					saveConfig({ ...loadConfig(), enabled: action.enabled });
					return;
				case "model":
					saveConfig({ ...loadConfig(), model: action.ref });
					return;
				case "name-now":
					nameAfterClose = true;
					done();
					return;
				default:
					done();
			}
		};

		return createPanel(tui, theme, {
			config: loadConfig(),
			choices: buildModelChoices(ctx.modelRegistry),
			sessionModel: ctx.model,
			emit,
		});
	});

	if (nameAfterClose) await nameNow(pi, ctx);
}

async function nameNow(pi: ExtensionAPI, ctx: ExtensionContext): Promise<void> {
	const config = loadConfig();
	const prompt = firstUserPrompt(ctx.sessionManager.getBranch());
	if (!prompt) {
		ctx.ui.notify("Nothing to name yet — send a message first", "warning");
		return;
	}
	ctx.ui.notify("Naming session…", "info");
	try {
		const result = await generateSessionName(prompt, ctx, config);
		if (!result) {
			ctx.ui.notify("Could not generate a name — see the extension log", "warning");
			return;
		}
		pi.setSessionName(result.name);
		announceNaming(result, ctx, true);
	} catch (error) {
		logDiagnostic("edb-auto-name-session", "Failed to generate session name", error);
		ctx.ui.notify("Could not generate a name — see the extension log", "warning");
	}
}

async function generateSessionName(
	prompt: string,
	ctx: ExtensionContext,
	config = loadConfig(),
): Promise<NamingResult | undefined> {
	const model = resolveModel(ctx.modelRegistry, config, ctx.model);
	if (!model) {
		logDiagnostic(
			"edb-auto-name-session",
			`No usable model (configured: ${formatModelRef(config.model)}, fallback: ${config.fallbackToSessionModel})`,
		);
		return undefined;
	}

	// `modelRegistry.complete` exists in SDK 1.3 but not in the 0.83 types this
	// repo compiles against, so use the pi-ai compat entry — Pi 1.3 aliases
	// `@earendil-works/pi-ai` to that same implementation.
	const auth = await ctx.modelRegistry.getApiKeyAndHeaders(model as never);
	if (!auth.ok || !auth.apiKey) {
		logDiagnostic("edb-auto-name-session", `No API key for ${formatModelRef(config.model)}`);
		return undefined;
	}

	const startedAt = Date.now();
	const response = await complete(
		model as never,
		{
			systemPrompt: SYSTEM_PROMPT,
			messages: [
				{
					role: "user",
					content: [{ type: "text", text: prompt }],
					timestamp: Date.now(),
				},
			],
		},
		{
			apiKey: auth.apiKey,
			headers: auth.headers,
			maxTokens: MAX_TOKENS,
		},
	);

	const text = response.content
		.filter((part): part is { type: "text"; text: string } => part.type === "text")
		.map((part) => part.text)
		.join("\n")
		.trim();

	const name = sanitizeSessionName(text, config.maxChars);
	if (!name) return undefined;

	return {
		name,
		totalTokens: response.usage?.totalTokens ?? (response.usage?.input ?? 0) + (response.usage?.output ?? 0),
		elapsedMs: Date.now() - startedAt,
		modelLabel: `${model.provider}/${model.id}`,
	};
}

/** Report a completed naming run. Transient only — nothing is left on screen. */
function announceNaming(result: NamingResult, ctx: ExtensionContext, announce: boolean): void {
	const stats = formatNamingStats(result);
	if (ctx.hasUI && announce) ctx.ui.notify(formatNamingMessage(result), "info");
	logDiagnostic("edb-auto-name-session", `Named "${result.name}" with ${result.modelLabel} in ${stats}`);
}
