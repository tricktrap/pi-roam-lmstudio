// LM Studio's models in Pi (`tricktrap.lmstudio.models`): a model provider over an LM Studio server.
// Data only: every facet imports it.
import { editor, nul, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { ModelProvider, type ProviderTypeId } from "@earendil-works/pi-roam/v1/providers";
import { messages } from "./messages.ts";
import { lmstudioPlugin } from "./plugin.ts";

/** The provider type of its models (no pi-ai provider has this id). */
export const LM_STUDIO_PROVIDER = "lmstudio" as ProviderTypeId;

/** The provider's name as people know it. */
export const LM_STUDIO_NAME = "LM Studio";

/** Where LM Studio's server listens unless a provider names another address. */
export const LM_STUDIO_ADDRESS = "http://127.0.0.1:1234";

/** A server's address as a person types it (`lmStudioAddress` reads it). */
const Address = str({ min: 1, max: 2000 });

/** Version 1: always LM Studio on this device (`LM_STUDIO_ADDRESS`), with nothing to enter. */
export const LmStudioModelsV1 = lmstudioPlugin.thing("models", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	ticks: {},
	input: obj({}),
});

/**
 * LM Studio's models: made by a person with the server's address (none: `LM_STUDIO_ADDRESS`), with nothing to sign in
 * to. Its `models` are the language models LM Studio has downloaded, followed while someone uses them; its `authorize`
 * ignores a request's model and revision. `address`, plain: everyone let in sees it (it never holds a credential).
 * Configure, an Admin's (its maker's), changes it.
 */
export const LmStudioModels = LmStudioModelsV1.evolve(
	(e) =>
		e
			.addState("address", str())
			.addMethod("setAddress", obj({ address: Address }), nul())
			.addTick("configure", { label: messages.message("tickConfigure"), gives: ["setAddress"] }),
	{ for: { configure: "people" }, input: obj({ address: opt(Address) }) },
);

/**
 * The address `typed` names: http(s), `http://` where it names no scheme, without a trailing slash or the `/v1` of an
 * OpenAI-compatible base URL. `undefined`: no address, or one with a login, a query or a fragment.
 */
export function lmStudioAddress(typed: string): string | undefined {
	const text = typed.trim();
	const url = URL.parse(text.includes("://") ? text : `http://${text}`);
	if (url === null || (url.protocol !== "http:" && url.protocol !== "https:")) return undefined;
	if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") return undefined;
	return url.origin + url.pathname.replace(/\/+$/, "").replace(/\/v1$/, "");
}
