// LM Studio's models on the page: the kind's title and icon, its status line, and its Settings part (its models, when
// they were read with Refresh for Manage, and why they can't be listed). Making one asks for nothing.
import { Notice, Stack, Text } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	NeurologyIcon,
	RowList,
	type ThingSettingsProps,
	thingPage,
	useAction,
	useMessages,
	useMessageText,
} from "@earendil-works/pi-roam/v1/web";
import { ModelsRefreshedRow, ModelsRow } from "@earendil-works/pi-roam/v1/web/providers";
import { LmStudioModels } from "./contract.ts";
import { messages } from "./messages.ts";

const STATUS_READ = ["info"] as const;
const SETTINGS_READ = ["info", "models", "modelsRefreshedAt"] as const;

export default defineFacet((_host, self) => {
	thingPage(self, LmStudioModels, {
		title: messages.message("kindTitle"),
		icon: NeurologyIcon,
		views: [],
		configuration: true,
		status: { component: LmStudioStatus, read: STATUS_READ },
		settings: { component: LmStudioSettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
});

/** The status line: that LM Studio runs; nothing while it doesn't answer (the Settings part says why). */
function LmStudioStatus({ held }: ThingSettingsProps<typeof LmStudioModels, typeof STATUS_READ>) {
	const { t } = useMessages(messages);
	return held.data.info.catalog.kind === "listed" ? <Text>{t("running")}</Text> : null;
}

/** The Settings part: see the file's head. */
function LmStudioSettings({ held, readOnly }: ThingSettingsProps<typeof LmStudioModels, typeof SETTINGS_READ>) {
	const { info, models, modelsRefreshedAt } = held.data;
	const text = useMessageText();
	const refresh = readOnly ? undefined : held.can.manage?.refreshModels;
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
		</Stack>
	);
}
