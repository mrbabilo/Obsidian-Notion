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
	Command,
	Component as ComposantReel,
	Editor,
	EventRef,
	MarkdownViewModeType,
	MenuPositionDef,
	TFile,
	MarkdownPostProcessor,
	MarkdownPostProcessorContext,
	Plugin as PluginReel,
	PluginManifest,
	PluginSettingTab as PluginSettingTabReel,
} from "obsidian";

/**
 * Réplique du cycle de vie de `Component` : `load()` charge puis charge les enfants ajoutés,
 * `unload()` décharge les enfants, exécute les nettoyages enregistrés (`register`, `registerEvent`)
 * puis appelle `onunload()`. Un composant déchargé ne se décharge pas deux fois.
 */
export class Component {
	private charge = false;
	private enfants: Component[] = [];
	private nettoyages: (() => unknown)[] = [];

	load(): void {
		if (this.charge) return;
		this.charge = true;
		this.onload();
		for (const enfant of this.enfants) enfant.load();
	}

	unload(): void {
		if (!this.charge) return;
		this.charge = false;
		for (const enfant of this.enfants.splice(0)) enfant.unload();
		for (const nettoyage of this.nettoyages.splice(0)) nettoyage();
		this.onunload();
	}

	onload(): void {}
	onunload(): void {}

	addChild<T extends Component>(composant: T): T {
		this.enfants.push(composant);
		if (this.charge) composant.load();
		return composant;
	}

	removeChild<T extends Component>(composant: T): T {
		const rang = this.enfants.indexOf(composant);
		if (rang >= 0) this.enfants.splice(rang, 1);
		composant.unload();
		return composant;
	}

	register(rappel: () => unknown): void {
		this.nettoyages.push(rappel);
	}

	/** Écouteur DOM retiré au déchargement (signature réduite à l'usage : élément, type, rappel). */
	registerDomEvent(el: HTMLElement | Window | Document, type: string, callback: (evenement: never) => unknown, options?: boolean | AddEventListenerOptions): void {
		el.addEventListener(type, callback as EventListener, options);
		this.register(() => el.removeEventListener(type, callback as EventListener, options));
	}

	/** Minuterie arrêtée au déchargement ; renvoie l'identifiant, comme le vrai. */
	registerInterval(id: number): number {
		this.register(() => window.clearInterval(id));
		return id;
	}

	/** Comme le vrai : le désabonnement passe par `eventRef.e.offref(eventRef)`. */
	registerEvent(eventRef: EventRef): void {
		this.register(() => (eventRef as unknown as ReferenceEvenement).e.offref(eventRef));
	}
}

/**
 * Composant de test chargé, typé comme le vrai `Component` (les membres privés du mock en font un
 * type nominalement distinct : ce cast évite d'en fuir dans les signatures du code testé).
 */
export function creerCycle(): ComposantReel {
	const cycle = new Component();
	cycle.load();
	return cycle as unknown as ComposantReel;
}

/** Forme interne (non typée par l'API publique) d'une `EventRef` : l'émetteur et le rappel. */
interface ReferenceEvenement {
	e: Events;
	name: string;
	fn: (...args: never[]) => unknown;
}

/** Réplique de `Events` : `on` / `offref` / `trigger`, synchrones. */
export class Events {
	private abonnes: ReferenceEvenement[] = [];

	on(name: string, callback: (...data: never[]) => unknown): EventRef {
		const reference: ReferenceEvenement = { e: this, name, fn: callback };
		this.abonnes.push(reference);
		return reference as unknown as EventRef;
	}

	off(name: string, callback: (...data: never[]) => unknown): void {
		this.abonnes = this.abonnes.filter((a) => !(a.name === name && a.fn === callback));
	}

	offref(eventRef: EventRef): void {
		this.abonnes = this.abonnes.filter((a) => a !== (eventRef as unknown as ReferenceEvenement));
	}

	trigger(name: string, ...data: unknown[]): void {
		for (const abonne of [...this.abonnes]) {
			if (abonne.name === name) (abonne.fn as (...args: unknown[]) => unknown)(...data);
		}
	}

	/** Nombre d'abonnés (hors API réelle) : pour vérifier l'absence de fuite d'écouteurs. */
	nombreAbonnes(name?: string): number {
		return this.abonnes.filter((a) => name === undefined || a.name === name).length;
	}
}

