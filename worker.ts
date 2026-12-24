// LM Studio's models on a session's worker: each request goes to LM Studio's OpenAI-compatible chat completions,
// through pi-ai's request code of that API (loaded at the first request).
import { defineFacet, type Provider } from "@earendil-works/pi-roam/v1";
import { openAICompletionsApi } from "@earendil-works/pi-roam/v1/worker";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { LM_STUDIO_NAME, LM_STUDIO_PROVIDER, LmStudioModels } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, LmStudioModels);
	self.contribute(ModelProviderCode, [{ kind: LmStudioModels.name, load: async () => lmStudioProvider() }]);
});

/** The kind's request code: it lists no models and resolves no auth of its own (the held model provider gives both). */
export function lmStudioProvider(): Provider {
	const streams = openAICompletionsApi();
	return {
		id: LM_STUDIO_PROVIDER,
		name: LM_STUDIO_NAME,
		auth: { apiKey: { name: LM_STUDIO_NAME, resolve: async () => undefined } },
		chatApis: ["openai-completions"],
		getModels: () => [],
		stream: (model, context, options) => streams.stream(model, context, options),
		streamSimple: (model, context, options) => streams.streamSimple(model, context, options),
	};
}
