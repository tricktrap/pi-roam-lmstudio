// LM Studio's model list as pi-ai's definitions. It is read from LM Studio's own `/api/v1/models` (LM Studio 0.4 on),
// not the OpenAI-compatible `/v1/models`, which names models but not their context, vision or reasoning. Requests go to
// the OpenAI-compatible `/v1/chat/completions`.

import type { Model } from "@earendil-works/pi-roam/v1";
import { LM_STUDIO_PROVIDER } from "./contract.ts";

/** One of LM Studio's models as pi-ai defines it. */
export type LmStudioModel = Model<"openai-completions">;

/** The parts read of a model as `/api/v1/models` lists it. */
type Listed = {
	readonly type: string;
	readonly key: string;
	readonly display_name?: string;
	readonly max_context_length: number;
	readonly loaded_instances?: readonly { readonly config?: { readonly context_length?: number } }[];
	readonly capabilities?: {
		readonly vision?: boolean;
		readonly reasoning?: { readonly allowed_options?: readonly string[] };
	};
};

/** pi's thinking levels that LM Studio takes as `reasoning_effort` under the same name. */
const EFFORTS = ["minimal", "low", "medium", "high", "xhigh"] as const;

/** The chat models LM Studio at `address` (`lmStudioAddress`'s) has downloaded; throws when it doesn't answer with a list. */
export async function listModels(address: string, signal: AbortSignal): Promise<LmStudioModel[]> {
	const response = await fetch(`${address}/api/v1/models`, { signal });
	if (!response.ok) throw new Error(`/api/v1/models answered ${response.status}`);
	const body = (await response.json()) as { models?: unknown } | null;
	if (!Array.isArray(body?.models)) throw new Error("/api/v1/models answered no model list (LM Studio 0.4 or later?)");
	return body.models.filter(isChatModel).map((listed) => definition(listed, address));
}

/** Whether `entry` is a usable language model (trust boundary: LM Studio's answer); embedding models are not. */
function isChatModel(entry: unknown): entry is Listed {
	if (typeof entry !== "object" || entry === null) return false;
	const { type, key, max_context_length: context } = entry as Partial<Listed>;
	return type === "llm" && typeof key === "string" && typeof context === "number" && context > 0;
}

/** `listed`, a model of LM Studio at `address`, as pi-ai's definition. */
function definition(listed: Listed, address: string): LmStudioModel {
	const efforts = listed.capabilities?.reasoning?.allowed_options ?? [];
	const contextWindow = contextOf(listed);
	return {
		id: listed.key,
		name: listed.display_name ?? listed.key,
		api: "openai-completions",
		provider: LM_STUDIO_PROVIDER,
		baseUrl: `${address}/v1`,
		reasoning: efforts.some((effort) => effort !== "off"),
		thinkingLevelMap: thinkingLevels(efforts),
		input: listed.capabilities?.vision === true ? ["text", "image"] : ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow,
		// LM Studio has no cap of its own: pi-ai fits each request's into the room its context has left.
		maxTokens: contextWindow,
		compat: {
			supportsStore: false,
			supportsDeveloperRole: false,
			supportsReasoningEffort: true,
			supportsLongCacheRetention: false,
			maxTokensField: "max_tokens",
		},
	};
}

/**
 * The context a request to the model has: while it is loaded the one it was loaded with (often far below the model's
 * own; the smallest of several instances), else the most the model can have.
 */
function contextOf({ loaded_instances: instances = [], max_context_length: most }: Listed): number {
	const loaded = instances.flatMap(({ config }) => config?.context_length ?? []);
	return Math.min(most, ...loaded);
}

/**
 * How pi's thinking levels reach a model whose reasoning takes `efforts` (LM Studio's `allowed_options`): off is
 * `none` (left out for a model that always reasons), a level the model doesn't have is `null`, so pi-ai takes the
 * nearest one it has. A model whose reasoning is only on or off takes any level as on.
 */
function thinkingLevels(efforts: readonly string[]): NonNullable<LmStudioModel["thinkingLevelMap"]> {
	const graded = EFFORTS.some((effort) => efforts.includes(effort));
	return {
		off: efforts.includes("off") ? "none" : null,
		...(graded
			? Object.fromEntries(EFFORTS.map((effort) => [effort, efforts.includes(effort) ? effort : null]))
			: {}),
	};
}
