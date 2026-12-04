/**
 * Ce que le menu slash écrit dans le document : calculs purs, sans accès à Obsidian, au DOM ni à
 * CodeMirror (les objets « document » reçus n'exposent que ce qui est lu).
 *
 *  - {@link lireMenu} : plage à effacer (du déclencheur au caret) et texte du filtre, ou `null` quand le
 *    menu doit se fermer ;
 *  - {@link decouperLigne} / {@link ligneTransformee} : « Transformer en », qui remplace le marqueur de
 *    la ligne courante ;
 *  - {@link planDExecution} : ce qu'Entrée écrit pour un item (un seul remplacement + le caret final) ;
 *  - {@link positionPopover} : placement de la popover au caret, sans sortir de la fenêtre.
 *
 * ── Vocabulaire d'une ligne ───────────────────────────────────────────────────────────────────
 * Une ligne de bloc se lit : **conteneurs · marqueur · reste**.
 *  - conteneurs : indentation et marqueurs qui *entourent* le bloc — citations (`> `), items de liste
 *    (`- `, `1. `) — une transformation les conserve, la ligne reste là où elle était ;
 *  - marqueur : ce que le menu sait remplacer — titre (`## `), liste (`- `, `1. `), tâche (`- [ ] `),
 *    citation (`> `), en-tête d'encadré avec son repli (`> [!note] `, `> [!note]- `) ; vide pour un
 *    paragraphe ;
 *  - reste : le texte du bloc.
 * Ex. `> - [ ] Lundi` → conteneurs `> `, marqueur `- [ ] `, reste `Lundi`.
 *
 * La ligne se lit dans le **texte**, pas dans l'arbre syntaxique : juste après une frappe, l'arbre
 * peut avoir un cycle de retard, et une ligne déjà du type demandé doit rester intacte.
 */
import { resoudreModele } from "./catalogue";
import type { ItemCatalogue, TypeCourant } from "./types";

// ───────────────────────── Transformer en ─────────────────────────

export interface LigneDecoupee {
	/** Indentation, marqueurs de citation et d'item de liste qui encadrent le bloc. */
	conteneurs: string;
	/** Ce que le menu sait remplacer ; vide si la ligne n'en a pas (paragraphe). */
	marqueur: string;
	/** Le texte du bloc, après le marqueur. */
	reste: string;
}

interface Jeton {
	debut: number;
	texte: string;
	espece: "citation" | "liste";
}

/** Genre d'un marqueur ou d'un préfixe, pour savoir ce qui peut en remplacer un autre. */
type Genre = "citation" | "liste" | "titre" | "texte";

const GENRE_CITATION = /^>/;
const GENRE_LISTE = /^(?:[-*+]|\d{1,9}[.)])[ \t]+/;
const GENRE_TITRE = /^#{1,6}(?:[ \t]+|$)/;

/** Genre du marqueur `texte` : préfixe du catalogue ou marqueur lu dans une ligne. */
function genreDe(texte: string): Genre {
	if (texte === "") return "texte";
	if (GENRE_CITATION.test(texte)) return "citation";
	if (GENRE_LISTE.test(texte)) return "liste";
	return GENRE_TITRE.test(texte) ? "titre" : "texte";
}

// Expressions « sticky » (drapeau y) : lues à une position précise de la ligne, jamais d'ancre `^`.
const MARQUEUR_CITATION = /[ \t]*>[ \t]?/y;
const MARQUEUR_LISTE = /[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+/y;
const INDENTATION = /[ \t]+/y;
const TETE_ENCADRE = /\[![^\]]*\][+-]?(?:[ \t]+|$)/y;
const CASE_A_COCHER = /\[[^\]]\](?:[ \t]+|$)/y;
const MARQUEUR_TITRE = /#{1,6}(?:[ \t]+|$)/y;

/** Texte qui matche le motif à la position `de` ; chaîne vide sinon. */
function lire(motif: RegExp, texte: string, de: number): string {
	motif.lastIndex = de;
	return motif.exec(texte)?.[0] ?? "";
}

/** Jetons de conteneur qui ouvrent la ligne, de gauche à droite (espaces comprises) ; s'arrête au premier texte qui n'en est pas un. */
function jetonsDeConteneurs(ligne: string): Jeton[] {
	const jetons: Jeton[] = [];
	let i = 0;
	for (;;) {
		const citation = lire(MARQUEUR_CITATION, ligne, i);
		if (citation !== "") {
			jetons.push({ debut: i, texte: citation, espece: "citation" });
			i += citation.length;
			continue;
		}
		const liste = lire(MARQUEUR_LISTE, ligne, i);
		if (liste !== "") {
			jetons.push({ debut: i, texte: liste, espece: "liste" });
			i += liste.length;
			continue;
		}
		break;
	}
	return jetons;
}

