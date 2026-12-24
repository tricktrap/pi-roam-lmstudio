// LM Studio's models on the server and the worker, against a stand-in for LM Studio's server: the model provider's
// contract, the definitions made of its list, and a request as it reaches chat completions.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { normalizeContext } from "@earendil-works/pi-roam/v1/server";
import { ids, kindServer, modelProviderCases, within } from "@earendil-works/pi-roam/v1/testing";
import { LM_STUDIO_ADDRESS, LmStudioModels, lmStudioAddress } from "../contract.ts";
import { listModels } from "../lm-studio.ts";
import { lmstudioPlugin } from "../plugin.ts";
import lmStudioServer from "../server.ts";
import { lmStudioProvider } from "../worker.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** A model as LM Studio lists it. */
const listed = (key: string, more: object = {}) => ({
	type: "llm",
	key,
	display_name: key.toUpperCase(),
	max_context_length: 131_072,
	loaded_instances: [],
	...more,
});
const reasoning = (...allowed_options: string[]) => ({ capabilities: { reasoning: { allowed_options } } });

const MODELS = [
	listed("b/graded", reasoning("off", "low", "high", "xhigh", "on")),
	listed("a/plain", { capabilities: { vision: true } }),
	listed("c/switch", reasoning("off", "on")),
	listed("d/always", reasoning("low", "medium", "high")),
	listed("e/loaded", { loaded_instances: [{ config: { context_length: 8192 } }] }),
	{ type: "embedding", key: "embed", max_context_length: 2048 },
	{ type: "llm" },
];

