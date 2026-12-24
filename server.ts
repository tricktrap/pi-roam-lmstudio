// LM Studio's models on the server: each provider's list (`LmStudioList`), read from its LM Studio when first used, at
// a change of its address and then every `CHECK_MS`, so a model downloaded, removed, or loaded with another context
// shows by itself; and the model provider kind over it.
import { isDeepStrictEqual } from "node:util";
import {
	type Context,
	defineFacet,
	epochOf,
	type IdOf,
	invalid,
	type JsonValue,
	method,
	obj,
	PluginError,
	sleep,
	str,
	unknown,
} from "@earendil-works/pi-roam/v1";
import {
	DEFAULT_PROMPT_CACHE,
	ModelCatalog,
	ModelId,
	type ModelProviderInfo,
	ModelsRefreshedAt,
	PromptCache,
	ProviderId,
} from "@earendil-works/pi-roam/v1/providers";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import {
	ModelDefinitions,
	ModelRows,
	modelDefinition,
	modelInfo,
	modelRows,
	setPromptCache,
} from "@earendil-works/pi-roam/v1/server/providers";
import { LM_STUDIO_ADDRESS, LM_STUDIO_NAME, LM_STUDIO_PROVIDER, LmStudioModels, lmStudioAddress } from "./contract.ts";
import { type LmStudioModel, listModels } from "./lm-studio.ts";
import { messages } from "./messages.ts";
import { lmstudioPlugin } from "./plugin.ts";

/** How often LM Studio's list is read while someone uses it. */
const CHECK_MS = 15_000;

/** How long LM Studio has to answer with its list. */
const ANSWER_MS = 5_000;

/** The models listed. */
const LISTED: ModelCatalog = { kind: "listed" };

/** A provider's LM Studio address (`lmStudioAddress`'s); this device's for one made before it could be chosen. */
const AddressValue = lmstudioPlugin.thingValue(LmStudioModels, "address", {
	version: 1,
	schema: str(),
	empty: LM_STUDIO_ADDRESS,
});

/** A provider's models as LM Studio last listed them: their rows, whether they can be listed, when they were read, and one's definition. */
const LmStudioList = lmstudioPlugin.local("list", {
	version: 2,
	params: { provider: ProviderId },
	members: {
		rows: ModelRows,
		catalog: ModelCatalog,
		refreshedAt: ModelsRefreshedAt,
		definition: method(obj({ model: ModelId }), unknown()),
		refresh: method(obj({})),
	},
});

/** Each provider's prompt cache settings, the interface's; LM Studio keeps its cache by itself. */
const PromptCacheValue = lmstudioPlugin.thingValue(LmStudioModels, "prompt-cache", {
	version: 1,
	schema: PromptCache,
	empty: DEFAULT_PROMPT_CACHE,
});

