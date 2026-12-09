import { App, PluginSettingTab, Setting } from "obsidian";
import { t } from "./i18n";
import { reglesCorrigees, type RegleModele } from "./modeles/auto";
import { STYLES_GLOBAUX_DEFAUT, appliquerStylesGlobaux, type StyleBloc, type StyleTitre, type StylesGlobaux } from "./styles/variables";
import { CLASSES_COULEURS, type CléCouleur } from "./couleurs/marqueur";
import { appliquerPanneauProprietes } from "./panneau";
import type NotionFlowPlugin from "./main";

export interface NotionFlowSettings {
	/** Caractère qui ouvre le menu d'insertion en début de ligne. */
	caractereMenu: string;
	/** Indication affichée sur une ligne vide pour rappeler le menu. */
	placeholderMenu: boolean;
	/** Poignées « + » et « … » au survol des blocs. */
	poigneesActivees: boolean;
	/** Barre d'outils au-dessus du texte sélectionné. */
	toolbarSelection: boolean;
	/** Panneau des propriétés replié à l'ouverture d'une note. */
	panneauProprietesReplie: boolean;
	/** Remplissage automatique des nouvelles notes vides d'après leur dossier (tâche 14). */
	modelesAutoActives: boolean;
	/** Règles « dossier → modèle » appliquées quand `modelesAutoActives` est vrai. */
	modelesAuto: RegleModele[];
	/** Styles globaux des titres et blocs (tâche 15) : couleur, graisse, héritage du thème par défaut. */
	stylesGlobaux: StylesGlobaux;
	/** Dossier (et sous-dossiers) où la bibliothèque d'images choisit ses images (tâche 17) ; vide = tout le coffre. */
	dossierBibliotheque: string;
	/** Jeton d'une intégration interne Notion (secret_…) pour l'import v2 ; vide = import désactivé. */
	jetonNotion: string;
	/** Le dossier racine des imports Notion ; chaque base y crée son sous-dossier. */
	dossierImportNotion: string;
}

export const DEFAULT_SETTINGS: NotionFlowSettings = {
	caractereMenu: "/",
	placeholderMenu: true,
	poigneesActivees: true,
	toolbarSelection: true,
	panneauProprietesReplie: false,
	modelesAutoActives: false,
	modelesAuto: [],
	stylesGlobaux: STYLES_GLOBAUX_DEFAUT,
	dossierBibliotheque: "05 Pièces jointes/Bibliothèque",
	jetonNotion: "",
	dossierImportNotion: "Import Notion",
};

/**
 * Le réglage « caractère du menu » est-il valide ? Un seul caractère (un point de code Unicode),
 * ni lettre, ni chiffre, ni blanc — exactement la règle que promet sa description. Une valeur qui
 * n'est pas une chaîne (data.json édité à la main) est invalide. Un réglage invalide ne casserait
 * rien, mais le menu ne s'ouvrirait plus jamais à la frappe : d'où le repli ci-dessous.
 */
export function caractereMenuValide(valeur: unknown): valeur is string {
	if (typeof valeur !== "string") return false;
	return [...valeur].length === 1 && !/[\p{L}\p{N}\s]/u.test(valeur);
}

/** Le caractère de menu à conserver : la valeur si elle est valide, le caractère par défaut sinon. */
export function caractereMenuCorrige(valeur: unknown): string {
	return caractereMenuValide(valeur) ? valeur : DEFAULT_SETTINGS.caractereMenu;
}

/**
 * Le dossier de bibliothèque à conserver : une chaîne, débarrassée de ses espaces aux bords et de
 * ses slashes finaux (« B/ » et « Biblio␣ » valent « Biblio » — un espace final qui matcherait
 * rien, en silence) ; vide = tout le coffre. Toute autre valeur (data.json édité à la main) retombe
 * sur le défaut — un réglage cassé ne doit pas vider la bibliothèque.
 */
export function dossierBibliothequeCorrige(valeur: unknown): string {
	if (typeof valeur !== "string") return DEFAULT_SETTINGS.dossierBibliotheque;
	// Slashes d'abord (« Biblio / » → « Biblio␣ »), espaces ensuite — un slash final suivi d'espaces
	// ne doit pas laisser d'espace traînant.
	return valeur.replace(/\/+$/, "").trim();
}

