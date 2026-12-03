/**
 * Mock du module `obsidian` pour vitest (alias déclaré dans `vitest.config.ts`).
 *
 * Le vrai module ne se charge que dans Obsidian. Ce mock reproduit son contrat
 * (`node_modules/obsidian/obsidian.d.ts`) pour la seule partie que des tests
 * exercent : l'étendre quand un nouveau test en a besoin, en gardant les
 * signatures réelles. Les types restent ceux du vrai module — `tsc` ne voit
 * jamais ce fichier à sa place — donc une divergence n'apparaîtrait qu'à
 * l'exécution des tests.
 */
import type { Extension } from "@codemirror/state";
import type {
	App,
	Editor,
	MarkdownViewModeType,
	TFile,
	MarkdownPostProcessor,
	MarkdownPostProcessorContext,
	Plugin as PluginReel,
	PluginManifest,
	PluginSettingTab as PluginSettingTabReel,
} from "obsidian";

export class Component {
	onload(): void {}
	onunload(): void {}
}

/** Ce que le mock a retenu des enregistrements demandés par un plugin. */
export interface EnregistrementsPlugin {
	/** Extensions CodeMirror passées à `registerEditorExtension`. */
	extensions: Extension[];
	/** Onglets passés à `addSettingTab`. */
	onglets: PluginSettingTabReel[];
	/** Processeurs passés à `registerMarkdownCodeBlockProcessor`. */
	processeursBlocs: ProcesseurBlocEnregistre[];
}

/** Gestionnaire d'un bloc de code, tel que le reçoit `registerMarkdownCodeBlockProcessor`. */
export interface ProcesseurBlocEnregistre {
	langage: string;
	gestionnaire: (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<unknown> | void;
	ordre: number | undefined;
}

/** À lire avec {@link enregistrements}. */
const enregistrements = new WeakMap<object, EnregistrementsPlugin>();

/** Rend visibles les enregistrements reçus par un plugin chargé avec ce mock. */
export function enregistrementsDe(plugin: object): EnregistrementsPlugin {
	const trouves = enregistrements.get(plugin);
	if (!trouves) throw new Error("Ce plugin n'a pas été créé par le mock d'`obsidian`.");
	return trouves;
}

/**
 * Réplique de `MarkdownView` : seulement ce que lisent les actions (`file`, `editor`, `getMode()`).
 * Le vrai constructeur prend un `WorkspaceLeaf` ; ici on construit par {@link creerVueMarkdown}.
 * `getActiveViewOfType(MarkdownView)` des faux `workspace` de test s'appuie sur `instanceof`.
 */
export class MarkdownView extends Component {
	file: TFile | null = null;
	editor!: Editor;
	private mode: MarkdownViewModeType = "source";

	getMode(): MarkdownViewModeType {
		return this.mode;
	}

	/** Réservé à {@link creerVueMarkdown}. */
	fixerMode(mode: MarkdownViewModeType): void {
		this.mode = mode;
	}
}

/** Vue Markdown de test : fichier (par chemin), mode (`source` = édition, `preview` = lecture) et éditeur. */
export function creerVueMarkdown(options: { chemin: string | null; mode: MarkdownViewModeType; editeur: Editor }): MarkdownView {
	const vue = new MarkdownView();
	vue.file = options.chemin === null ? null : ({ path: options.chemin } as TFile);
	vue.editor = options.editeur;
	vue.fixerMode(options.mode);
	return vue;
}

/**
 * Réplique de `Notice` : au lieu d'afficher, retient chaque message dans {@link notices}
 * (le test relit ce qui aurait été montré à l'utilisateur). Signature fidèle :
 * `new Notice(message, duration?)`.
 */
export class Notice {
	readonly message: string | DocumentFragment;
	readonly duration: number | undefined;

	constructor(message: string | DocumentFragment, duration?: number) {
		this.message = message;
		this.duration = duration;
		notices.push(this);
	}

	setMessage(_message: string | DocumentFragment): this {
		return this;
	}

	hide(): void {}
}

/** Notices créées depuis le dernier {@link viderNotices}, dans l'ordre. */
export const notices: Notice[] = [];

/** Textes des notices créées, pour les assertions. */
export function messagesNotices(): string[] {
	return notices.map((n) => (typeof n.message === "string" ? n.message : (n.message.textContent ?? "")));
}

export function viderNotices(): void {
	notices.length = 0;
}

export class Plugin extends Component {
	app: App;
	manifest: PluginManifest;

	/** Contenu simulé du `data.json` du plugin : du JSON, comme sur disque. */
	private data: string | null = null;

