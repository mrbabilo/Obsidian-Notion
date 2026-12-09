import { MarkdownRenderChild, Notice, Plugin } from "obsidian";
import { t } from "./i18n";
import { rendreBloc } from "./blocs/rendu";
import { TYPES_BLOC } from "./blocs/types";
import { DEFAULT_SETTINGS, NotionFlowSettings, NotionFlowSettingTab, caractereMenuCorrige, dossierBibliothequeCorrige, dossierImportCorrige, jetonCorrige } from "./settings";
import { appliquerStylesGlobaux, stylesCorrigees } from "./styles/variables";
import { brancherModelesAuto, desactiverReglesTemplater, reglesCorrigees } from "./modeles/auto";
import { creerExtensionPoignees } from "./poignees/extension";
import { creerExtensionToolbar } from "./toolbar/extension";
import { creerExtensionCouleurs } from "./couleurs/extension";
import { creerPostProcesseurCouleurs } from "./couleurs/postprocess";
import { creerExtensionListes } from "./listes/extension";
import { creerPostProcesseurPuces } from "./listes/postprocess";
import { creerExtensionMenuSlash } from "./slash/extension";
import { desactiverMenuNatif, reactiverMenuNatif } from "./compat/menu-natif";
import { ouvrirMenuPage } from "./menu-page/modal";
import { ouvrirImportNotion } from "./import/modal";
import { appliquerPanneauProprietes } from "./panneau";
import { definirBanniereNoteActive, insererIllustration, ModalBibliotheque, type ModeBibliotheque } from "./bibliotheque/picker";
import type { ImageInfo } from "./bibliotheque/index";
import type { Extension } from "@codemirror/state";

export default class NotionFlowPlugin extends Plugin {
	settings: NotionFlowSettings = { ...DEFAULT_SETTINGS };

	/** Vrai si le module natif « Commandes slash » était actif et que c'est nous qui l'avons désactivé. */
	private menuNatifDesactive = false;

	/**
	 * Extensions d'éditeur, dans **le tableau** passé à `registerEditorExtension` : Obsidian lit ce
	 * tableau à chaque (re)création d'éditeur ; pour changer de réglages, on le modifie en place (ne
	 * pas réenregistrer : un second appel ajouterait une seconde extension) puis on appelle
	 * `workspace.updateOptions()`, qui reconstruit les éditeurs ouverts (documentation d'Obsidian).
	 */
	private readonly extensionsEditeur: Extension[] = [];

	async onload(): Promise<void> {
		await this.loadSettings();
		// Avant tout : deux menus qui s'ouvrent sur « / » se disputent le clavier (voir `appliquerMenuNatif`).
		this.appliquerMenuNatif();
		appliquerStylesGlobaux(this.settings.stylesGlobaux);
		appliquerPanneauProprietes(this.settings.panneauProprietesReplie);
		this.addSettingTab(new NotionFlowSettingTab(this.app, this));
		await this.brancherModeles();
		this.enregistrerCommandes();
		this.chargementExtensions();
	}

	/** Le module natif ne doit pas rester désactivé si Notion Flow est déchargé. */
	onunload(): void {
		this.rendreMenuNatif();
	}

	/**
	 * Coexistence avec le module principal « Commandes slash » d'Obsidian, activé par défaut.
	 *
	 * Le conflit n'existe que si le menu de Notion Flow s'ouvre sur « / » (son déclencheur par
	 * défaut) : les deux menus apparaissent alors au même caret et la suggestion d'Obsidian installe
	 * une portée de touches qui capte Entrée, les flèches et Échap avant CodeMirror (constaté sur un
	 * coffre réel le 2026-12-08 : notre popover restait affichée mais Entrée exécutait une commande
	 * d'Obsidian). La refermer à chaque frappe ne tient pas — elle se rouvre — d'où la désactivation
	 * du module tant que notre menu tient « / ». Une notice le dit, et le module est rendu au
	 * déchargement (ou quand le réglage choisit un autre caractère).
	 */
	private appliquerMenuNatif(): void {
		if (this.settings.caractereMenu !== "/") {
			this.rendreMenuNatif();
			return;
		}
		if (desactiverMenuNatif(this.app)) {
			this.menuNatifDesactive = true;
			new Notice(t("compat.menuNatif.desactive"), 12000);
		}
	}

	/** Rend le module natif **seulement** si c'est nous qui l'avions désactivé ; l'échec se dit. */
	private rendreMenuNatif(): void {
		if (!this.menuNatifDesactive) return;
		this.menuNatifDesactive = false;
		if (!reactiverMenuNatif(this.app)) new Notice(t("compat.menuNatif.reactivationEchouee"), 12000);
	}

