// The plugin's texts people read: its kind's title, its Settings part, and why its models can't be listed.

import { lmstudioPlugin } from "./plugin.ts";

export const messages = lmstudioPlugin.messages({
	en: {
		kindTitle: "LM Studio",
		tickConfigure: "Configure",
		connected: (address: string) => `Connected to ${address}`,
		address: "Address",
		addressHint: "Where LM Studio's server listens, as this Pi's machine reaches it.",
		checkAddress: "Enter an http or https address, such as http://127.0.0.1:1234.",
		save: "Save",
		unreachable: (address: string) =>
			`LM Studio isn't answering at ${address}. Start its server (Developer → Start server, or "lms server start").`,
		noSignIn: "LM Studio needs no sign-in.",
	},
	de: {
		kindTitle: "LM Studio",
		tickConfigure: "Konfigurieren",
		connected: (address: string) => `Verbunden mit ${address}`,
		address: "Adresse",
		addressHint: "Wo LM Studios Server lauscht, vom Gerät dieses Pi aus erreichbar.",
		checkAddress: "Gib eine http- oder https-Adresse ein, etwa http://127.0.0.1:1234.",
		save: "Speichern",
		unreachable: (address: string) =>
			`LM Studio antwortet nicht unter ${address}. Starte seinen Server (Developer → Start server oder „lms server start“).`,
		noSignIn: "LM Studio braucht keine Anmeldung.",
	},
});
