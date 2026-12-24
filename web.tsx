// LM Studio's models on the page: the kind's title and icon, its make form (the server's address), its status
// line, and its Settings part (its models, when they were read with Refresh for Manage, why they can't be listed, and
// its address, a field for Configure).
import { Button, Form, Notice, Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, type InputOf, Translations } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	InputRow,
	type MakeProps,
	NeurologyIcon,
	RowList,
	RowNote,
	type ThingSettingsProps,
	thingPage,
	useAction,
	useMakeState,
	useMessages,
	useMessageText,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { ModelsRefreshedRow, ModelsRow } from "@earendil-works/pi-roam/v1/web/providers";
import { useState } from "react";
import { LM_STUDIO_ADDRESS, LmStudioModels, lmStudioAddress } from "./contract.ts";
import { messages } from "./messages.ts";

const STATUS_READ = ["info", "address"] as const;
const SETTINGS_READ = ["info", "models", "modelsRefreshedAt", "address"] as const;

export default defineFacet((_host, self) => {
	thingPage(self, LmStudioModels, {
		title: messages.message("kindTitle"),
		icon: NeurologyIcon,
		views: [],
		configuration: true,
		make: { component: LmStudioMake },
		status: { component: LmStudioStatus, read: STATUS_READ },
		settings: { component: LmStudioSettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
});

/** The make form: the server's address, this device's LM Studio unless changed. */
function LmStudioMake({ onState, blocked, prefill }: MakeProps<InputOf<typeof LmStudioModels>>) {
	const { t } = useMessages(messages);
	const [typed, setTyped] = useState(prefill?.address ?? LM_STUDIO_ADDRESS);
	const address = lmStudioAddress(typed);
	useMakeState(
		onState,
		() =>
			address === undefined ? { kind: "missing", line: t("checkAddress") } : { kind: "ready", input: { address } },
		[address, t],
	);
	return (
		<div inert={blocked}>
			<RowList>
				<InputRow label={t("address")} onChange={setTyped} placeholder={LM_STUDIO_ADDRESS} value={typed} />
			</RowList>
			<RowNote>{t("addressHint")}</RowNote>
		</div>
	);
}

/** The status line: where LM Studio runs; nothing while it doesn't answer (the Settings part says why). */
function LmStudioStatus({ held }: ThingSettingsProps<typeof LmStudioModels, typeof STATUS_READ>) {
	const { t } = useMessages(messages);
	const { info, address } = held.data;
	return info.catalog.kind === "listed" ? <Text>{t("connected", address)}</Text> : null;
}

/** The Settings part: see the file's head. */
function LmStudioSettings({ held, readOnly }: ThingSettingsProps<typeof LmStudioModels, typeof SETTINGS_READ>) {
	const { info, models, modelsRefreshedAt, address } = held.data;
	const { t } = useMessages(messages);
	const text = useMessageText();
	const refresh = readOnly ? undefined : held.can.manage?.refreshModels;
	const configure = readOnly ? undefined : held.can.configure;
	const refreshing = useAction(held.can.manage);
	return (
		<Stack align="stretch" gap="small">
			<RowList>
				<ModelsRow models={models.rows} providerName={info.providerName} />
				<ModelsRefreshedRow
					refresh={
						refresh === undefined
							? undefined
							: { run: () => void refreshing.run((ctx) => refresh({}, ctx)), pending: refreshing.pending }
					}
					refreshedAt={modelsRefreshedAt}
				/>
				{configure === undefined ? <ValueRow label={t("address")} value={address} /> : null}
			</RowList>
			{info.catalog.kind === "failed" ? (
				<Notice.Root defaultOpen live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title>{text(info.catalog.message)}</Notice.Title>
					<Notice.Detail>{info.catalog.details}</Notice.Detail>
				</Notice.Root>
			) : (
				<ErrorLine text={refreshing.error} />
			)}
			{configure === undefined ? null : <AddressForm address={address} configure={configure} />}
		</Stack>
	);
}

/** The address as a field, sent by Save: a draft is kept until the server took it, then the field follows it again. */
function AddressForm({
	address,
	configure,
}: {
	readonly address: string;
	readonly configure: NonNullable<
		ThingSettingsProps<typeof LmStudioModels, typeof SETTINGS_READ>["held"]["can"]["configure"]
	>;
}) {
	const { t } = useMessages(messages);
	const action = useAction(configure);
	const [draft, setDraft] = useState<string>();
	const typed = draft ?? address;
	const next = lmStudioAddress(typed);
	const save = async () => {
		if (next === undefined || next === address || action.pending) return;
		const done = await action.run((ctx) => configure.setAddress({ address: next }, ctx));
		if (done.kind === "done") setDraft(undefined);
	};
	return (
		<Form aria-label={t("address")} onFormSubmit={() => void save()}>
			<Stack align="stretch" gap="small">
				<div inert={action.pending}>
					<RowList>
						<InputRow label={t("address")} onChange={setDraft} placeholder={LM_STUDIO_ADDRESS} value={typed} />
					</RowList>
				</div>
				<RowNote>{t("addressHint")}</RowNote>
				<ErrorLine text={next === undefined ? t("checkAddress") : action.error} />
				<Stack align="end">
					<Button disabled={next === undefined || next === address} pending={action.pending} type="submit">
						{t("save")}
					</Button>
				</Stack>
			</Stack>
		</Form>
	);
}