/** Réplique de `MenuItem` : les setters de l'API chaînée retiennent la valeur, `onClick` le rappel. */
export class MenuItem {
	titre = "";
	icone: string | null = null;
	section = "";
	coche: boolean | null = null;
	desactive = false;
	avertissement = false;
	etiquette = false;
	rappel: ((evenement: MouseEvent | KeyboardEvent) => unknown) | null = null;

	setTitle(titre: string | DocumentFragment): this {
		this.titre = typeof titre === "string" ? titre : (titre.textContent ?? "");
		return this;
	}

	setIcon(icone: string | null): this {
		this.icone = icone;
		return this;
	}

	setChecked(coche: boolean | null): this {
		this.coche = coche;
		return this;
	}

	setDisabled(desactive: boolean): this {
		this.desactive = desactive;
		return this;
	}

	setWarning(avertissement: boolean): this {
		this.avertissement = avertissement;
		return this;
	}

	setIsLabel(etiquette: boolean): this {
		this.etiquette = etiquette;
		return this;
	}

	onClick(rappel: (evenement: MouseEvent | KeyboardEvent) => unknown): this {
		this.rappel = rappel;
		return this;
	}

	setSection(section: string): this {
		this.section = section;
		return this;
	}

	/** Hors API réelle : simule le clic de l'utilisateur sur l'item. */
	cliquer(evenement: MouseEvent | KeyboardEvent = new MouseEvent("click")): void {
		this.rappel?.(evenement);
	}
}

/**
 * Réplique de `Menu` : elle retient les items (au lieu de les afficher) pour que les tests relisent
 * ce que le code a construit et déclenchent un item. `showAtPosition` note le document reçu (popout).
 */
export class Menu extends Component {
	readonly items: MenuItem[] = [];
	separateurs = 0;
	visible = false;
	position: MenuPositionDef | null = null;
	document: Document | null = null;
	evenement: MouseEvent | null = null;
	private cache: (() => unknown) | null = null;

	constructor() {
		super();
		menus.push(this);
	}

	setNoIcon(): this {
		return this;
	}

	setUseNativeMenu(): this {
		return this;
	}

	addItem(construire: (item: MenuItem) => unknown): this {
		const item = new MenuItem();
		construire(item);
		this.items.push(item);
		return this;
	}

	addSeparator(): this {
		this.separateurs++;
		return this;
	}

	setParentElement(): this {
		return this;
	}

	showAtMouseEvent(evenement: MouseEvent): this {
		this.evenement = evenement;
		this.visible = true;
		return this;
	}

	showAtPosition(position: MenuPositionDef, doc?: Document): this {
		this.position = position;
		this.document = doc ?? null;
		this.visible = true;
		return this;
	}

	hide(): this {
		this.visible = false;
		this.cache?.();
		return this;
	}

	onHide(rappel: () => unknown): void {
		this.cache = rappel;
	}

	onHistoryBack(): void {}
}

/** Menus construits depuis le chargement du module, dans l'ordre (le test lit le dernier). */
export const menus: Menu[] = [];

/** Vide le registre des menus entre deux tests. */
export function viderMenus(): void {
	menus.length = 0;
}

/** Réplique de `MarkdownRenderChild` : un composant rattaché à un élément. */
export class MarkdownRenderChild extends Component {
	containerEl: HTMLElement;

	constructor(containerEl: HTMLElement) {
		super();
		this.containerEl = containerEl;
	}
}

/** Commande enregistrée par `addCommand`, relue par les tests (forme utilisée par le plugin). */
export interface CommandeEnregistree {
	id: string;
	name: string;
	callback?: () => unknown;
}

