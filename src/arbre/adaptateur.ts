/**
 * Adaptateur de l'arbre syntaxique d'Obsidian : **le seul module qui connaît les noms de nœuds
 * d'Obsidian**. Tout le reste du plugin (whitelist du menu slash, poignées, drag, listes…) travaille
 * sur des `NoeudSyntaxe` abstraits, aux noms stables (`NOMS_ABSTRAITS`).
 *
 * ── Ce que l'arbre d'Obsidian est (analyse statique d'Obsidian 1.15.1, voir
 *    docs/superpowers/plans/2026-12-03-noms-noeuds-obsidian.md) ─────────────────────────────────────
 * Ce n'est PAS l'arbre de `@codemirror/lang-markdown` (Paragraph, FencedCode, Blockquote…) mais celui
 * d'un parseur « hypermd » maison, de type flux : un nœud racine `Document`, puis, **par ligne**,
 *  - un **nœud de ligne** quand la ligne porte des classes de ligne (`HyperMD-codeblock`,
 *    `HyperMD-quote`, `HyperMD-list-line`, `HyperMD-header`, `HyperMD-table-row`, `HyperMD-math`…) ;
 *    il couvre toute la ligne (longueur nulle sur une ligne vide) ;
 *  - des **nœuds de jeton** (classes de style : `strong`, `hmd-indented-code`, `hmd-frontmatter`,
 *    `formatting-header`…), enfants du nœud de ligne s'il existe, sinon du document.
 * Le nom d'un nœud = ses classes **triées**, jointes par « _ » (`formatting_formatting-header_header_header-1`).
 *
 * Conséquences pour nous :
 *  - il n'y a **pas de nœud « bloc de code »** : un code block est une suite de lignes classées
 *    `HyperMD-codeblock` ; un paragraphe ordinaire **n'a aucun nœud** (la ligne n'a pas de classe de ligne) ;
 *  - un callout n'est marqué (`HyperMD-callout`) que sur sa **première** ligne ; ses lignes suivantes
 *    sont de simples lignes de citation (`HyperMD-quote`) : l'adaptateur promeut la citation en callout par
 *    une remontée **textuelle** (`debutCalloutAuDessus`) ;
 *  - les classes se lisent dans le **nom** du nœud (aucune API non publique d'Obsidian n'est utilisée) ;
 *  - un bloc de code indenté n'est signalé que par une classe de jeton (`hmd-indented-code`).
 *
 * ── Garde-fous ─────────────────────────────────────────────────────────────────────────────────────
 *  - arbre pas encore analysé jusqu'à la ligne (`syntaxTreeAvailable`, analyse incrémentale) → la chaîne
 *    contient `"inconnu"` : la whitelist **refuse** ;
 *  - classe de ligne inconnue (`HyperMD-…` que nous ne connaissons pas : dérive d'Obsidian) → `"inconnu"` ;
 *  - classe de jeton inconnue → `"inline"` (transparent : les jetons sont un vocabulaire ouvert).
 */
import { syntaxTree, syntaxTreeAvailable } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";

/** Nœud abstrait de l'arbre : indépendant des noms d'Obsidian. */
export interface NoeudSyntaxe {
	/** Nom abstrait (voir `NOMS_ABSTRAITS`) ; les tests peuvent en fabriquer d'autres. */
	nom: string;
	de: number;
	à: number;
	enfants: NoeudSyntaxe[];
	/**
	 * Jeton de style **en ligne** (`inline-code`, `$math$`, formatage de titre…) : il peut couvrir
	 * toute la ligne sans pour autant décrire la ligne. Les nœuds de ligne (fence, bloc `$$`…) et les
	 * jetons de bloc (`hmd-indented-code`, frontmatter) ne le portent pas.
	 */
	jeton?: true;
}