	/**
	 * Les commandes de la bibliothèque d'images (tâche 17) : la modal reçoit son **mode** fixé par
	 * la commande (pas de geste ambigu — le titre de la modal nomme ce que fera le choix) et le
	 * dossier réglé. L'exécution proprement dite (gardes, écriture) vit dans `picker.ts`/`index.ts`,
	 * testée sans Obsidian ; ici ne reste que le câblage.
	 */
	private enregistrerCommandes(): void {
		const ouvrir = (mode: ModeBibliotheque): void => {
			const action = (image: ImageInfo): void => {
				if (mode === "inserer") void insererIllustration(this.app, image.chemin);
				else void definirBanniereNoteActive(this.app, image.chemin);
			};
			new ModalBibliotheque(this.app, { dossier: this.settings.dossierBibliotheque, mode, onChoix: action }).open();
		};
		this.addCommand({ id: "bibliotheque-inserer-illustration", name: t("commande.bibliotheque.inserer"), callback: () => ouvrir("inserer") });
		this.addCommand({ id: "bibliotheque-banniere", name: t("commande.bibliotheque.banniere"), callback: () => ouvrir("banniere") });
		this.addCommand({
			id: "import-notion",
			name: t("commande.importNotion"),
			callback: () => void ouvrirImportNotion(this.app, this.settings.jetonNotion, this.settings.dossierImportNotion),
		});
		this.enregistrerMenuPage();
	}

	/**
	 * Menu de la page (v1.x) : la palette cherchable du menu « … » de page de Notion, sur la note
	 * active — ouverte par commande (raccordable dans Obsidian) et par l'icône de ruban.
	 */
	private enregistrerMenuPage(): void {
		this.addCommand({ id: "menu-page", name: t("commande.menuPage"), callback: () => ouvrirMenuPage(this.app) });
		this.addRibbonIcon("more-horizontal", t("commande.menuPage"), () => ouvrirMenuPage(this.app));
	}

	/**
	 * Modèles automatiques (tâche 14) : le hook de création est posé une fois (il lit les
	 * réglages courants et les réglages de Templater à chaque événement, un changement de
	 * réglage ne rebranche rien) ; la coexistence Templater est vérifiée au chargement —
	 * les règles en chevauchement sont désactivées avec une `Notice`. Attendu par `onload`
	 * (jamais un rejet non géré) et déterministe dans les tests.
	 */
	private async brancherModeles(): Promise<void> {
		brancherModelesAuto(this);
		await desactiverReglesTemplater(this);
	}

	/**
	 * Point d'accroche des tâches suivantes : c'est ici que s'enregistrent les
	 * extensions CodeMirror et les processeurs de blocs.
	 */
	chargementExtensions(): void {
		this.enregistrerBlocsStyles();
		this.enregistrerPostProcesseurs();
		this.enregistrerExtensions();
	}

	/** Recrée les extensions d'éditeur dans le tableau enregistré, puis reconstruit les éditeurs ouverts. */
	private reconfigurerEditeur(): void {
		this.extensionsEditeur.splice(0, this.extensionsEditeur.length, ...this.extensionsCourantes());
		this.app.workspace.updateOptions();
	}

	/** Un réglage du menu change : le menu et les poignées (qui lisent son déclencheur) sont recréés. */
	reconfigurerMenuSlash(): void {
		// Le déclencheur a pu changer : la coexistence avec le module natif suit (voir `appliquerMenuNatif`).
		this.appliquerMenuNatif();
		this.reconfigurerEditeur();
	}

	/** Un réglage des poignées change : le menu est recréé aussi, le tableau reste unique. */
	reconfigurerPoignees(): void {
		this.reconfigurerEditeur();
	}

	/** Un réglage de la toolbar change : le tableau est recréé comme pour les autres. */
	reconfigurerToolbar(): void {
		this.reconfigurerEditeur();
	}

	/** Les extensions d'éditeur pour les réglages courants. */
	private extensionsCourantes(): Extension[] {
		return [this.extensionMenu(), this.extensionPoignees(), this.extensionToolbar(), creerExtensionCouleurs(), creerExtensionListes()];
	}

	/** L'extension du menu pour les réglages courants (déclencheur, indication sur la ligne vide). */
	private extensionMenu(): Extension {
		return creerExtensionMenuSlash({
			declencheur: this.settings.caractereMenu,
			placeholder: this.settings.placeholderMenu,
		});
	}

	/** L'extension des poignées pour les réglages courants. */
	private extensionPoignees(): Extension {
		return creerExtensionPoignees({ activees: this.settings.poigneesActivees });
	}

	/** L'extension de la toolbar de sélection pour les réglages courants. */
	private extensionToolbar(): Extension {
		return creerExtensionToolbar({ activees: this.settings.toolbarSelection });
	}

	/**
	 * La lecture des couleurs de bloc (`%%couleur: x%%`, tâche 13) : Obsidian masque nativement les
	 * commentaires, la couleur se relit donc depuis le texte brut de la section. Pas de conflit
	 * possible (contrairement aux langages de bloc) : `registerMarkdownPostProcessor` est un
	 * enregistrement simple, sans garde.
	 */
	private enregistrerPostProcesseurs(): void {
		this.registerMarkdownPostProcessor(creerPostProcesseurCouleurs());
		this.registerMarkdownPostProcessor(creerPostProcesseurPuces());
	}

