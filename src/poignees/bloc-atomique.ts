/**
 * Bloc atomique de **premier niveau** sous le pointeur : paragraphe, titre, liste entière, callout,
 * fence, tableau, bloc de math. Module pur : ni DOM, ni Obsidian, ni CodeMirror (le document reçu
 * n'expose que ses lignes ; `Text` de CodeMirror les fournit tel quel). Le drag (tâche 10) le
 * réutilise : les positions sont toujours celles du **document**, jamais celles de l'écran.
 *
 * ── Ce que l'arbre d'Obsidian ne dit pas ───────────────────────────────────────────────────────
 * Son arbre est plat, ligne par ligne (voir docs/superpowers/plans/2026-12-03-noms-noeuds-obsidian.md) :
 * un nœud ne couvre qu'une ligne et il n'existe aucun nœud « paragraphe » ni « bloc de code ».
 * La fin d'un bloc se lit donc dans les **lignes voisines**, par une passe avant, depuis le haut de
 * la suite de lignes non vides :
 *  - **fence, tableau, math** : lignes contiguës dont l'arbre dit la même feuille. Deux fences
 *    adjacentes (sans ligne vide) ne font qu'une seule suite pour l'arbre : la fenêtre du bloc est
 *    relue par `detecterFences`, mais seulement quand des fences contiguës pavent exactement la
 *    suite (sinon l'arbre fait foi) ;
 *  - **callout, citation** : lignes `>` contiguës, y compris une continuation « paresseuse » (sans
 *    chevron) que l'arbre classe encore citation ;
 *  - **liste** : l'item, ses sous-items et ses lignes de continuation — tout ce qui suit sans ligne
 *    vide et qui est un marqueur, une ligne indentée ou une ligne que l'arbre classe liste ;
 *  - **paragraphe, titre** : une ligne (retours à la ligne stricts d'Obsidian). Un titre « setext »
 *    (`Titre` souligné par `===`) se lit donc comme deux blocs d'une ligne.
 *
 * ── Le bloc est celui du premier niveau ──────────────────────────────────────────────────────
 * Ce qui est imbriqué n'a pas sa propre poignée : un callout indenté dans un item fait partie de la
 * liste, une liste dans un callout fait partie du callout.
 *
 * ── Refus par défaut (aucune poignée) ────────────────────────────────────────────────────────
 *  - une ligne vide (ou de blancs seulement) : dans une fence aussi, où l'arbre la classe code ;
 *  - ce que l'arbre ne connaît pas ou signale à part : `inconnu` (zone pas encore analysée, classe
 *    jamais vue), frontmatter, séparateur `---` ;
 *  - un bloc **HTML natif** (une ligne qui commence par une balise complète), qu'Obsidian rend en
 *    widget sans que son arbre le signale : supprimer « une ligne » d'un tel bloc le casserait ;
 *  - un bloc dont une borne touche une ligne **opaque** (inconnue, sans indice textuel) : sa vraie
 *    fin est incertaine, on ne renvoie jamais un bloc tronqué.
 */
import type { NoeudSyntaxe } from "../arbre/adaptateur";
import { detecterFences } from "../blocs/fences";

/** Ce que la fonction lit d'une ligne (quatre champs de `Line` de CodeMirror). */
export interface LigneLisible {
	/** Numéro de la ligne, à partir de 1 (comme `Text.line`). */
	readonly number: number;
	readonly from: number;
	/** Fin de la ligne, saut de ligne exclu. */
	readonly to: number;
	readonly text: string;
}

/** Ce que la fonction lit d'un document : ses lignes. `Text` de CodeMirror le fournit tel quel. */
export interface DocumentLignes {
	/** Nombre de lignes. */
	readonly lines: number;
	/** Longueur du document, en caractères. */
	readonly length: number;
	line(numero: number): LigneLisible;
	lineAt(pos: number): LigneLisible;
	/** Texte de `[de, à[` (comme `Text.sliceString`). */
	sliceString(de: number, à?: number): string;
}

/**
 * L'arbre, lu à une position : la chaîne renvoyée par l'adaptateur (`src/arbre/adaptateur.ts`).
 * Il sert à lire les lignes **voisines** de celle survolée. Sans lui, seuls les indices du texte
 * étendent les blocs (listes, citations) : une fence, un tableau ou un math restent d'une ligne.
 */