/** Liste fermée des noms que l'adaptateur produit. */
export const NOMS_ABSTRAITS = [
	"document",
	"paragraphe",
	"titre",
	"liste",
	"citation",
	"callout",
	"code",
	"tableau",
	"math",
	"frontmatter",
	"separateur",
	"inline",
	"inconnu",
] as const;
export type NomAbstrait = (typeof NOMS_ABSTRAITS)[number];

/** Noms de blocs « feuille » : un bloc de texte, de code, de tableau… (pas un conteneur ni un jeton). */
const FEUILLES: ReadonlySet<NomAbstrait> = new Set([
	"paragraphe",
	"titre",
	"code",
	"tableau",
	"math",
	"separateur",
	"frontmatter",
	"inconnu",
]);

/** Classes d'un nom de nœud d'Obsidian (jointure par « _ »). */
export function classesDuNom(nom: string): string[] {
	return nom.split("_").filter((classe) => classe !== "");
}

function commencePar(classes: ReadonlySet<string>, prefixe: string): boolean {
	for (const classe of classes) if (classe.startsWith(prefixe)) return true;
	return false;
}

/** Nœud de ligne (classes de ligne) → conteneurs puis blocs, de l'extérieur vers l'intérieur. */
function normaliserLigne(classes: ReadonlySet<string>): NomAbstrait[] {
	const resultat: NomAbstrait[] = [];
	let connu = false;

	if (classes.has("HyperMD-callout") || classes.has("hmd-callout")) {
		resultat.push("callout");
		connu = true;
	} else if (commencePar(classes, "HyperMD-quote")) {
		resultat.push("citation");
		connu = true;
	}
	if (commencePar(classes, "HyperMD-list-line") || classes.has("HyperMD-task-line")) {
		resultat.push("liste");
		connu = true;
	}

	let feuille = false;
	const poser = (nom: NomAbstrait): void => {
		resultat.push(nom);
		feuille = true;
		connu = true;
	};
	if (commencePar(classes, "HyperMD-codeblock")) poser("code");
	if (commencePar(classes, "HyperMD-table")) poser("tableau");
	if (commencePar(classes, "HyperMD-math")) poser("math");
	if (commencePar(classes, "HyperMD-header")) poser("titre");
	if (commencePar(classes, "HyperMD-hr")) poser("separateur");

	if (!connu) {
		// Seul `HyperMD-footnote` (définition de note de bas de page) arrive ici : du texte ordinaire.
		// Une classe `HyperMD-…` hors familles connues a déjà été refusée par `normaliserNoeud`.
		return classes.has("HyperMD-footnote") ? ["paragraphe"] : ["inconnu"];
	}
	if (!feuille) resultat.push("paragraphe");
	return resultat;
}

/** Nœud de jeton (classes de style) → nom abstrait, et s'il s'agit d'un jeton **en ligne**. */
function normaliserJetonDetail(classes: ReadonlySet<string>): { nom: NomAbstrait; jeton: boolean } {
	// Jetons de bloc : ils décrivent leur ligne (frontmatter, code indenté), pas un style en ligne.
	if (classes.has("hmd-frontmatter")) return { nom: "frontmatter", jeton: false };
	if (classes.has("hmd-indented-code") || classes.has("hmd-codeblock")) return { nom: "code", jeton: false };
	if (classes.has("inline-code")) return { nom: "code", jeton: true };
	for (const classe of classes) {
		if (/^(?:formatting-)?math(?:-|$)/.test(classe)) return { nom: "math", jeton: true };
	}
	if (classes.has("hmd-callout")) return { nom: "callout", jeton: true };
	for (const classe of classes) {
		if (classe === "header" || /^(?:formatting-)?header-\d/.test(classe) || classe === "formatting-header") return { nom: "titre", jeton: true };
	}
	return { nom: "inline", jeton: true };
}

/**
 * Familles de classes de **ligne** connues (préfixes) : la liste complète des classes `HyperMD-…` lues
 * dans Obsidian 1.15.1 (codeblock, header, list-line, task-line, quote, callout, table, math, hr,
 * footnote, avec leurs variantes numérotées ou de fond). Toute autre classe `HyperMD-…` est une dérive
 * d'Obsidian : le nœud devient `inconnu`, **même combiné à des classes connues**.
 */