export default defineFacet((host, self) => {
	host.serve(LmStudioList, ({ provider }, object) => {
		const at = AddressValue.at(object, provider as IdOf<typeof LmStudioModels>);
		const models = object.writable<readonly LmStudioModel[]>([]);
		const catalog = object.writable<ModelCatalog>(LISTED);
		const refreshedAt = object.writable<ModelsRefreshedAt>({ kind: "never" });

		/** The address the list was last read from, or tried at. */
		let checked: string | undefined;

		/** Reads the list now; answers whether LM Studio gave one. */
		const check = async (asked: boolean, ctx: Context): Promise<boolean> => {
			const address = at.value.value;
			const moved = address !== checked;
			checked = address;
			const timeout = AbortSignal.timeout(ANSWER_MS);
			const signal = ctx.abortSignal === undefined ? timeout : AbortSignal.any([timeout, ctx.abortSignal]);
			try {
				const now = await listModels(address, signal);
				// The address changed meanwhile: its own check says what is there.
				if (address !== at.value.value) return false;
				// The time moves only for a new list or a person's Refresh: each move has every session read its
				// models' definitions again.
				const changed = !isDeepStrictEqual(now, models.value);
				if (changed) models.set(now);
				if (changed || asked || refreshedAt.value.kind === "never")
					refreshedAt.set({ kind: "refreshed", at: epochOf(Date.now()) });
				catalog.set(LISTED);
				return true;
			} catch (error) {
				if (ctx.abortSignal?.aborted === true || address !== at.value.value) return false;
				// Slow (it is loading a model, say) is not gone: a session at work keeps its model.
				if (timeout.aborted && !moved && models.value.length > 0) return false;
				models.set([]);
				catalog.set({
					kind: "failed",
					message: messages.message("unreachable", address),
					details: reasonOf(error),
				});
				return false;
			}
		};

		// The first list is in before anyone reads the object: a restart never shows a session's model as gone.
		object.open(
			(ctx) => check(false, ctx),
			() => {},
		);
		object.on(at.value, async ({ value }, ctx) => {
			if (value !== checked) await check(false, ctx);
		});
		object.onLive(async (ctx) => {
			for (;;) {
				await sleep(CHECK_MS, ctx);
				await check(false, ctx);
			}
		});
		return {
			rows: modelRows(
				object,
				object.derive([models], ([now]) => now.map(modelInfo)),
			),
			catalog: object.derive([catalog], ([now]) => now),
			refreshedAt: object.derive([refreshedAt], ([now]) => now),
			definition: async ({ model }) => {
				const found = models.value.find(({ id }) => id === model);
				return found === undefined ? null : modelDefinition(found);
			},
			refresh: async (_args, ctx) => {
				if (await check(true, ctx)) return null;
				const address = at.value.value;
				throw new PluginError(lmstudioPlugin.id("unreachable"), `lmstudio: no model list from ${address}`, {
					message: messages.message("unreachable", address),
				});
			},
		};
	});
	thingServer(host, LmStudioModels, {
		// Device policy may restrict making it, as any model provider.
		policy: { restrict: {} },
		values: [AddressValue, PromptCacheValue],
		making: async ({ thing, input }, ctx) => {
			if (input.address !== undefined) await AddressValue.start(thing, checkedAddress(input.address), ctx);
		},
		implement: ({ thing, self: object }) => {
			const list = object.get(LmStudioList, { provider: thing });
			const address = AddressValue.at(object, thing);
			const promptCache = PromptCacheValue.at(object, thing);
			return {
				info: object.derive(
					[list.catalog],
					([catalog]): ModelProviderInfo => ({
						providerType: LM_STUDIO_PROVIDER,
						providerName: LM_STUDIO_NAME,
						method: "api_key",
						status: "signedIn",
						catalog,
					}),
				),
				address: address.value,
				setAddress: ({ address: typed }, ctx) => {
					const next = checkedAddress(typed);
					return address.update(() => next, ctx);
				},
				// Read whole: a model list shows every model of its provider.
				models: object.list("models", list.rows).value,
				// LM Studio takes any key; pi-ai's OpenAI client wants one.
				authorize: async () => ({ auth: { apiKey: "lm-studio" }, source: LM_STUDIO_NAME }),
				signInAgain: async () => {
					throw invalid("args", "lmstudio: nothing to sign in to", { message: messages.message("noSignIn") });
				},
				modelsRefreshedAt: object.derive([list.refreshedAt], ([at]) => at),
				refreshModels: (_args, ctx) => list.refresh({}, ctx),
				promptCache: promptCache.value,
				setPromptCache: (change, ctx) => setPromptCache(promptCache, change, ctx),
			};
		},
	});
	self.contribute(ModelDefinitions, [
		{
			kind: LmStudioModels.name,
			definition: async (provider, model, ctx) => {
				const list = await ctx.get(LmStudioList, { provider });
				// Plain JSON (`modelDefinition` made it so; `unknown` in the schema).
				return ((await list.definition({ model }, ctx)) ?? undefined) as JsonValue | undefined;
			},
		},
	]);
});

/** The address a person typed, as it is kept; refused when it is none. */
function checkedAddress(typed: string): string {
	const address = lmStudioAddress(typed);
	if (address === undefined)
		throw invalid("args", "lmstudio: not an http(s) address", { message: messages.message("checkAddress") });
	return address;
}

/** Why a read failed: `fetch` hides the connection's own error in its cause. */
function reasonOf(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	const { cause } = error;
	return cause instanceof Error && cause.message !== "" ? `${error.message}: ${cause.message}` : error.message;
}