export type LecteurArbre = (pos: number) => NoeudSyntaxe;

/** Plage du document, bornes en positions du document (`à` exclu). */
export interface PlageBloc {
	de: number;
	à: number;
}

export interface BlocAtomique extends PlageBloc {
	/** Numéro (à partir de 1) de la première ligne : là où s'ancre la poignée. */
	ligneDebut: number;
	/** Numéro de la dernière ligne du bloc. */
	ligneFin: number;
}

type Feuille = "code" | "math" | "tableau";
type NatureBloc = "citation" | "liste" | "html" | Feuille | "simple" | "refus";

const NOMS_FEUILLES: readonly Feuille[] = ["code", "math", "tableau"];
/** Noms d'un bloc de premier niveau, sans document. */
const BLOCS: ReadonlySet<string> = new Set(["paragraphe", "titre", "liste", "citation", "callout", "code", "tableau", "math"]);
/** Noms connus mais privés de poignée. */
const REFUSES: ReadonlySet<string> = new Set(["inconnu", "frontmatter", "separateur"]);

const LIGNE_CITATION = /^ {0,3}>/;
const MARQUEUR_LISTE = /^[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
const LIGNE_INDENTEE = /^[ \t]+\S/;
/** Début d'un bloc HTML natif : une balise complète en tête de ligne, un commentaire, une déclaration. */
const DEBUT_HTML = /^ {0,3}(?:<\/?[A-Za-z][^\s>/]*(?:\s[^>]*)?\/?>|<!--|<[!?])/;

/** Comment la ligne se lit pour la passe avant. */
interface NatureLigne {
	/** Blancs seulement : elle termine la suite de lignes — sauf ligne intérieure d'un bloc de l'arbre. */
	readonly vide: boolean;
	/** `> ` en tête, ou conteneur citation/callout dans l'arbre. */
	readonly citation: boolean;
	/** Item de liste (marqueur en tête ou conteneur liste de l'arbre) ou ligne indentée. */
	readonly liste: boolean;
	/** Commence une liste : un marqueur, ou une ligne que l'arbre classe liste. */
	readonly debutListe: boolean;
	readonly feuille: Feuille | null;
	/** L'arbre la connaît mais elle n'a pas de poignée (inconnu, frontmatter, séparateur). */
	readonly refuse: boolean;
	/** Inconnue pour l'arbre, sans indice textuel : la fin d'un bloc voisin est incertaine. */
	readonly opaque: boolean;
	readonly html: boolean;
}

/**
 * Noms des nœuds de la chaîne qui décrivent la **ligne entière** (conteneurs et feuilles de ligne,
 * jamais un jeton). Un jeton de style en ligne (`inline-code`, `$math$`…) peut couvrir toute la
 * largeur : l'adaptateur le marque `jeton`, il ne dit rien de la nature de la ligne.
 */
function nomsDeLigne(chaine: NoeudSyntaxe, ligne: LigneLisible): ReadonlySet<string> {
	// Un jeton de code indenté commence après l'indentation : la ligne se lit à partir de son contenu.
	const contenu = ligne.from + (ligne.text.length - ligne.text.trimStart().length);
	const noms = new Set<string>();
	const pile: NoeudSyntaxe[] = [chaine];
	for (let noeud = pile.pop(); noeud !== undefined; noeud = pile.pop()) {
		if (noeud.nom !== "document" && noeud.jeton !== true && noeud.de <= contenu && noeud.à >= ligne.to) noms.add(noeud.nom);
		for (const enfant of noeud.enfants) pile.push(enfant);
	}
	return noms;
}

function nature(ligne: LigneLisible, noms: ReadonlySet<string>): NatureLigne {
	const texte = ligne.text;
	const blancs = texte.trim() === "";
	const citation = LIGNE_CITATION.test(texte) || noms.has("citation") || noms.has("callout");
	const marqueur = MARQUEUR_LISTE.test(texte);
	const indentee = LIGNE_INDENTEE.test(texte);
	const conteneurListe = noms.has("liste");
	const feuille = NOMS_FEUILLES.find((feuille) => noms.has(feuille)) ?? null;
	const refuse = noms.has("inconnu") || noms.has("frontmatter") || noms.has("separateur");
	// Une ligne vide que l'arbre connaît (dans une fence, un `$$`…) est intérieure à un bloc : elle ne
	// termine rien. Une ligne vide « inconnue » reste une ligne vide.
	const structuree = citation || conteneurListe || feuille !== null || noms.has("titre") || noms.has("frontmatter") || noms.has("separateur");
	return {
		vide: blancs && !structuree,
		citation,
		liste: marqueur || indentee || conteneurListe,
		debutListe: marqueur || conteneurListe,
		feuille,
		refuse,
		opaque: noms.has("inconnu") && !(citation || marqueur || indentee || conteneurListe),
		html: DEBUT_HTML.test(texte),
	};
}

/** Bloc que commence une ligne qui ne continue pas celui d'au-dessus. */
function demarrer(ligne: NatureLigne): NatureBloc {
	// Un `> ---` ou un `- ---` reste dans son conteneur ; hors conteneur, ces blocs n'ont pas de poignée.
	if (ligne.refuse && !ligne.citation && !ligne.debutListe) return "refus";
	if (ligne.citation) return "citation";
	if (ligne.debutListe) return "liste";
	if (ligne.html) return "html";
	if (ligne.feuille !== null) return ligne.feuille;
	return "simple";
}

/** La ligne suivante (non vide) fait-elle partie du bloc commencé ? */
function suite(natureBloc: NatureBloc, ligne: NatureLigne): boolean {
	switch (natureBloc) {
		case "citation":
			return ligne.citation;
		case "liste":
			return ligne.liste;
		case "html":
			// Un bloc HTML natif va jusqu'à la ligne vide.
			return true;
		case "code":
		case "math":
		case "tableau":
			return ligne.feuille === natureBloc;
		default:
			return false;
	}
}

const SANS_NOMS: ReadonlySet<string> = new Set();

/** Bloc du nœud seul, sans document : les noms de sa chaîne et sa plage font foi. */
function blocDuNoeud(noeud: NoeudSyntaxe): PlageBloc | null {
	const noms = new Set<string>();
	let de = Number.POSITIVE_INFINITY;
	let à = Number.NEGATIVE_INFINITY;
	const pile: NoeudSyntaxe[] = [noeud];
	for (let courant = pile.pop(); courant !== undefined; courant = pile.pop()) {
		if (courant.nom !== "document") {
			noms.add(courant.nom);
			de = Math.min(de, courant.de);
			à = Math.max(à, courant.à);
		}
		for (const enfant of courant.enfants) pile.push(enfant);
	}
	for (const refuse of REFUSES) if (noms.has(refuse)) return null;
	if (![...noms].some((nom) => BLOCS.has(nom))) return null;
	// Un nœud de longueur nulle est une ligne vide.
	return de < à ? { de, à } : null;
}

/**
 * Position de la ligne décrite par `noeud` : le début du premier nœud de la chaîne (conteneur,
 * feuille ou paragraphe synthétique de l'adaptateur, toujours posé au début de la ligne). Les
 * jetons, plus étroits, restent dans la ligne. Ramenée dans le document, ne lève jamais.
 */
function positionDeLaLigne(noeud: NoeudSyntaxe, longueur: number): number {
	let position = Number.POSITIVE_INFINITY;
	const pile: NoeudSyntaxe[] = [noeud];
	for (let courant = pile.pop(); courant !== undefined; courant = pile.pop()) {
		if (courant.nom !== "document") position = Math.min(position, courant.de);
		for (const enfant of courant.enfants) pile.push(enfant);
	}
	if (!Number.isFinite(position)) position = noeud.de;
	return Math.min(Math.max(position, 0), longueur);
}

/**
 * Bloc atomique de premier niveau contenant la ligne décrite par `noeud` (la chaîne de l'adaptateur
 * à une position de cette ligne), lu dans le document `doc` ; `arbre` donne la chaîne des lignes
 * voisines (sans lui : les indices du texte seuls). Renvoie `null` quand la ligne n'a pas de
 * poignée : ligne vide, bloc inconnu ou refusé, borne incertaine. Ne lève jamais.
 *
 * `ligneDebut` est toujours la **première ligne du bloc**, y compris quand la ligne survolée en est
 * une autre : sur un bloc que le live preview remplace par un widget, `posAtCoords` renvoie le début
 * ou la fin du widget, jamais une ligne intérieure — la poignée s'ancre pareillement (relecture M5).
 *
 * Coût : une passe sur la suite de lignes non vides qui contient la ligne (jamais le document
 * entier), plus, pour une fence, une relecture de sa seule fenêtre.
 */
export function blocAtomique(noeud: NoeudSyntaxe, doc: DocumentLignes, arbre?: LecteurArbre): BlocAtomique | null;
/** Sans document : le nœud fait foi (noms de sa chaîne et plage). Une plage vide est une ligne vide. */
export function blocAtomique(noeud: NoeudSyntaxe): PlageBloc | null;
export function blocAtomique(noeud: NoeudSyntaxe, doc?: DocumentLignes, arbre?: LecteurArbre): BlocAtomique | PlageBloc | null {
	if (doc === undefined) return blocDuNoeud(noeud);

	const survolee = doc.lineAt(positionDeLaLigne(noeud, doc.length));
	const lues = new Map<number, NatureLigne>();
	const natureDe = (numero: number): NatureLigne => {
		let lue = lues.get(numero);
		if (lue === undefined) {
			const ligne = doc.line(numero);
			// Le jeton d'un code indenté commence au contenu : on lit la chaîne à partir du premier
			// caractère non blanc, sinon le jeton n'entre dans aucune chaîne.
			const contenu = ligne.from + (ligne.text.length - ligne.text.trimStart().length);
			// La ligne survolée se lit dans `noeud` quand aucun lecteur n'est donné.
			const chaine = arbre?.(contenu) ?? (ligne.number === survolee.number ? noeud : null);
			lue = nature(ligne, chaine === null ? SANS_NOMS : nomsDeLigne(chaine, ligne));
			lues.set(numero, lue);
		}
		return lue;
	};

	// Une ligne vide n'a pas de poignée, fût-elle intérieure à une fence.
	if (natureDe(survolee.number).vide || survolee.text.trim() === "") return null;

	// Haut de la suite de lignes non vides.
	let haut = survolee.number;
	while (haut > 1 && !natureDe(haut - 1).vide) haut--;

	// Passe avant : le bloc qui contient la ligne survolée.
	let debut = haut;
	let natureBloc = demarrer(natureDe(haut));
	let opaqueAvant = natureDe(haut).opaque;
	let fin = haut;
	while (fin < survolee.number) {
		const suivante = natureDe(fin + 1);
		fin++;
		if (!suite(natureBloc, suivante)) {
			debut = fin;
			natureBloc = demarrer(suivante);
		}
		opaqueAvant ||= suivante.opaque;
	}
	// … et sa fin.
	while (fin < doc.lines) {
		const suivante = natureDe(fin + 1);
		if (suivante.vide || !suite(natureBloc, suivante)) break;
		fin++;
	}

	if (natureBloc === "refus" || natureBloc === "html") return null;
	if (opaqueAvant) return null;
	// Une ligne opaque au-dessus ou juste au-dessous rend la fin incertaine : jamais de bloc tronqué.
	// Une ligne vide inconnue ne compte que sous un bloc qui peut en contenir (fence, math).
	if (fin < doc.lines && natureDe(fin + 1).opaque) {
		const vide = natureDe(fin + 1).vide;
		if (!vide || natureBloc === "code" || natureBloc === "math") return null;
	}

	// Une suite de fences adjacentes n'en forme qu'une pour l'arbre : on la découpe, mais seulement si
	// des fences contiguës pavent exactement la suite (sinon l'arbre fait foi).
	if (natureBloc === "code" && fin > debut) {
		const fenetre: string[] = [];
		for (let numero = debut; numero <= fin; numero++) fenetre.push(doc.line(numero).text);
		const fences = detecterFences(fenetre.join("\n"), "tous");
		const pavent = fences.length > 1 && fences[0]?.ligneDebut === 0 && fences.at(-1)?.ligneFin === fin - debut;
		if (pavent && fences.every((fence, i) => i === 0 || fence.ligneDebut === fences[i - 1]!.ligneFin + 1)) {
			const relative = survolee.number - debut;
			const fence = fences.find((fence) => fence.ligneDebut <= relative && relative <= fence.ligneFin);
			if (fence) return { de: doc.line(debut + fence.ligneDebut).from, à: doc.line(debut + fence.ligneFin).to, ligneDebut: debut + fence.ligneDebut, ligneFin: debut + fence.ligneFin };
		}
	}

	return { de: doc.line(debut).from, à: doc.line(fin).to, ligneDebut: debut, ligneFin: fin };
}