const FAMILLES_LIGNE: readonly string[] = [
	"HyperMD-codeblock",
	"HyperMD-header",
	"HyperMD-list-line",
	"HyperMD-task-line",
	"HyperMD-quote",
	"HyperMD-callout",
	"HyperMD-table",
	"HyperMD-math",
	"HyperMD-hr",
	"HyperMD-footnote",
];

/**
 * Nom de nœud d'Obsidian → noms abstraits (et marque des jetons en ligne), du plus extérieur au plus
 * intérieur. Un nœud de ligne peut en produire plusieurs (une ligne de code dans une citation :
 * citation, code).
 */
function normaliserNoeudDetail(nom: string): { nom: NomAbstrait; jeton: boolean }[] {
	if (nom === "Document") return [{ nom: "document", jeton: false }];
	const classes = new Set(classesDuNom(nom));
	if (classes.size === 0) return [{ nom: "inline", jeton: true }];
	let ligne = false;
	for (const classe of classes) {
		if (!classe.startsWith("HyperMD-")) continue;
		// Une seule classe de ligne hors familles connues suffit : refus du nœud entier.
		if (!FAMILLES_LIGNE.some((famille) => classe.startsWith(famille))) return [{ nom: "inconnu", jeton: false }];
		ligne = true;
	}
	return ligne ? normaliserLigne(classes).map((n) => ({ nom: n, jeton: false })) : [normaliserJetonDetail(classes)];
}

/** Nom de nœud d'Obsidian → noms abstraits, du plus extérieur au plus intérieur. */
export function normaliserNoeud(nom: string): NomAbstrait[] {
	return normaliserNoeudDetail(nom).map((detail) => detail.nom);
}

/** Remontée maximale (en lignes) pour retrouver l'en-tête d'un callout. */
const REMONTEE_MAX = 2000;

