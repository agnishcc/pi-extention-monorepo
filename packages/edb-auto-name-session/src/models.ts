import type { AutoNameConfig, ModelRef } from "./config";

/**
 * Model selection helpers.
 *
 * Pi exposes no dedicated model picker to extensions — only `ui.select(title,
 * options: string[])`. So choices are serialized as `provider/id` labels and
 * parsed back; the sentinel label means "follow the session model".
 */

export const SESSION_MODEL_LABEL = "Session model (default)";

export type ModelChoice = { label: string; ref: ModelRef | null };

type RegistryLike = {
	getAvailable?: () => Array<{ provider?: string; id?: string }>;
	find?: (provider: string, id: string) => unknown;
};

export function formatModelRef(ref: ModelRef | null): string {
	return ref ? `${ref.provider}/${ref.id}` : SESSION_MODEL_LABEL;
}

/** Every model with working credentials, plus the session-model sentinel. */
export function buildModelChoices(registry: RegistryLike | undefined): ModelChoice[] {
	const models = registry?.getAvailable?.() ?? [];
	const labels = models
		.map((model) => ({ provider: String(model?.provider ?? ""), id: String(model?.id ?? "") }))
		.filter((model) => model.provider && model.id)
		.map((model) => `${model.provider}/${model.id}`)
		.sort((left, right) => left.localeCompare(right));

	return [
		{ label: SESSION_MODEL_LABEL, ref: null },
		...labels.map((label) => ({ label, ref: parseModelLabel(label) })),
	];
}

export function parseModelLabel(label: string): ModelRef | null {
	const trimmed = label.trim();
	if (!trimmed || trimmed === SESSION_MODEL_LABEL) return null;
	const slash = trimmed.indexOf("/");
	if (slash <= 0 || slash === trimmed.length - 1) return null;
	return { provider: trimmed.slice(0, slash), id: trimmed.slice(slash + 1) };
}

/**
 * Resolve the model to generate titles with.
 *
 * Order: the configured model, then (if allowed) the session model. The previous
 * implementation hardcoded one model and silently did nothing when it was not
 * configured, which is indistinguishable from the feature being broken.
 */
export function resolveModel<T>(
	registry: RegistryLike | undefined,
	config: AutoNameConfig,
	sessionModel: T | undefined,
): T | undefined {
	if (config.model) {
		const configured = registry?.find?.(config.model.provider, config.model.id) as T | undefined;
		if (configured) return configured;
		if (!config.fallbackToSessionModel) return undefined;
	}
	return sessionModel;
}

/** One-line description of what the next title will use. */
export function describeModel(config: AutoNameConfig, sessionModel: { provider?: string; id?: string } | undefined) {
	const configured = config.model;
	if (!configured) {
		return sessionModel?.provider && sessionModel?.id
			? `session model (${sessionModel.provider}/${sessionModel.id})`
			: "session model (none active)";
	}
	const label = formatModelRef(configured);
	return config.fallbackToSessionModel ? `${label} · falls back to session model` : `${label}`;
}