/** Ce que le mock a retenu des enregistrements demandés par un plugin. */
export interface EnregistrementsPlugin {
	/** Extensions CodeMirror passées à `registerEditorExtension`. */
	extensions: Extension[];
	/** Onglets passés à `addSettingTab`. */
	onglets: PluginSettingTabReel[];
	/** Processeurs passés à `registerMarkdownCodeBlockProcessor` (y compris ceux dont l'enregistrement a été refusé). */
	processeursBlocs: ProcesseurBlocEnregistre[];
	/**
	 * Langages déjà pris par un autre plugin : `registerMarkdownCodeBlockProcessor` lève alors comme
	 * Obsidian (« already registered »), **après** avoir retenu le gestionnaire — le vrai a déjà
	 * enregistré son post-processeur de lecture à ce moment et ne le retire jamais (`refuse: true`).
	 */
	langagesPris: Set<string>;
	/** Langages dont l'enregistrement lève une autre erreur que « already registered » (valeur : son message). */
	erreursAutres: Map<string, string>;
	/** Processeurs de lecture passés à `registerMarkdownPostProcessor` (aucun conflit possible). */
	postProcesseurs: MarkdownPostProcessor[];
	/** Commandes passées à `addCommand`, dans l'ordre (tâche 17). */
	commandes: CommandeEnregistree[];
	/** Icônes de ruban posées par `addRibbonIcon`, dans l'ordre (menu de la page). */
	rubans: RubanEnregistre[];
}

/** Icône de ruban enregistrée par `addRibbonIcon`, relue par les tests. */
export interface RubanEnregistre {
	icone: string;
	titre: string;
	rappel: () => unknown;
}