const LIGNE_CITATION = /^\s*>/;
const ENTETE_CALLOUT = /^\s*>\s*\[!/;

/**
 * Vrai si la ligne `numero` (1-based) appartient à un bloc de citation contigu dont la **première**
 * ligne est un en-tête de callout (`> [!note]`). Remontée textuelle bornée : au-delà de
 * {@link REMONTEE_MAX} lignes, répond faux (la ligne reste alors une citation, ce que la whitelist autorise).
 */
export function debutCalloutAuDessus(doc: { line(n: number): { text: string } }, numero: number): boolean {
	if (!LIGNE_CITATION.test(doc.line(numero).text)) return false;
	let n = numero;
	const plancher = Math.max(1, numero - REMONTEE_MAX);
	while (n > 1 && LIGNE_CITATION.test(doc.line(n - 1).text)) {
		n--;
		if (n < plancher) return false;
	}
	return ENTETE_CALLOUT.test(doc.line(n).text);
}

/** Nœud abstrait ; `jeton` marque un jeton de style en ligne (voir `NoeudSyntaxe.jeton`). */
function noeud(nom: string, de: number, a: number, jeton = false): NoeudSyntaxe {
	return jeton ? { nom, de, à: a, enfants: [], jeton: true } : { nom, de, à: a, enfants: [] };
}

/** Chaîne `racine → … → dernier` : chaque nœud a au plus un enfant. */
function chainer(noeuds: NoeudSyntaxe[]): NoeudSyntaxe {
	const [racine, ...suite] = noeuds;
	if (racine === undefined) throw new Error("chaîne vide"); // jamais : la racine est toujours là
	let courant = racine;
	for (const suivant of suite) {
		courant.enfants.push(suivant);
		courant = suivant;
	}
	return racine;
}

/** Nœud de l'arbre tel que Lezer le présente (nom, bornes et profondeur), avant traduction. */
interface NoeudBrut {
	readonly name: string;
	readonly from: number;
	readonly to: number;
	/** Profondeur dans le parcours : 0 pour `Document`, 1 pour ses enfants… */
	readonly profondeur: number;
}

function positionDansDocument(pos: number, longueur: number): number {
	return Math.min(Math.max(Number.isFinite(pos) ? Math.trunc(pos) : 0, 0), longueur);
}

/**
 * Chaîne des nœuds abstraits à `pos`, à partir des nœuds de l'arbre qui touchent sa ligne (dans
 * l'ordre du parcours). Sont retenus : les nœuds qui couvrent toute la ligne (conteneurs et blocs) et
 * ceux (jetons) qui touchent `pos` (bornes incluses : le caractère juste avant ou juste après).
 *
 * Le parcours d'origine **élaguait** les sous-arbres d'un nœud non retenu (`return false`) : un nœud
 * n'est donc retenu que si tous ses ancêtres le sont aussi. La profondeur de chaque nœud permet de
 * reproduire cette règle sur une liste plate (les nœuds arrivent en pré-ordre).
 */
function chaineALaPosition(etat: EditorState, pos: number, bruts: readonly NoeudBrut[]): NoeudSyntaxe {
	const doc = etat.doc;
	const p = positionDansDocument(pos, doc.length);
	const ligne = doc.lineAt(p);
	const racine = noeud("document", 0, doc.length);

	if (!syntaxTreeAvailable(etat, ligne.to)) {
		return chainer([racine, noeud("inconnu", ligne.from, ligne.to)]);
	}

	const noeuds: NoeudSyntaxe[] = [racine];
	/** Profondeur → le nœud le plus récent à cette profondeur a-t-il été retenu ? */
	const retenus: boolean[] = [];
	for (const n of bruts) {
		if (n.name === "Document") continue;
		const parentRetenu = n.profondeur <= 1 || retenus[n.profondeur - 1] === true;
		const couvreLaLigne = n.from <= ligne.from && n.to >= ligne.to;
		const touchePos = n.from <= p && p <= n.to;
		const retenu = parentRetenu && (couvreLaLigne || touchePos);
		retenus[n.profondeur] = retenu;
		if (!retenu) continue;
		for (const nom of normaliserNoeudDetail(n.name)) noeuds.push(noeud(nom.nom, n.from, n.to, nom.jeton));
	}

	// Une ligne ordinaire n'a aucun nœud de bloc : c'est un paragraphe (inséré avant les jetons).
	if (!noeuds.some((n) => FEUILLES.has(n.nom as NomAbstrait))) {
		const premierJeton = noeuds.findIndex((n) => n.nom === "inline");
		noeuds.splice(premierJeton === -1 ? noeuds.length : premierJeton, 0, noeud("paragraphe", ligne.from, ligne.to));
	}

	// Corps d'un callout : de simples lignes de citation pour Obsidian.
	if (noeuds.some((n) => n.nom === "citation") && !noeuds.some((n) => n.nom === "callout")) {
		if (debutCalloutAuDessus(doc, ligne.number)) {
			const citation = noeuds.find((n) => n.nom === "citation");
			if (citation) citation.nom = "callout";
		}
	}

	return chainer(noeuds);
}

/**
 * Enveloppe `syntaxTree(state)` : renvoie, pour une position, la **chaîne** des nœuds abstraits qui la
 * concernent, de la racine (`document`) au plus profond. Ne lève jamais ; une position hors du
 * document est ramenée dedans.
 *
 * Chaque lecture reparcourt l'arbre depuis sa racine (le parcours de Lezer commence au début du
 * document) : parfait pour une lecture ponctuelle — le menu slash en fait deux ou trois —, pas pour
 * lire les lignes d'un bloc long, d'où {@link adapterArbreEnSerie}.
 */
export function adapterArbre(state: EditorState): (pos: number) => NoeudSyntaxe {
	const arbre = syntaxTree(state);
	const doc = state.doc;

	return (pos: number): NoeudSyntaxe => {
		const p = positionDansDocument(pos, doc.length);
		const ligne = doc.lineAt(p);
		// Une ligne vide porte un nœud de longueur nulle, où `resolve` n'entre pour aucun `side` :
		// d'où le parcours de la ligne entière.
		const bruts: NoeudBrut[] = [];
		let profondeur = -1;
		arbre.iterate({
			from: ligne.from,
			to: ligne.to,
			enter: (n) => {
				profondeur++;
				if (n.name !== "Document") bruts.push({ name: n.name, from: n.from, to: n.to, profondeur });
				return undefined;
			},
			leave: () => {
				profondeur--;
			},
		});
		return chaineALaPosition(state, p, bruts);
	};
}

/** Nombre de lignes d'une fenêtre de la lecture en série. */
const TAILLE_FENETRE = 256;

/**
 * Comme {@link adapterArbre}, pour lire **beaucoup de positions d'un même état** — les lignes d'un
 * bloc (poignées, drag). L'arbre y est lu par fenêtres de lignes : un seul parcours par fenêtre,
 * gardé en mémoire pour cet arbre (un changement de document donne un autre arbre, donc une autre
 * lecture). Position par position, le résultat est celui d'`adapterArbre`.
 */
export function adapterArbreEnSerie(state: EditorState): (pos: number) => NoeudSyntaxe {
	const arbre = syntaxTree(state);
	const doc = state.doc;
	/** Index de fenêtre → nœuds de chaque ligne, dans l'ordre du parcours. */
	const fenetres = new Map<number, Map<number, NoeudBrut[]>>();

	/** Parcourt une fenêtre de lignes une fois et range chaque nœud sous toutes les lignes qu'il touche. */
	const lire = (index: number): Map<number, NoeudBrut[]> => {
		const premiere = index * TAILLE_FENETRE + 1;
		const derniere = Math.min(premiere + TAILLE_FENETRE - 1, doc.lines);
		const de = doc.line(premiere).from;
		const à = doc.line(derniere).to;
		const lues = new Map<number, NoeudBrut[]>();
		// Intersection des lignes touchées par la chaîne d'ancêtres : `iterate({from, to})` n'entre dans
		// un nœud que si tous ses ancêtres touchent la ligne aussi ; la lecture en série doit donc
		// n'attribuer un nœud à une ligne que si cette intersection la contient (voir le test
		// d'équivalence, jeton qui déborde de sa ligne).
		const bornes: Array<readonly [number, number]> = [];
		let profondeur = -1;
		arbre.iterate({
			from: de,
			to: à,
			enter: (n) => {
				profondeur++;
				const parent = bornes.at(-1) ?? ([1, doc.lines] as const);
				const premier = doc.lineAt(Math.min(Math.max(n.from, 0), doc.length)).number;
				const dernier = doc.lineAt(Math.min(Math.max(n.to, 0), doc.length)).number;
				const b = [Math.max(parent[0], premier), Math.min(parent[1], dernier)] as const;
				bornes.push(b);
				if (n.name !== "Document" && b[0] <= b[1]) {
					const brut = { name: n.name, from: n.from, to: n.to, profondeur };
					for (let numero = Math.max(b[0], premiere); numero <= Math.min(b[1], derniere); numero++) {
						const bruts = lues.get(numero);
						if (bruts) bruts.push(brut);
						else lues.set(numero, [brut]);
					}
				}
				return undefined;
			},
			leave: () => {
				bornes.pop();
				profondeur--;
			},
		});
		fenetres.set(index, lues);
		return lues;
	};

	return (pos: number): NoeudSyntaxe => {
		const p = positionDansDocument(pos, doc.length);
		const ligne = doc.lineAt(p);
		const index = Math.floor((ligne.number - 1) / TAILLE_FENETRE);
		const bruts = (fenetres.get(index) ?? lire(index)).get(ligne.number);
		// Ligne sans nœud dans sa fenêtre : un paragraphe, comme pour la lecture simple.
		return chaineALaPosition(state, p, bruts ?? []);
	};
}
