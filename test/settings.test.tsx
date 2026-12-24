// LM Studio's Settings on page stand-ins (`/v1/testing/page`): Refresh for Manage, what to do while LM Studio
// doesn't answer, and its address changed with Configure.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, epochOf } from "@earendil-works/pi-roam/v1";
import {
	DEFAULT_PROMPT_CACHE,
	type ModelProviderInfo,
	type ModelsRefreshedAt,
	type PromptCache,
} from "@earendil-works/pi-roam/v1/providers";
import { ModelRows } from "@earendil-works/pi-roam/v1/server/providers";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import {
	type PageStandIns,
	pageStandIns,
	standIn,
	standInRows,
	standInValue,
} from "@earendil-works/pi-roam/v1/testing/page";
import { PageView, usePageView } from "@earendil-works/pi-roam/v1/web";
import { waitFor } from "@testing-library/dom";
import { LM_STUDIO_NAME, LM_STUDIO_PROVIDER, LmStudioModels } from "../contract.ts";
import { messages } from "../messages.ts";
import lmStudioWeb from "../web.tsx";

const pi = ids.workspace("pi");
const provider = ids.thing("p1", LmStudioModels);
const info: ModelProviderInfo = {
	providerType: LM_STUDIO_PROVIDER,
	providerName: LM_STUDIO_NAME,
	method: "api_key",
	status: "signedIn",
	catalog: { kind: "listed" },
};

function Page() {
	return <PageView current page={usePageView()} />;
}

let page: PageStandIns;
let shown: ReturnType<typeof standInValue<ModelProviderInfo>>;
let refreshes = 0;
let address: ReturnType<typeof standInValue<string>>;
beforeEach(async () => {
	refreshes = 0;
	shown = standInValue<ModelProviderInfo>(info);
	address = standInValue("http://one:1234");
	const models = standInRows("models", ModelRows, []);
	const refreshedAt = standInValue<ModelsRefreshedAt>({ kind: "refreshed", at: epochOf(0) });
	const promptCache = standInValue<PromptCache>(DEFAULT_PROMPT_CACHE);
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				things: [
					{
						thing: provider,
						kind: LmStudioModels.name,
						name: "LM Studio",
						ticks: ["read", "manage", "configure"],
					},
				],
			},
			serve: [
				models,
				standIn(LmStudioModels, ({ self }) => ({
					info: shown.watch(self),
					models: models.list(self, "models").value,
					modelsRefreshedAt: refreshedAt.watch(self),
					promptCache: promptCache.watch(self),
					address: address.watch(self),
					setAddress: async (args) => {
						address.set(args.address);
						return null;
					},
					authorize: async () => ({ auth: {} }),
					signInAgain: async () => null,
					setPromptCache: async () => DEFAULT_PROMPT_CACHE,
					refreshModels: async () => {
						refreshes++;
						return null;
					},
				})),
			],
			builtIns: ["things", "transcript", "mentions", "preferences", "providers"],
			facets: [{ name: "tricktrap.lmstudio", facet: lmStudioWeb }],
			address: `/w/${pi}/t/${provider}/settings`,
		},
		context,
	);
	page.render(<Page />);
});
afterEach(() => page.close(context));

it("refreshes for Manage, and says what to do while LM Studio doesn't answer", async () => {
	await page.user.click(await page.screen.findByText("Refresh models"));
	await waitFor(() => assert.equal(refreshes, 1));
	shown.set({
		...info,
		catalog: { kind: "failed", message: messages.message("unreachable", "http://x:1"), details: "refused" },
	});
	await page.screen.findByText(/LM Studio isn't answering at http:\/\/x:1/);
	assert.deepEqual(page.errors, []);
});

it("saves another address, and refuses to save what is none", async () => {
	const field = await page.screen.findByRole("textbox", { name: "Address" });
	await page.user.clear(field);
	await page.user.type(field, "ftp://two");
	await page.screen.findByText(/Enter an http or https address/);
	await page.user.clear(field);
	await page.user.type(field, "two:1234/v1");
	await page.user.click(page.screen.getByRole("button", { name: "Save" }));
	await page.screen.findByText("Connected to http://two:1234");
	assert.equal(address.value, "http://two:1234");
	assert.deepEqual(page.errors, []);
});