/**
 * Découpe une ligne en conteneurs · marqueur · reste. Le marqueur est le dernier jeton de conteneur
 * quand rien d'autre ne le précise : `> texte` (citation), `- texte` (liste) ; un en-tête d'encadré ou
 * une case à cocher absorbent le jeton qui les porte ; un titre est toujours le marqueur, ce qui le
 * précède (`> `, `- `) restant conteneur. Ne lève jamais ; le temps de lecture est linéaire.
 */
export function decouperLigne(ligne: string): LigneDecoupee {
	// Chaque jeton mesure au moins deux caractères : la lecture avance toujours.
	const jetons = jetonsDeConteneurs(ligne);
	const i = jetons.reduce((fin, jeton) => fin + jeton.texte.length, 0);
	const debutReste = i + lire(INDENTATION, ligne, i).length;
	const dernier = jetons[jetons.length - 1];

	// Par défaut, sans marqueur terminal : pas de marqueur du tout si la ligne n'a que des conteneurs…
	let debutMarqueur = debutReste;
	// … sinon le dernier jeton (sans son indentation, qui reste un conteneur).
	if (dernier !== undefined) debutMarqueur = dernier.debut + (dernier.texte.length - dernier.texte.trimStart().length);
	let finMarqueur = debutReste;

	if (dernier?.espece === "citation") {
		const tete = lire(TETE_ENCADRE, ligne, debutReste);
		if (tete !== "") finMarqueur = debutReste + tete.length;
	}
	if (finMarqueur === debutReste && dernier?.espece === "liste") {
		const cas = lire(CASE_A_COCHER, ligne, debutReste);
		if (cas !== "") finMarqueur = debutReste + cas.length;
	}
	if (finMarqueur === debutReste) {
		const titre = lire(MARQUEUR_TITRE, ligne, debutReste);
		if (titre !== "") {
			debutMarqueur = debutReste;
			finMarqueur = debutReste + titre.length;
		}
	}
	return { conteneurs: ligne.slice(0, debutMarqueur), marqueur: ligne.slice(debutMarqueur, finMarqueur), reste: ligne.slice(finMarqueur) };
}

/**
 * Ligne après « Transformer en » : le marqueur est remplacé par `prefixe` (`## `, `- [ ] `, `> [!note]- `,
 * `""` pour du texte), conteneurs et reste intacts. Une ligne déjà du type demandé est rendue telle quelle.
 *
 * Un conteneur du même genre que le nouveau préfixe ne le double pas : `> - item` devient `> item` en
 * citation (pas `> > item`) et `- ## Titre` devient `- Titre` en liste (pas `- - Titre`). Le marqueur
 * du même genre, lui, est bien remplacé : `> > texte` reste `> > texte`.
 */
export function ligneTransformee(ligne: string, prefixe: string): string {
	const decoupee = decouperLigne(ligne);
	let conteneurs = decoupee.conteneurs;
	const genre = genreDe(prefixe);
	const dernier = jetonsDeConteneurs(conteneurs).at(-1);
	if (genre !== "texte" && dernier?.espece === genre && genreDe(decoupee.marqueur) !== genre) {
		// L'indentation du conteneur reste ; son marqueur est joué par le nouveau préfixe.
		conteneurs = conteneurs.slice(0, dernier.debut + (dernier.texte.length - dernier.texte.trimStart().length));
	}
	return conteneurs + prefixe + decoupee.reste;
}

// ───────────────────────── Menu ouvert ─────────────────────────

/** Menu ouvert : caractère déclencheur et position de son occurrence dans le document. */
export interface MenuAncré {
	declencheur: string;
	de: number;
}

/** Ce que l'extension lit d'un document : `length` et deux méthodes de `Text` de CodeMirror (aucun import nécessaire). */
export interface DocumentLisible {
	readonly length: number;
	sliceString(de: number, à?: number): string;
	lineAt(pos: number): { number: number };
}

/** Plage du document, bornes en positions du document (`à` exclu). */
export interface Plage {
	de: number;
	à: number;
}

export interface LectureMenu {
	/** Tout ce qui suit le déclencheur jusqu'au caret. */
	saisie: string;
	/** Ce qu'efface l'exécution d'un item : le déclencheur et la saisie. */
	plage: Plage;
}

/**
 * État d'un menu ancré, lu dans le document au caret. `caret` vaut `null` sans curseur unique et vide
 * (sélection, plusieurs curseurs). Renvoie `null` — le menu se ferme — si le caret est revenu avant la
 * fin du déclencheur, a changé de ligne, ou si le déclencheur a disparu du document. Ne lève jamais :
 * une position hors document ferme le menu.
 */
export function lireMenu(menu: MenuAncré, doc: DocumentLisible, caret: number | null): LectureMenu | null {
	if (caret === null || !Number.isInteger(caret) || caret > doc.length) return null;
	if (menu.de < 0 || menu.de + menu.declencheur.length > doc.length || caret < menu.de + menu.declencheur.length) return null;
	if (doc.lineAt(caret).number !== doc.lineAt(menu.de).number) return null;
	if (doc.sliceString(menu.de, menu.de + menu.declencheur.length) !== menu.declencheur) return null;
	return { saisie: doc.sliceString(menu.de + menu.declencheur.length, caret), plage: { de: menu.de, à: caret } };
}

