import { EditorState, type Compartment, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach } from "vitest";
import { CHAMP_MENU, creerExtensionMenuSlash, type ReglagesMenuSlash } from "../../../src/slash/extension";
import { etatObsidian, etatObsidianVivant, type LigneSpec } from "../../arbre/arbre-obsidian";

/*
 * Un vrai `EditorView` de CodeMirror sous jsdom, muni de l'extension du menu slash. Pas de mock écrit
 * à la main : `dispatch`, les plugins de vue, les écouteurs du DOM, la boucle de mesure sont ceux du
 * paquet (déjà en devDependencies). Seule la mise en page manque à jsdom — `coordsAtPos` y lève
 * (pas de `getClientRects`), les tests le remplacent sur l'instance ({@link fixerCoords}).
 */

const editeurs: EditorView[] = [];
afterEach(() => {
	for (const vue of editeurs.splice(0)) vue.destroy();
});

export interface OptionsEditeur {
	reglages?: Partial<ReglagesMenuSlash>;
	extensions?: Extension;
	/** Élément hôte dans un autre document (fenêtre popout) ; par défaut le corps du document global. */
	parent?: HTMLElement;
	/** Range l'extension dans ce compartiment, pour la reconfigurer ensuite (comme `workspace.updateOptions`). */
	compartiment?: Compartment;
}

/** Crée un éditeur (arbre vivant si `doc` est une chaîne, aux classes épinglées si ce sont des lignes), le caret en fin de document. */
export function creerEditeur(doc: string | readonly LigneSpec[], options: OptionsEditeur = {}): EditorView {
	const extension = creerExtensionMenuSlash({ declencheur: "/", placeholder: true, ...options.reglages });
	const extensionDuMenu = options.compartiment?.of(extension) ?? extension;
	const etat = typeof doc === "string" ? etatObsidianVivant(doc, [extensionDuMenu, options.extensions ?? []]) : etatObsidian(doc, [extensionDuMenu, options.extensions ?? []]);
	const parent = options.parent ?? document.body;
	// Sous jsdom, la fenêtre d'un iframe n'a pas toujours son cycle d'animation : CodeMirror en a besoin pour mesurer.
	const fenetre = parent.ownerDocument.defaultView;
	if (fenetre && typeof fenetre.requestAnimationFrame !== "function") {
		fenetre.requestAnimationFrame = (rappel: (temps: number) => void): number => setTimeout(() => rappel(Date.now()), 16) as unknown as number;
	}
	const vue = new EditorView({ state: etat.update({ selection: { anchor: etat.doc.length } }).state, parent });
	editeurs.push(vue);
	// jsdom n'a pas de mise en page : la mesure du caret lève. Par défaut un rectangle sous lequel la popover se place.
	fixerCoords(vue, { left: 100, right: 108, top: 200, bottom: 220 });
	return vue;
}

/** Frappe `texte` au caret de l'éditeur, caractère après caractère (`input.type`). */
export function taper(vue: EditorView, texte: string): void {
	for (const lettre of texte) {
		const tete = vue.state.selection.main.head;
		vue.dispatch({ changes: { from: tete, insert: lettre }, selection: { anchor: tete + lettre.length }, userEvent: "input.type" });
	}
}

/** Touche retour arrière, `n` fois. */
export function retourArriere(vue: EditorView, n = 1): void {
	for (let i = 0; i < n; i++) {
		const tete = vue.state.selection.main.head;
		vue.dispatch({ changes: { from: tete - 1, to: tete }, selection: { anchor: tete - 1 }, userEvent: "input.delete" });
	}
}

/** Déplace le caret. */
export function placerCaret(vue: EditorView, position: number): void {
	vue.dispatch({ selection: { anchor: position }, userEvent: "select.pointer" });
}

/** Appuie sur une touche dans l'éditeur ; vrai si l'événement a été consommé (comportement par défaut annulé). */
export function touche(vue: EditorView, key: string, init: KeyboardEventInit = {}): boolean {
	const evenement = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
	vue.contentDOM.dispatchEvent(evenement);
	return evenement.defaultPrevented;
}

/** Remplace la mesure du caret par un rectangle fixe du viewport (jsdom n'a pas de mise en page). */
export function fixerCoords(vue: EditorView, rectangle: { left: number; right: number; top: number; bottom: number }): void {
	vue.coordsAtPos = () => ({ ...rectangle });
}

/** Donne à la popover les dimensions qu'un navigateur mesurerait. */
export function fixerTaille(popover: HTMLElement, largeur: number, hauteur: number): void {
	Object.defineProperty(popover, "offsetWidth", { value: largeur, configurable: true });
	Object.defineProperty(popover, "offsetHeight", { value: hauteur, configurable: true });
}

/** Attend que la boucle de mesure ait tourné (garde-fou de 500 ms). À appeler sur un éditeur vivant. */
export async function attendreMesure(vue: EditorView): Promise<void> {
	const mesure = new Promise<void>((resolu) => vue.requestMeasure({ read: () => undefined, write: () => resolu() }));
	await Promise.race([mesure, new Promise<void>((resolu) => setTimeout(resolu, 500))]);
}

/**
 * La popover du menu **de cet éditeur**, ou `null` (menu fermé). Recherche par l'identifiant du menu
 * (et non la première `.nf-slash` du document) : deux éditeurs d'un même test cohabitent dans le
 * même document, et leurs popovers ne doivent pas se confondre.
 */
export function popover(vue: EditorView): HTMLElement | null {
	const id = vue.state.field(CHAMP_MENU, false)?.id;
	return id === undefined ? null : vue.dom.ownerDocument.getElementById(id);
}

/** Libellés des options de la popover. */
export function libelles(vue: EditorView): (string | null)[] {
	return [...(popover(vue)?.querySelectorAll('[role="option"]') ?? [])].map((option) => option.querySelector(".nf-slash__libelle")?.textContent ?? null);
}

/** Id de l'option sélectionnée (`aria-activedescendant` du champ), ou `null`. */
export function optionActive(vue: EditorView): string | null {
	return vue.contentDOM.getAttribute("aria-activedescendant");
}

/** Envoie un événement de pointeur à une cible (capture incluse sur le document). */
export function pointer(cible: EventTarget, type: string): void {
	cible.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
}
