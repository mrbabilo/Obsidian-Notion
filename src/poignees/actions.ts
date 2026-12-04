/**
 * Plans purs des actions des poignées : ce que « + », « Dupliquer » et « Supprimer » écrivent dans le
 * document. Aucun accès à Obsidian, au DOM ni à CodeMirror : le document reçu n'expose que ses lignes
 * (`DocumentLignes`), le bloc que sa plage. Le même plan sert au test et à l'extension.
 *
 * ── Ce que fait chaque action ──────────────────────────────────────────────────────────────────
 *  - {@link planInsertionParagraphe} : une ligne vide avec le déclencheur du menu slash, sous le bloc
 *    ou au-dessus (Alt). Le caret se place juste après le déclencheur, pour que le menu s'ouvre comme
 *    après une frappe — l'insertion est envoyée comme `input.type` par l'extension ;
 *  - {@link planDuplication} : le texte du bloc recopié juste dessous. Une ligne vide sépare la copie
 *    du bloc suivant (sinon deux listes ou deux encadrés se fondraient en un) ; rien à séparer en fin
 *    de document, où la copie n'a pas de suite ;
 *  - {@link planSuppression} : le bloc et **une** ligne vide associée. Celle du dessous est préférée,
 *    sinon celle du dessus ; sans ligne vide voisine, c'est le saut de ligne qui part avec le bloc.
 *    Les voisins ne sont jamais avalés : `A\n\nB\nC` sans `B` donne `A\nC`, pas `AC`.
 *
 * Les positions sont celles du document, bornes `à` exclue, comme `PlanExecution` du menu slash.
 */
import type { BlocAtomique, DocumentLignes } from "./bloc-atomique";

/** Un remplacement à faire : `[de, à[` devient `texte`, puis le caret va à `caret`. */
export interface PlanAction {
	de: number;
	à: number;
	texte: string;
	caret: number;
}

/** Options de « + » : où insérer, et le caractère qui ouvrira le menu slash. */
export interface OptionsInsertion {
	/** Au-dessus du bloc (Alt+clic) plutôt qu'en dessous. */
	dessus: boolean;
	/** Déclencheur du menu slash, inséré sur la nouvelle ligne. */
	declencheur: string;
}

/**
 * « + » : insère un paragraphe vide sous le bloc (ou au-dessus) et y écrit le déclencheur. Le caret
 * est juste après le déclencheur, dans la même ligne : le menu slash s'ouvre sur cette ligne vide.
 */
export function planInsertionParagraphe(doc: DocumentLignes, bloc: BlocAtomique, options: OptionsInsertion): PlanAction {
	const { declencheur } = options;
	if (options.dessus) {
		return { de: bloc.de, à: bloc.de, texte: `${declencheur}\n`, caret: bloc.de + declencheur.length };
	}
	return { de: bloc.à, à: bloc.à, texte: `\n${declencheur}`, caret: bloc.à + 1 + declencheur.length };
}

/**
 * « Dupliquer » : recopie le bloc juste dessous. Si un bloc non vide suit, une ligne vide garde les
 * deux copies séparées ; une ligne vide déjà présente suffit, et en fin de document la copie reste la
 * dernière ligne (pas de blanc final).
 */
export function planDuplication(doc: DocumentLignes, bloc: BlocAtomique): PlanAction {
	const source = doc.sliceString(bloc.de, bloc.à);
	const suivante = bloc.ligneFin < doc.lines ? doc.line(bloc.ligneFin + 1) : null;
	const separateur = suivante !== null && !estVide(suivante) ? "\n" : "";
	return { de: bloc.à, à: bloc.à, texte: `\n${source}${separateur}`, caret: bloc.à + 1 + source.length };
}

/** Ligne de blancs seulement. */
function estVide(ligne: { text: string }): boolean {
	return ligne.text.trim() === "";
}

/**
 * « Supprimer » : retire le bloc et une ligne vide associée (celle du dessous de préférence). Sans
 * ligne vide voisine, le saut de ligne qui suit (ou précède, pour le dernier bloc) part avec lui.
 */
export function planSuppression(doc: DocumentLignes, bloc: BlocAtomique): PlanAction {
	const { ligneDebut: debut, ligneFin: fin } = bloc;
	const suivante = fin < doc.lines ? doc.line(fin + 1) : null;
	const precedente = debut > 1 ? doc.line(debut - 1) : null;
	let de: number;
	let à: number;

	if (suivante !== null && estVide(suivante)) {
		// Le bloc, son saut de ligne, la ligne vide et son saut de ligne (s'il y a une suite).
		de = doc.line(debut).from;
		à = fin + 2 <= doc.lines ? doc.line(fin + 2).from : doc.length;
	} else if (precedente !== null && estVide(precedente)) {
		// La ligne vide du dessus part avec le bloc. S'il y a une ligne avant elle, on part de sa fin
		// (son saut de ligne) ; sinon du début du document.
		const avant = debut - 2 >= 1 ? doc.line(debut - 2) : null;
		if (avant !== null) {
			de = avant.to;
			à = bloc.à;
		} else {
			de = 0;
			à = suivante !== null ? suivante.from : doc.length;
		}
	} else if (suivante !== null) {
		// Pas de ligne vide : le saut de ligne après le bloc part avec lui.
		de = doc.line(debut).from;
		à = suivante.from;
	} else if (debut > 1) {
		// Dernier bloc : c'est le saut de ligne d'avant qui part, pour ne pas laisser de blanc final.
		de = doc.line(debut - 1).to;
		à = doc.length;
	} else {
		de = 0;
		à = doc.length;
	}

	return { de, à, texte: "", caret: de };
}