	constructor(app: App, manifest: PluginManifest) {
		super();
		this.app = app;
		this.manifest = manifest;
		enregistrements.set(this, { extensions: [], onglets: [], processeursBlocs: [] });
	}

	addSettingTab(onglet: PluginSettingTabReel): void {
		enregistrementsDe(this).onglets.push(onglet);
	}

	registerEditorExtension(extension: Extension): void {
		enregistrementsDe(this).extensions.push(extension);
	}

	registerMarkdownCodeBlockProcessor(
		langage: string,
		gestionnaire: ProcesseurBlocEnregistre["gestionnaire"],
		sortOrder?: number,
	): MarkdownPostProcessor {
		enregistrementsDe(this).processeursBlocs.push({ langage, gestionnaire, ordre: sortOrder });
		const processeur: MarkdownPostProcessor = () => {};
		if (sortOrder !== undefined) processeur.sortOrder = sortOrder;
		return processeur;
	}

	async loadData(): Promise<unknown> {
		return this.data === null ? null : JSON.parse(this.data);
	}

	async saveData(data: unknown): Promise<void> {
		this.data = JSON.stringify(data);
	}
}

export abstract class PluginSettingTab {
	app: App;
	plugin: PluginReel;
	private conteneur?: HTMLElement;

	constructor(app: App, plugin: PluginReel) {
		this.app = app;
		this.plugin = plugin;
	}

	/** Chez Obsidian, l'hôte fournit ce conteneur avant d'appeler `display()`. */
	get containerEl(): HTMLElement {
		if (!this.conteneur) {
			const div = document.createElement("div");
			// `empty()` est une extension d'Obsidian au prototype des éléments.
			Object.assign(div, { empty: () => div.replaceChildren() });
			this.conteneur = div;
		}
		return this.conteneur;
	}

	set containerEl(conteneur: HTMLElement) {
		this.conteneur = conteneur;
	}
}

/** Application minimale, à enrichir quand du code testé lit `app`. */
export function creerApp(): App {
	return {} as App;
}

/** Commande enregistrée par `Setting.addText` / `addToggle`, relue par les tests. */
export interface ControleReglage {
	valeur: string | boolean;
	/** Simule une saisie ou un clic de l'utilisateur. */
	declencher(valeur: string | boolean): Promise<void>;
}

/** Contrôles créés par `Setting`, dans l'ordre d'affichage, par conteneur. */
export const controlesReglages = new WeakMap<HTMLElement, ControleReglage[]>();

/** Réplique minimale de `Setting` : API chaînée, sans rendu. */
export class Setting {
	private readonly conteneur: HTMLElement;
	nom = "";
	description = "";
	titre = false;

	constructor(conteneur: HTMLElement) {
		this.conteneur = conteneur;
	}

	setName(nom: string): this {
		this.nom = nom;
		return this;
	}

	setDesc(description: string): this {
		this.description = description;
		return this;
	}

	setHeading(): this {
		this.titre = true;
		return this;
	}

	private ajouter(valeur: string | boolean, surChangement: { rappel?: (v: never) => unknown }): void {
		const liste = controlesReglages.get(this.conteneur) ?? [];
		const controle: ControleReglage = {
			valeur,
			declencher: async (nouvelle) => {
				controle.valeur = nouvelle;
				await (surChangement.rappel as ((v: string | boolean) => unknown) | undefined)?.(nouvelle);
			},
		};
		liste.push(controle);
		controlesReglages.set(this.conteneur, liste);
	}

	addText(construire: (texte: TexteMock) => unknown): this {
		const rappels: { rappel?: (v: never) => unknown } = {};
		const texte: TexteMock = {
			setValue: (valeur) => {
				this.ajouter(valeur, rappels);
				return texte;
			},
			onChange: (rappel) => {
				rappels.rappel = rappel as (v: never) => unknown;
				return texte;
			},
		};
		construire(texte);
		return this;
	}

	addToggle(construire: (interrupteur: InterrupteurMock) => unknown): this {
		const rappels: { rappel?: (v: never) => unknown } = {};
		const interrupteur: InterrupteurMock = {
			setValue: (valeur) => {
				this.ajouter(valeur, rappels);
				return interrupteur;
			},
			onChange: (rappel) => {
				rappels.rappel = rappel as (v: never) => unknown;
				return interrupteur;
			},
		};
		construire(interrupteur);
		return this;
	}
}

export interface TexteMock {
	setValue(valeur: string): TexteMock;
	onChange(rappel: (valeur: string) => unknown): TexteMock;
}

export interface InterrupteurMock {
	setValue(valeur: boolean): InterrupteurMock;
	onChange(rappel: (valeur: boolean) => unknown): InterrupteurMock;
}