/** A stand-in for LM Studio's server: `models` listed, each chat request kept in `asked` and answered "Hi". */
async function lmStudio(t: TestContext, models: { list: readonly object[] } = { list: MODELS }) {
	const asked: Record<string, unknown>[] = [];
	const server = createServer(async (request, response) => {
		if (request.url === "/api/v1/models") {
			response.setHeader("content-type", "application/json");
			response.end(JSON.stringify({ models: models.list }));
			return;
		}
		assert.equal(request.url, "/v1/chat/completions");
		let body = "";
		for await (const chunk of request) body += chunk;
		asked.push(JSON.parse(body));
		response.setHeader("content-type", "text/event-stream");
		const chunk = (choice: object) => `data: ${JSON.stringify({ choices: [{ index: 0, ...choice }] })}\n\n`;
		response.end(
			`${chunk({ delta: { reasoning_content: "Hm" } })}${chunk({ delta: { content: "Hi" } })}${chunk({ delta: {}, finish_reason: "stop" })}data: [DONE]\n\n`,
		);
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const close = () => {
		server.closeAllConnections();
		server.close();
	};
	t.after(close);
	return { address: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, asked, close };
}

/** The kind's server, and a provider made in Pi over LM Studio at `address` (none: made with nothing entered). */
async function made(t: TestContext, address?: string) {
	const plugin = { name: lmstudioPlugin.name, root: ROOT, server: lmStudioServer };
	const k = await kindServer(plugin, LmStudioModels, context);
	t.after(() => k.close());
	return { k, provider: await k.thingIn(k.pi, "LM Studio", address === undefined ? {} : { address }) };
}

modelProviderCases("LM Studio's models", async (t) => {
	const { k, provider } = await made(t, (await lmStudio(t)).address);
	const session = ids.session("s1");
	const [maker, reader, outsider] = [await k.person("Ann"), await k.person("Ben"), await k.person("Cy")];
	await k.role(k.pi, provider, { kind: "person", person: maker.person }, "admin");
	await k.role(k.pi, provider, { kind: "person", person: reader.person }, "viewer");
	await k.role(k.pi, provider, { kind: "person", person: outsider.person }, "none");
	await k.role(k.pi, provider, { kind: "agent", session }, "viewer");
	const agent = { kind: "worker", session } as const;
	return { host: k.host, Kind: LmStudioModels, workspace: k.pi, provider, maker, reader, outsider, agent };
});

it("defines each language model as LM Studio lists it, and no other", async (t) => {
	const { address } = await lmStudio(t);
	const models = await listModels(address, AbortSignal.timeout(5000));
	const by = Object.fromEntries(models.map((model) => [model.id, model]));
	assert.deepEqual(Object.keys(by), ["b/graded", "a/plain", "c/switch", "d/always", "e/loaded"]);
	assert.equal(by["a/plain"]?.baseUrl, `${address}/v1`);
	assert.deepEqual(by["a/plain"]?.input, ["text", "image"]);
	assert.equal(by["a/plain"]?.reasoning, false);
	assert.equal(by["a/plain"]?.contextWindow, 131_072);
	assert.equal(by["e/loaded"]?.contextWindow, 8192, "the context it was loaded with");
	assert.deepEqual(by["b/graded"]?.thinkingLevelMap, {
		off: "none",
		minimal: null,
		low: "low",
		medium: null,
		high: "high",
		xhigh: "xhigh",
	});
	assert.deepEqual(by["c/switch"]?.thinkingLevelMap, { off: "none" });
	assert.equal(by["d/always"]?.thinkingLevelMap?.off, null);
});

it("follows LM Studio at a Refresh, and says so when it is gone", async (t) => {
	const models = { list: [listed("one")] };
	const { address, close } = await lmStudio(t, models);
	const { k, provider } = await made(t, address);
	const ann = await k.person("Ann");
	await k.role(k.pi, provider, { kind: "person", person: ann.person }, "admin");
	await k.holding(ann, k.pi, provider, async (ref, ctx) => {
		const shown = () => ref.models.value.rows.map(({ model }) => String(model));
		assert.deepEqual(shown(), ["one"]);
		models.list = [listed("one"), listed("two")];
		await ref.refreshModels!({}, ctx);
		while (shown().length !== 2) await new Promise((resolve) => setTimeout(resolve, 10));
		close();
		await assert.rejects(ref.refreshModels!({}, ctx), { code: "tricktrap.lmstudio.unreachable" });
		while (ref.info.value.catalog.kind !== "failed") await new Promise((resolve) => setTimeout(resolve, 10));
		assert.deepEqual(shown(), []);
	});
});

it("moves to another address for an Admin, its models with it; refuses what is none", async (t) => {
	const [one, two] = [await lmStudio(t, { list: [listed("one")] }), await lmStudio(t, { list: [listed("two")] })];
	const { k, provider } = await made(t, one.address);
	const [ann, ben] = [await k.person("Ann"), await k.person("Ben")];
	await k.role(k.pi, provider, { kind: "person", person: ann.person }, "admin");
	await k.role(k.pi, provider, { kind: "person", person: ben.person }, "viewer");
	await k.holding(ann, k.pi, provider, async (ref, ctx) => {
		assert.equal(ref.address.value, one.address);
		await assert.rejects(ref.setAddress!({ address: "ftp://x" }, ctx), { code: "invalid" });
		await ref.setAddress!({ address: `${two.address}/v1/` }, ctx);
		await until(ref.address, (address) => address === two.address, within("the address", ctx));
		await until(ref.models, ({ rows }) => rows[0]?.model === "two", within("the other server's models", ctx));
		two.close();
		await ref.setAddress!({ address: one.address }, ctx);
		await until(ref.models, ({ rows }) => rows[0]?.model === "one", within("the first server's models", ctx));
	});
	await k.holding(ben, k.pi, provider, async (ref) => {
		assert.equal(ref.address.value, one.address);
		assert.equal(ref.setAddress, undefined);
	});
});

it("keeps a provider that never had an address on this device's LM Studio", async (t) => {
	const { k, provider } = await made(t);
	const ann = await k.person("Ann");
	await k.role(k.pi, provider, { kind: "person", person: ann.person }, "admin");
	await k.holding(ann, k.pi, provider, async (ref) => assert.equal(ref.address.value, LM_STUDIO_ADDRESS));
});

it("reads an address as people type it", () => {
	assert.equal(lmStudioAddress(" 192.168.1.5:1234 "), "http://192.168.1.5:1234");
	assert.equal(lmStudioAddress("localhost:1234/v1"), "http://localhost:1234");
	assert.equal(lmStudioAddress("https://gpu.example/lm/v1/"), "https://gpu.example/lm");
	for (const none of ["", "ftp://x", "http://", "http://user:pass@x", "http://x?key=1"])
		assert.equal(lmStudioAddress(none), undefined, none);
});

it("asks chat completions as LM Studio takes it, and reads its reasoning and answer", async (t) => {
	const { address, asked } = await lmStudio(t);
	const models = await listModels(address, AbortSignal.timeout(5000));
	const graded = models.find(({ id }) => id === "b/graded")!;
	const ask = (reasoning?: "medium") =>
		lmStudioProvider()
			.streamSimple(graded, normalizeContext({ messages: [{ role: "user", content: "Hello", timestamp: 0 }] }), {
				apiKey: "lm-studio",
				...(reasoning === undefined ? {} : { reasoning }),
			})
			.result();
	const answer = await ask("medium");
	assert.equal(answer.stopReason, "stop", answer.errorMessage);
	assert.deepEqual(
		answer.content.map((part) => (part.type === "thinking" ? part.thinking : part.type === "text" ? part.text : "")),
		["Hm", "Hi"],
	);
	await ask();
	assert.equal(asked[0]?.model, "b/graded");
	assert.equal(asked[0]?.reasoning_effort, "high", "medium isn't the model's: the nearest it has");
	assert.equal(asked[1]?.reasoning_effort, "none", "off");
	assert.equal(typeof asked[0]?.max_tokens, "number");
	assert.equal(asked[0]?.store, undefined);
});
