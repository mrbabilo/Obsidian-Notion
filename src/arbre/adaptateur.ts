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

/** Nœud de jeton (classes de style) → un seul nom. */
function normaliserJeton(classes: ReadonlySet<string>): NomAbstrait {
	if (classes.has("hmd-frontmatter")) return "frontmatter";
	if (classes.has("hmd-indented-code") || classes.has("hmd-codeblock") || classes.has("inline-code")) return "code";
	for (const classe of classes) {
		if (/^(?:formatting-)?math(?:-|$)/.test(classe)) return "math";
	}
	if (classes.has("hmd-callout")) return "callout";
	for (const classe of classes) {
		if (classe === "header" || /^(?:formatting-)?header-\d/.test(classe) || classe === "formatting-header") return "titre";
	}
	return "inline";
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
 * Nom de nœud d'Obsidian → noms abstraits, du plus extérieur au plus intérieur.
 * Un nœud de ligne peut en produire plusieurs (une ligne de code dans une citation : citation, code).
 */
export function normaliserNoeud(nom: string): NomAbstrait[] {
	if (nom === "Document") return ["document"];
	const classes = new Set(classesDuNom(nom));
	if (classes.size === 0) return ["inline"];
	let ligne = false;
	for (const classe of classes) {
		if (!classe.startsWith("HyperMD-")) continue;
		// Une seule classe de ligne hors familles connues suffit : refus du nœud entier.
		if (!FAMILLES_LIGNE.some((famille) => classe.startsWith(famille))) return ["inconnu"];
		ligne = true;
	}
	return ligne ? normaliserLigne(classes) : [normaliserJeton(classes)];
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

function noeud(nom: string, de: number, a: number): NoeudSyntaxe {
	return { nom, de, à: a, enfants: [] };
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

/**
 * Enveloppe `syntaxTree(state)` : renvoie, pour une position, la **chaîne** des nœuds abstraits qui la
 * concernent, de la racine (`document`) au plus profond. Sont retenus : les nœuds qui couvrent toute la
 * ligne de `pos` (conteneurs et blocs) et ceux (jetons) qui touchent `pos` (bornes incluses : le
 * caractère juste avant ou juste après). Ne lève jamais ; une position hors du document est ramenée dedans.
 */
export function adapterArbre(state: EditorState): (pos: number) => NoeudSyntaxe {
	const arbre = syntaxTree(state);
	const doc = state.doc;

	return (pos: number): NoeudSyntaxe => {
		const p = Math.min(Math.max(Number.isFinite(pos) ? Math.trunc(pos) : 0, 0), doc.length);
		const ligne = doc.lineAt(p);
		const racine = noeud("document", 0, doc.length);

		if (!syntaxTreeAvailable(state, ligne.to)) {
			return chainer([racine, noeud("inconnu", ligne.from, ligne.to)]);
		}

		const noeuds: NoeudSyntaxe[] = [racine];
		arbre.iterate({
			from: ligne.from,
			to: ligne.to,
			enter: (n) => {
				if (n.name === "Document") return undefined;
				const couvreLaLigne = n.from <= ligne.from && n.to >= ligne.to;
				const touchePos = n.from <= p && p <= n.to;
				if (!couvreLaLigne && !touchePos) return false;
				for (const nom of normaliserNoeud(n.name)) noeuds.push(noeud(nom, n.from, n.to));
				return undefined;
			},
		});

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
	};
}
