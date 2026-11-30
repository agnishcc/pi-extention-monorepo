import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerCrofAiProvider } from "./crofai";

export interface CustomProvider {
	id: string;
	label: string;
	register(pi: ExtensionAPI): void;
}

export const PROVIDERS: CustomProvider[] = [{ id: "crofai", label: "CrofAi", register: registerCrofAiProvider }];