	private enregistrerExtensions(): void {
		this.extensionsEditeur.push(...this.extensionsCourantes());
		this.registerEditorExtension(this.extensionsEditeur);
		this.app.workspace.updateOptions();
	}

	/**
	 * Un processeur par langage de bloc de code (```button, ```card…) : lecture de la source
	 * du fence → validation → élément DOM. `rendreBloc` ne lève jamais, une config invalide
	 * s'affiche comme un bloc d'erreur dans la note.
	 *
	 * Chaque bloc reçoit un `MarkdownRenderChild` rattaché au rendu (`ctx.addChild`) : Obsidian le
	 * décharge quand le bloc disparaît (note fermée, section re-rendue), ce qui retire les écouteurs
	 * de la liaison aux données (progress, rating). Le même gestionnaire sert en lecture et en live
	 * preview : Obsidian rend lui-même nos blocs en widget (route native, voir le compte rendu du
	 * spike), il n'y a aucune extension CodeMirror à nous.
	 *
	 * **Langage déjà pris par un autre plugin** (ex. Buttons : ```button). `registerMarkdownCodeBlockProcessor`
	 * enregistre d'abord le post-processeur de **lecture**, puis le langage du live preview, et lève
	 * « already registered » à cette seconde étape : le post-processeur de lecture reste alors
	 * enregistré, sans nettoyage possible jusqu'au redémarrage d'Obsidian, et rappellerait notre
	 * gestionnaire. D'où la garde `actif` : sur conflit, le gestionnaire déjà passé à Obsidian sort
	 * sans rien rendre, une `Notice` nomme le langage, et les autres langages continuent. Sans ce
	 * `try/catch`, un seul conflit ferait échouer le chargement de tout le plugin.
	 *
	 * Le conflit est **symétrique** et dépend de l'ordre de chargement des plugins : si l'autre
	 * plugin charge après nous, c'est lui qui échoue (et qui fuit de la même façon). Nous ne pouvons
	 * pas le détecter de ce côté-là (voir le README, « Compatibilité »).
	 */
	private enregistrerBlocsStyles(): void {
		for (const type of TYPES_BLOC) {
			let actif = true;
			try {
				this.registerMarkdownCodeBlockProcessor(type, (source, el, ctx) => {
					if (!actif) return;
					const cycle = new MarkdownRenderChild(el);
					ctx.addChild(cycle);
					rendreBloc(type, source, el, { app: this.app, plugin: this, sourcePath: ctx.sourcePath }, cycle);
				});
			} catch (erreur) {
				// Quelle que soit la cause, la garde est coupée (le post-processeur de lecture est déjà
				// enregistré, voir ci-dessus). Seul le message dépend de la cause : « already registered »
				// est le conflit avec un autre plugin ; toute autre erreur est dite telle quelle.
				actif = false;
				const texte = String(erreur);
				if (/already registered/i.test(texte)) {
					new Notice(t("bloc.conflitLangage", { langage: type }), 15000);
				} else {
					const detail = texte.length > 200 ? `${texte.slice(0, 200)}…` : texte;
					new Notice(t("bloc.enregistrementImpossible", { langage: type, detail }), 15000);
				}
			}
		}
	}

	async loadSettings(): Promise<void> {
		const enregistres: unknown = await this.loadData();
		const partiels = typeof enregistres === "object" && enregistres !== null ? enregistres : {};
		this.settings = { ...DEFAULT_SETTINGS, ...partiels };
		// Un caractère de menu invalide (ancienne version, data.json édité à la main) : repli sur le défaut.
		this.settings.caractereMenu = caractereMenuCorrige(this.settings.caractereMenu);
		// Règles de modèles assainies (data.json édité à la main) : une liste malformée ne casse rien.
		this.settings.modelesAutoActives = this.settings.modelesAutoActives === true;
		this.settings.modelesAuto = reglesCorrigees(this.settings.modelesAuto);
		// Styles globaux assainis (tâche 15) : une couleur hors palette retombe sur l'héritage.
		this.settings.stylesGlobaux = stylesCorrigees(this.settings.stylesGlobaux);
		// Dossier de bibliothèque assaini (tâche 17) : slashes finaux retirés, non-chaîne → défaut.
		this.settings.dossierBibliotheque = dossierBibliothequeCorrige(this.settings.dossierBibliotheque);
		// Jeton d'intégration et dossier d'import assainis (import v2) : espaces aux bords,
		// non-chaîne → valeurs par défaut.
		this.settings.jetonNotion = jetonCorrige(this.settings.jetonNotion);
		this.settings.dossierImportNotion = dossierImportCorrige(this.settings.dossierImportNotion);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
