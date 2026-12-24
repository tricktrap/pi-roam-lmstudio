# LM Studio

Use LM Studio endpoints for local models

A model provider for Pi Roam over an [LM Studio](https://lmstudio.ai) server: the one on the same machine
(`http://127.0.0.1:1234`) unless you give another address. Needs LM Studio 0.4 or later.

## Use

1. Start LM Studio's server (Developer → Start server, or `lms server start`).
2. In a place's Settings: + New → Model provider → LM Studio. Keep the address, or enter your server's.
3. Choose one of its models in a session.

Every language model LM Studio has downloaded is offered, with its vision and reasoning support. The list is read again
every 15 seconds while in use, and by "Refresh models" in the provider's Settings.

**Context length.** LM Studio loads a model at its first request, often with a context far below the model's own (8192
tokens, say), which an agent soon fills. Set a larger one as the model's default in LM Studio, or load it yourself:
`lms load <model> --context-length 32768`. Pi uses the context a loaded model really has; until it is loaded, Pi can
only show the model's maximum.

**Address.** Change it later in the provider's Settings (its Admins, people only). `http://` and a trailing `/v1` are
optional. It is reached from the machine Pi runs on, not from your browser; for LM Studio on another machine, turn on
"Serve on Local Network" there. Conversations go to that address, unencrypted over `http://`. Make one provider per
server to use several.

**Not supported:** a server that requires an API token.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```