/**
 * Le jeton d'intégration Notion à conserver : une chaîne débarrassée de ses espaces aux
 * bords (copier-coller oblige) ; toute autre valeur (data.json édité à la main) vaut
 * « pas de jeton » — l'import est simplement indisponible, il ne casse rien.
 */
export function jetonCorrige(valeur: unknown): string {
	return typeof valeur === "string" ? valeur.trim() : "";
}

/** Le dossier des imports Notion : mêmes règles que le dossier de bibliothèque, avec son défaut. */
export function dossierImportCorrige(valeur: unknown): string {
	if (typeof valeur !== "string") return DEFAULT_SETTINGS.dossierImportNotion;
	const propre = valeur.replace(/\/+$/, "").trim();
	return propre.length > 0 ? propre : DEFAULT_SETTINGS.dossierImportNotion;
}

/** Clés booléennes des réglages, pour construire l'onglet sans répétition. */
type CleBooleenne = {
	[K in keyof NotionFlowSettings]: NotionFlowSettings[K] extends boolean ? K : never;
}[keyof NotionFlowSettings];

const INTERRUPTEURS: readonly CleBooleenne[] = [
	"placeholderMenu",
	"poigneesActivees",
	"toolbarSelection",
	"panneauProprietesReplie",
	"modelesAutoActives",
];

/** Interrupteurs qui concernent l'extension du menu slash : leur changement la reconfigure. */
const INTERRUPTEURS_MENU: readonly CleBooleenne[] = ["placeholderMenu"];

/** Interrupteurs qui concernent l'extension des poignées : leur changement la reconfigure. */
const INTERRUPTEURS_POIGNEES: readonly CleBooleenne[] = ["poigneesActivees"];

