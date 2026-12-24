// LM Studio's models in Pi (`tricktrap.lmstudio.models`): a model provider over the LM Studio server on this device.
// Data only: every facet imports it.
import { editor, obj } from "@earendil-works/pi-roam/v1";
import { ModelProvider, type ProviderTypeId } from "@earendil-works/pi-roam/v1/providers";
import { lmstudioPlugin } from "./plugin.ts";

/** The provider type of its models (no pi-ai provider has this id). */
export const LM_STUDIO_PROVIDER = "lmstudio" as ProviderTypeId;

/** The provider's name as people know it. */
export const LM_STUDIO_NAME = "LM Studio";

/** Where LM Studio's server listens unless told otherwise. */
export const LM_STUDIO_ADDRESS = "http://127.0.0.1:1234";

/**
 * LM Studio's models: made by a person, with nothing to enter and nothing to sign in to. Its `models` are the language
 * models LM Studio has downloaded, followed while someone uses them; its `authorize` ignores a request's model and
 * revision (its definitions have no configuration).
 */
export const LmStudioModels = lmstudioPlugin.thing("models", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	ticks: {},
	input: obj({}),
});