// ───────────────────────── Exécution d'un item ─────────────────────────

/** Un remplacement à faire dans le document : [`de`, `à[` devient `texte`, puis le caret va à `caret`. */
export interface PlanExecution {
	de: number;
	à: number;
	texte: string;
	caret: number;
}

/** Soulignement de titre « setext » : une ligne de `-` ou de `=`, c'est-à-dire le titre de la ligne au-dessus. */
const SOULIGNEMENT_SETEXT = /^ {0,3}(?:-+|=+)[ \t]*$/;

/**
 * Ce qu'Entrée écrit pour `item` : `ligne` est la ligne du déclencheur (deux champs de `Line` de
 * CodeMirror) et `ligneSuivante` le texte de la ligne qui la suit (`null` en fin de document).
 *
 *  - **type courant** (`courant === item.type`) : no-op, seul le déclencheur et la saisie sont effacés ;
 *  - item qui transforme (`prefixeLigne`) : la ligne entière est réécrite par « Transformer en », le
 *    caret restant collé au texte ; si elle devient du texte nu juste au-dessus d'un soulignement
 *    `---`/`===`, une ligne vide est ajoutée pour que ce trait ne fasse pas d'elle un titre ;
 *  - item d'insertion : le modèle remplace le déclencheur et la saisie, caret sur `$0`.
 */
export function planDExecution(
	item: ItemCatalogue,
	courant: TypeCourant | null,
	menu: MenuAncré,
	caret: number,
	ligne: { from: number; text: string },
	ligneSuivante: string | null,
): PlanExecution {
	if (courant === item.type) return { de: menu.de, à: caret, texte: "", caret: menu.de };

	if (item.prefixeLigne === undefined) {
		const { texte, curseur } = resoudreModele(item.modele);
		return { de: menu.de, à: caret, texte, caret: menu.de + curseur };
	}

	const texte = ligne.text.slice(0, menu.de - ligne.from) + ligne.text.slice(caret - ligne.from);
	const decoupee = decouperLigne(texte);
	let nouvelle = decoupee.conteneurs + item.prefixeLigne + decoupee.reste;
	const texteNu = item.prefixeLigne === "" && decoupee.conteneurs.trim() === "" && decoupee.reste.trim() !== "";
	if (texteNu && ligneSuivante !== null && SOULIGNEMENT_SETEXT.test(ligneSuivante)) nouvelle += "\n";

	// Le caret suit le texte : même place dans le reste, décalée de l'écart des deux marqueurs.
	const caretNouveau = Math.max(ligne.from + decoupee.conteneurs.length + item.prefixeLigne.length, menu.de + item.prefixeLigne.length - decoupee.marqueur.length);
	return { de: ligne.from, à: ligne.from + ligne.text.length, texte: nouvelle, caret: caretNouveau };
}

// ───────────────────────── Position de la popover ─────────────────────────

/** Rectangle dans le viewport, comme `view.coordsAtPos`. */
export interface Rectangle {
	left: number;
	right: number;
	top: number;
	bottom: number;
}

export interface Position {
	gauche: number;
	haut: number;
}

/**
 * Distance minimale aux bords de la fenêtre. Elle n'est appliquée que par {@link positionPopover}
 * (positions écrites en style en ligne) : aucune règle de `styles.css` ne la reprend.
 */
export const MARGE_POPOVER = 8;
/** Écart entre la ligne du caret et la popover. */
const ECART_ANCRE = 4;

/**
 * Position (viewport) du coin haut gauche d'une popover de `taille`, ancrée au rectangle du caret.
 * Dessous par défaut, au-dessus sans la place, le côté le plus large sinon ; toujours dans la fenêtre,
 * à `MARGE_POPOVER` des bords. Alignée au bord gauche du caret, au bord droit en `rtl`.
 */
export function positionPopover(
	ancre: Rectangle,
	taille: { largeur: number; hauteur: number },
	fenetre: { largeur: number; hauteur: number },
	rtl = false,
): Position {
	const gauche = Math.max(MARGE_POPOVER, Math.min(rtl ? ancre.right - taille.largeur : ancre.left, fenetre.largeur - taille.largeur - MARGE_POPOVER));
	const dessous = ancre.bottom + ECART_ANCRE;
	const dessus = ancre.top - taille.hauteur - ECART_ANCRE;
	const placeDessous = fenetre.hauteur - MARGE_POPOVER - dessous;
	const placeDessus = dessus - MARGE_POPOVER;
	const haut = placeDessous >= taille.hauteur || placeDessous >= placeDessus ? dessous : dessus;
	return { gauche, haut: Math.max(MARGE_POPOVER, Math.min(haut, fenetre.hauteur - taille.hauteur - MARGE_POPOVER)) };
}