/** Gestionnaire d'un bloc de code, tel que le reçoit `registerMarkdownCodeBlockProcessor`. */
export interface ProcesseurBlocEnregistre {
	langage: string;
	gestionnaire: (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<unknown> | void;
	ordre: number | undefined;
	/** Vrai si le langage était déjà pris : l'appel a levé, mais le gestionnaire reste « en lecture ». */
	refuse: boolean;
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

/**
 * Réplique de `setIcon` : au lieu de dessiner le vrai chemin SVG, pose un `<svg class="svg-icon">`
 * portant l'identifiant de l'icône (`data-icon`) — le test relit ce que le code a demandé. Comme le
 * vrai, le contenu précédent est remplacé et le SVG est créé dans le **document de l'élément reçu**
 * (fenêtre popout comprise). Signature fidèle : `setIcon(parent, iconId)`.
 */
export function setIcon(parent: HTMLElement, iconId: string): void {
	const svg = parent.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.classList.add("svg-icon");
	svg.setAttribute("data-icon", iconId);
	parent.replaceChildren(svg);
}

/**
 * Réplique de `Modal` : le vrai fournit `modalEl` / `titleEl` / `contentEl` avant `open()`, qui
 * appelle `onOpen()`. Les éléments portent les extensions d'Obsidian au prototype des éléments que
 * le code testé utilise (`setText`, `addClass`). Les tests relisent le DOM de `contentEl`
 * (tâche 17 : grille de la bibliothèque d'images).
 */
function etendreElement(el: HTMLElement): HTMLElement {
	return Object.assign(el, {
		setText(texte: string): HTMLElement {
			el.textContent = texte;
			return el;
		},
		addClass(...classes: string[]): HTMLElement {
			el.classList.add(...classes);
			return el;
		},
	});
}

export class Modal {
	app: App;
	modalEl: HTMLElement;
	titleEl: HTMLElement;
	contentEl: HTMLElement;
	ouvert = false;

	constructor(app: App) {
		this.app = app;
		this.modalEl = etendreElement(document.createElement("div"));
		this.titleEl = etendreElement(document.createElement("div"));
		this.contentEl = etendreElement(document.createElement("div"));
		this.modalEl.append(this.titleEl, this.contentEl);
	}

	/** Chez Obsidian, la modal ouverte est dans le document (le focus y fonctionne) ; fermée, elle en sort. */
	open(): void {
		if (this.ouvert) return;
		this.ouvert = true;
		document.body.append(this.modalEl);
		this.onOpen();
	}

	close(): void {
		if (!this.ouvert) return;
		this.ouvert = false;
		this.modalEl.remove();
		this.onClose();
	}

	onOpen(): void {}
	onClose(): void {}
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
		enregistrements.set(this, { extensions: [], onglets: [], processeursBlocs: [], langagesPris: new Set(), erreursAutres: new Map(), postProcesseurs: [], commandes: [], rubans: [] });
	}

	addSettingTab(onglet: PluginSettingTabReel): void {
		enregistrementsDe(this).onglets.push(onglet);
	}

	addCommand(commande: Command): Command {
		const { id, name, callback } = commande;
		enregistrementsDe(this).commandes.push({ id, name, callback });
		return commande;
	}

	/** Comme le vrai : l'icône est posée dans le ruban et retirée avec le plugin. */
	addRibbonIcon(icone: string, titre: string, rappel: () => unknown): void {
		enregistrementsDe(this).rubans.push({ icone, titre, rappel });
	}

	registerEditorExtension(extension: Extension): void {
		enregistrementsDe(this).extensions.push(extension);
	}

	registerMarkdownPostProcessor(processeur: MarkdownPostProcessor): MarkdownPostProcessor {
		enregistrementsDe(this).postProcesseurs.push(processeur);
		return processeur;
	}

	registerMarkdownCodeBlockProcessor(
		langage: string,
		gestionnaire: ProcesseurBlocEnregistre["gestionnaire"],
		sortOrder?: number,
	): MarkdownPostProcessor {
		const enregistre = enregistrementsDe(this);
		const refuse = enregistre.langagesPris.has(langage);
		enregistre.processeursBlocs.push({ langage, gestionnaire, ordre: sortOrder, refuse });
		if (refuse) throw new Error(`Code block post processor for language "${langage}" is already registered`);
		const autre = enregistre.erreursAutres.get(langage);
		if (autre !== undefined) {
			enregistre.processeursBlocs[enregistre.processeursBlocs.length - 1]!.refuse = true;
			throw new Error(autre);
		}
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
			// `empty()` est une extension d'Obsidian au prototype des éléments ; un re-rendu
			// (`display()`) reconstruit les contrôles : la liste du conteneur repart de zéro.
			Object.assign(div, {
				empty: () => {
					div.replaceChildren();
					controlesReglages.delete(div);
				},
			});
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
	// `workspace.updateOptions` est appelé par le plugin quand son tableau d'extensions CM6 change
	// (tâche 8b) ; `vault.on`/`workspace.onLayoutReady` portent le branchement des modèles
	// automatiques (tâche 14). Le contrat réel du mock s'étend au fur et à mesure.
	return {
		vault: new Events(),
		workspace: Object.assign(new Events(), { updateOptions: () => {}, onLayoutReady: () => {} }),
	} as unknown as App;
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
			setPlaceholder: () => texte,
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

	addDropdown(construire: (menu: MenuMock) => unknown): this {
		const rappels: { rappel?: (v: never) => unknown } = {};
		const menu: MenuMock = {
			addOption: () => menu,
			setValue: (valeur) => {
				this.ajouter(valeur, rappels);
				return menu;
			},
			onChange: (rappel) => {
				rappels.rappel = rappel as (v: never) => unknown;
				return menu;
			},
		};
		construire(menu);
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

	/** Comme le vrai : un bouton secondaire construit par callback, noté comme un contrôle déclenchable. */
	addExtraButton(construire: (composant: BoutonSecondaireMock) => unknown): this {
		const rappels: { clic?: () => unknown } = {};
		const composant: BoutonSecondaireMock = {
			setIcon: () => composant,
			setTooltip: () => composant,
			onClick: (rappel) => {
				rappels.clic = rappel;
				return composant;
			},
		};
		construire(composant);
		const liste = controlesReglages.get(this.conteneur) ?? [];
		const controle: ControleReglage = {
			valeur: "",
			declencher: async () => {
				rappels.clic?.();
			},
		};
		liste.push(controle);
		controlesReglages.set(this.conteneur, liste);
		return this;
	}
}

/** Réplique minimale d'`ExtraButtonComponent` : API chaînée, le clic est retenu. */
export interface BoutonSecondaireMock {
	setIcon(icone: string): BoutonSecondaireMock;
	setTooltip(infoBulle: string): BoutonSecondaireMock;
	onClick(rappel: () => unknown): BoutonSecondaireMock;
}

export interface TexteMock {
	setPlaceholder(texte: string): TexteMock;
	setValue(valeur: string): TexteMock;
	onChange(rappel: (valeur: string) => unknown): TexteMock;
}

export interface InterrupteurMock {
	setValue(valeur: boolean): InterrupteurMock;
	onChange(rappel: (valeur: boolean) => unknown): InterrupteurMock;
}

/** Réplique minimale d'un menu déroulant (`DropdownComponent`, tâche 15). */
export interface MenuMock {
	addOption(valeur: string, affichage: string): MenuMock;
	setValue(valeur: string): MenuMock;
	onChange(rappel: (valeur: string) => unknown): MenuMock;
}
