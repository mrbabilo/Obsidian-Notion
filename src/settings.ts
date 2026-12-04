import { App, PluginSettingTab, Setting } from "obsidian";
import { t } from "./i18n";
import type NotionFlowPlugin from "./main";

export interface NotionFlowSettings {
	/** Caractère qui ouvre le menu d'insertion en début de ligne. */
	caractereMenu: string;
	/** Indication affichée sur une ligne vide pour rappeler le menu. */
	placeholderMenu: boolean;
	/** Poignées de déplacement devant les blocs. */
	poigneesActivees: boolean;
	/** Barre d'outils au-dessus du texte sélectionné. */
	toolbarSelection: boolean;
	/** Panneau des propriétés replié à l'ouverture d'une note. */
	panneauProprietesReplie: boolean;
}

export const DEFAULT_SETTINGS: NotionFlowSettings = {
	caractereMenu: "/",
	placeholderMenu: true,
	poigneesActivees: true,
	toolbarSelection: true,
	panneauProprietesReplie: false,
};

/** Clés booléennes des réglages, pour construire l'onglet sans répétition. */
type CleBooleenne = {
	[K in keyof NotionFlowSettings]: NotionFlowSettings[K] extends boolean ? K : never;
}[keyof NotionFlowSettings];

const INTERRUPTEURS: readonly CleBooleenne[] = [
	"placeholderMenu",
	"poigneesActivees",
	"toolbarSelection",
	"panneauProprietesReplie",
];

/** Interrupteurs qui concernent l'extension du menu slash : leur changement la reconfigure. */
const INTERRUPTEURS_MENU: readonly CleBooleenne[] = ["placeholderMenu"];

/** Onglet de réglages minimal ; les tâches suivantes y ajoutent leurs options. */
export class NotionFlowSettingTab extends PluginSettingTab {
	private readonly plugin: NotionFlowPlugin;

	constructor(app: App, plugin: NotionFlowPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl).setName(t("reglages.titre")).setHeading();

		new Setting(containerEl)
			.setName(t("reglages.caractereMenu.nom"))
			.setDesc(t("reglages.caractereMenu.desc"))
			.addText((texte) =>
				texte.setValue(this.plugin.settings.caractereMenu).onChange(async (valeur) => {
					// Un caractère vide ne déclencherait rien : retour à la valeur par défaut.
					this.plugin.settings.caractereMenu = valeur === "" ? DEFAULT_SETTINGS.caractereMenu : valeur;
					await this.plugin.saveSettings();
					this.plugin.reconfigurerMenuSlash();
				}),
			);

		for (const cle of INTERRUPTEURS) {
			new Setting(containerEl)
				.setName(t(`reglages.${cle}.nom`))
				.setDesc(t(`reglages.${cle}.desc`))
				.addToggle((interrupteur) =>
					interrupteur.setValue(this.plugin.settings[cle]).onChange(async (valeur) => {
						this.plugin.settings[cle] = valeur;
						await this.plugin.saveSettings();
						if (INTERRUPTEURS_MENU.includes(cle)) this.plugin.reconfigurerMenuSlash();
					}),
				);
		}
	}
}