/** Interrupteurs qui concernent l'extension de la toolbar : leur changement la reconfigure. */
const INTERRUPTEURS_TOOLBAR: readonly CleBooleenne[] = ["toolbarSelection"];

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
					// Invalide (vide, plusieurs caractères, lettre, chiffre, espace) : retour à la valeur par défaut.
					this.plugin.settings.caractereMenu = caractereMenuCorrige(valeur);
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
						if (INTERRUPTEURS_POIGNEES.includes(cle)) this.plugin.reconfigurerPoignees();
						if (INTERRUPTEURS_TOOLBAR.includes(cle)) this.plugin.reconfigurerToolbar();
						// Le panneau des propriétés s'applique tout de suite, sans rechargement.
						if (cle === "panneauProprietesReplie") appliquerPanneauProprietes(valeur);
					}),
				);
		}

		new Setting(containerEl)
			.setName(t("reglages.dossierBibliotheque.nom"))
			.setDesc(t("reglages.dossierBibliotheque.desc"))
			.addText((texte) =>
				texte.setValue(this.plugin.settings.dossierBibliotheque).onChange(async (valeur) => {
					// Une seule normalisation, celle du chargement (trim + slashes finaux).
					this.plugin.settings.dossierBibliotheque = dossierBibliothequeCorrige(valeur);
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl).setName(t("reglages.import.titre")).setDesc(t("reglages.import.titre.desc")).setHeading();

		new Setting(containerEl)
			.setName(t("reglages.import.jeton.nom"))
			.setDesc(t("reglages.import.jeton.desc"))
			.addText((texte) => {
				texte.setValue(this.plugin.settings.jetonNotion).onChange(async (valeur) => {
					this.plugin.settings.jetonNotion = jetonCorrige(valeur);
					await this.plugin.saveSettings();
				});
				// Le secret reste masqué à l'écran (le composant réel porte `inputEl`).
				(texte as unknown as { inputEl?: HTMLInputElement }).inputEl?.setAttribute("type", "password");
			});

		new Setting(containerEl)
			.setName(t("reglages.import.dossier.nom"))
			.setDesc(t("reglages.import.dossier.desc"))
			.addText((texte) =>
				texte.setValue(this.plugin.settings.dossierImportNotion).onChange(async (valeur) => {
					this.plugin.settings.dossierImportNotion = dossierImportCorrige(valeur);
					await this.plugin.saveSettings();
				}),
			);

		this.afficherReglesModeles();
		this.afficherStylesGlobaux();
	}

	/**
	 * Les règles « dossier → modèle » : une ligne par règle (deux champs + suppression),
	 * un bouton d'ajout à la fin. Toute édition sauvegarde immédiatement ; un ré-affichage
	 * (`display()`) reconstruit les lignes — le nombre de lignes change, le conteneur est vidé.
	 */
	private afficherReglesModeles(): void {
		const { containerEl } = this;
		new Setting(containerEl)
			.setName(t("reglages.modelesAuto.titre"))
			.setDesc(`${t("reglages.modelesAuto.dossier.desc")} ${t("reglages.modelesAuto.modele.desc")}`)
			.setHeading();

		this.plugin.settings.modelesAuto.forEach((regle, rang) => {
			new Setting(containerEl)
				.addText((texte) =>
					texte.setPlaceholder(t("reglages.modelesAuto.dossier")).setValue(regle.dossier).onChange(async (valeur) => {
						this.plugin.settings.modelesAuto[rang]!.dossier = valeur.trim();
						await this.plugin.saveSettings();
					}),
				)
				.addText((texte) =>
					texte.setPlaceholder(t("reglages.modelesAuto.modele")).setValue(regle.modele).onChange(async (valeur) => {
						this.plugin.settings.modelesAuto[rang]!.modele = valeur.trim();
						await this.plugin.saveSettings();
					}),
				)
				.addExtraButton((bouton) =>
					bouton
						.setIcon("trash-2")
						.setTooltip(t("reglages.modelesAuto.supprimer"))
						.onClick(async () => {
							this.plugin.settings.modelesAuto.splice(rang, 1);
							await this.plugin.saveSettings();
							this.display();
						}),
				);
		});

		new Setting(containerEl).addExtraButton((bouton) =>
			bouton
				.setIcon("plus-with-circle")
				.setTooltip(t("reglages.modelesAuto.ajouter"))
				.onClick(() => {
					// Pas de sauvegarde ici : une règle vide serait jetée au rechargement ; elle sera
					// persistée par la première saisie de l'utilisateur dans ses champs.
					this.plugin.settings.modelesAuto.push({ dossier: "", modele: "" });
					this.display();
				}),
		);
	}

	/** Les niveaux de titre réglés dans l'onglet (une case de graisse chacun, pas pour les blocs). */
	private static readonly TITRES_STYLE = ["h1", "h2", "h3"] as const;

	/**
	 * Les styles globaux (tâche 15) : un menu des 19 couleurs de la palette par niveau (« Par
	 * défaut » = héritage du thème), et une case de graisse marquée par titre. Tout changement
	 * applique immédiatement les variables sur `body` — la note sous les yeux change à la volée ;
	 * les marqueurs `%%couleur%%` locaux gardent la priorité côté styles.css.
	 */
	private afficherStylesGlobaux(): void {
		const { containerEl } = this;
		new Setting(containerEl).setName(t("reglages.styles.titre")).setDesc(t("reglages.styles.desc")).setHeading();

		const menuCouleur = (reglage: Setting, style: StyleTitre | StyleBloc): Setting =>
			reglage.addDropdown((menu) => {
				menu.addOption("", t("reglages.styles.couleurDefaut"));
				for (const cle of Object.keys(CLASSES_COULEURS)) menu.addOption(cle, cle);
				menu.setValue(style.couleur ?? "").onChange(async (valeur) => {
					style.couleur = valeur as CléCouleur | "";
					await this.plugin.saveSettings();
					appliquerStylesGlobaux(this.plugin.settings.stylesGlobaux);
				});
			});

		for (const niveau of NotionFlowSettingTab.TITRES_STYLE) {
			const style = this.plugin.settings.stylesGlobaux[niveau];
			menuCouleur(
				new Setting(containerEl)
					.setName(t(`reglages.styles.${niveau}.nom`))
					.setDesc(t("reglages.styles.gras.desc")),
				style,
			).addToggle((interrupteur) =>
				interrupteur.setValue(style.gras === true).onChange(async (valeur) => {
					style.gras = valeur;
					await this.plugin.saveSettings();
					appliquerStylesGlobaux(this.plugin.settings.stylesGlobaux);
				}),
			);
		}

		menuCouleur(
			new Setting(containerEl).setName(t("reglages.styles.bloc.nom")).setDesc(t("reglages.styles.bloc.desc")),
			this.plugin.settings.stylesGlobaux.bloc,
		);
	}
}
