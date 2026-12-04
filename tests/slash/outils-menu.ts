import { EditorState, type Extension } from "@codemirror/state";
import { CHAMP_MENU, creerExtensionMenuSlash, type MenuSlash, type ReglagesMenuSlash } from "../../src/slash/extension";
import { etatObsidian, etatObsidianVivant, type LigneSpec } from "../arbre/arbre-obsidian";

/*
 * Outils des tests du menu slash : un état CodeMirror réel avec l'arbre « à la Obsidian » et
 * l'extension du menu. Aucun mock : `EditorState` est celui de `@codemirror/state`.
 */

/**
 * État (arbre vivant si `doc` est une chaîne, aux classes épinglées si ce sont des lignes) muni de
 * l'extension du menu et, si besoin, d'extensions supplémentaires (un compartiment pour reconfigurer).
 */
export function etatAvecMenu(
	doc: string | readonly LigneSpec[],
	reglages: Partial<ReglagesMenuSlash> = {},
	extensions: Extension = [],
): EditorState {
	const extension = creerExtensionMenuSlash({ declencheur: "/", placeholder: true, ...reglages });
	return typeof doc === "string" ? etatObsidianVivant(doc, [extension, extensions]) : etatObsidian(doc, [extension, extensions]);
}

/** Frappe `texte` au caret, caractère après caractère, comme l'éditeur le fait (`input.type`). */
export function taper(etat: EditorState, texte: string): EditorState {
	let suivant = etat;
	for (const lettre of texte) {
		const tete = suivant.selection.main.head;
		suivant = suivant.update({ changes: { from: tete, insert: lettre }, selection: { anchor: tete + lettre.length }, userEvent: "input.type" }).state;
	}
	return suivant;
}

/** Touche retour arrière, `n` fois. */
export function retourArriere(etat: EditorState, n = 1): EditorState {
	let suivant = etat;
	for (let i = 0; i < n; i++) {
		const tete = suivant.selection.main.head;
		suivant = suivant.update({ changes: { from: tete - 1, to: tete }, selection: { anchor: tete - 1 }, userEvent: "input.delete" }).state;
	}
	return suivant;
}

/** Déplace le caret (sans toucher au texte). */
export function placerCaret(etat: EditorState, position: number): EditorState {
	return etat.update({ selection: { anchor: position }, userEvent: "select.pointer" }).state;
}

/** Sélectionne une plage (le caret — tête de la sélection — en `tete`). */
export function selectionner(etat: EditorState, ancre: number, tete: number): EditorState {
	return etat.update({ selection: { anchor: ancre, head: tete } }).state;
}

/**
 * Arbre aux classes épinglées : le déclencheur figure déjà dans le document, on le « retape » à sa
 * place (remplacement de lui-même par lui-même, comme Obsidian force une réanalyse).
 */
export function retaper(etat: EditorState, position: number, declencheur = "/"): EditorState {
	return etat.update({ changes: { from: position - declencheur.length, to: position, insert: declencheur }, selection: { anchor: position }, userEvent: "input.type" }).state;
}

export function menu(etat: EditorState): MenuSlash | null {
	return etat.field(CHAMP_MENU);
}

/** Ids des items visibles du menu ouvert, ou `null` si le menu est fermé. */
export function idsVisibles(etat: EditorState): string[] | null {
	return menu(etat)?.items.map((item) => item.id) ?? null;
}
