// The plugin's texts people read: its kind's title, its Settings part, and why its models can't be listed.

import { lmstudioPlugin } from "./plugin.ts";

export const messages = lmstudioPlugin.messages({
	en: {
		kindTitle: "LM Studio",
		running: "Running on this device",
		unreachable: (address: string) =>
			`LM Studio isn't answering at ${address}. Start its server (Developer → Start server, or "lms server start").`,
		noSignIn: "LM Studio needs no sign-in.",
	},
	de: {
		kindTitle: "LM Studio",
		running: "Läuft auf diesem Gerät",
		unreachable: (address: string) =>
			`LM Studio antwortet nicht unter ${address}. Starte seinen Server (Developer → Start server oder „lms server start“).`,
		noSignIn: "LM Studio braucht keine Anmeldung.",
	},
});
