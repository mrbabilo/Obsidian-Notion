/**
 * Fabrique un vrai `EditorState` dont l'arbre syntaxique imite celui d'Obsidian 1.15.1
 * (analyse statique de l'asar, voir docs/superpowers/plans/2026-12-03-noms-noeuds-obsidian.md) :
 *
 *  - un nœud `Document` à la racine ;
 *  - un **nœud de ligne** par ligne qui porte des classes de ligne (`HyperMD-codeblock`…), nommé par
 *    les classes triées et jointes par « _ » ; une ligne sans classe de ligne n'a pas de nœud ;
 *  - des **nœuds de jeton** (`strong`, `hmd-indented-code`, `formatting_formatting-header_…`),
 *    nommés de la même façon, enfants du nœud de ligne s'il existe, sinon du document.
 *
 * Ce module ne sert qu'aux tests de l'adaptateur (`tests/arbre/`) et de la chaîne complète
 * adaptateur → whitelist. Les tests de `whitelist.ts` fabriquent, eux, des `NoeudSyntaxe` abstraits.
 */
import { defineLanguageFacet, Language } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { NodeType, Parser, Tree, type Input, type PartialParse } from "@lezer/common";

export interface JetonSpec {
	/** Offset de début dans la ligne. */
	de: number;
	/** Offset de fin (exclu) dans la ligne. */
	a: number;
	/** Classes du jeton (sans préfixe `line-`). */
	classes: readonly string[];
}

export interface LigneSpec {
	texte: string;
	/** Classes de ligne (sans le préfixe `line-` ni `line-background-`) ; absent = pas de nœud de ligne. */
	classesLigne?: readonly string[];
	jetons?: readonly JetonSpec[];
}

let compteurTypes = 1;
const types = new Map<string, NodeType>();

function typeNomme(nom: string): NodeType {
	let type = types.get(nom);
	if (!type) {
		type = NodeType.define({ id: compteurTypes++, name: nom });
		types.set(nom, type);
	}
	return type;
}

/** Nom de nœud comme le construit Obsidian : classes triées, jointes par « _ ». */
export function nomObsidian(classes: readonly string[]): string {
	return [...classes].sort().join("_");
}

const TYPE_DOCUMENT = NodeType.define({ id: 0, name: "Document", top: true });

function construireArbre(lignes: readonly LigneSpec[]): { doc: string; arbre: Tree } {
	const doc = lignes.map((l) => l.texte).join("\n");
	const enfants: Tree[] = [];
	const positions: number[] = [];
	let debut = 0;
	for (const ligne of lignes) {
		const jetons = (ligne.jetons ?? []).map((j) => ({
			position: j.de,
			arbre: new Tree(typeNomme(nomObsidian(j.classes)), [], [], j.a - j.de),
		}));
		if (ligne.classesLigne && ligne.classesLigne.length > 0) {
			enfants.push(
				new Tree(
					typeNomme(nomObsidian(ligne.classesLigne)),
					jetons.map((j) => j.arbre),
					jetons.map((j) => j.position),
					ligne.texte.length,
				),
			);
			positions.push(debut);
		} else {
			for (const j of jetons) {
				enfants.push(j.arbre);
				positions.push(debut + j.position);
			}
		}
		debut += ligne.texte.length + 1;
	}
	return { doc, arbre: new Tree(TYPE_DOCUMENT, enfants, positions, doc.length) };
}

class AnalyseurFixe extends Parser {
	constructor(private readonly arbre: Tree) {
		super();
	}

	createParse(_entree: Input): PartialParse {
		const arbre = this.arbre;
		return {
			parsedPos: arbre.length,
			stoppedAt: null,
			advance: () => arbre,
			stopAt: () => undefined,
		};
	}
}

/** État dont `syntaxTree()` renvoie un arbre « à la Obsidian » fabriqué à partir des lignes. */
export function etatObsidian(lignes: readonly LigneSpec[]): EditorState {
	const { doc, arbre } = construireArbre(lignes);
	const langage = new Language(defineLanguageFacet(), new AnalyseurFixe(arbre), [], "obsidian-fictif");
	return EditorState.create({ doc, extensions: [langage] });
}

/** Début (offset) de la ligne n (0-based) d'un état fabriqué. */
export function debutDeLigne(etat: EditorState, n: number): number {
	return etat.doc.line(n + 1).from;
}

// ─── Lignes types, avec les classes lues dans Obsidian 1.15.1 ──────────────────────────────────────

const CLASSES_CODE = ["HyperMD-codeblock", "HyperMD-codeblock-bg"];

export const CLASSES = {
	fenceOuverture: [...CLASSES_CODE, "HyperMD-codeblock-begin", "HyperMD-codeblock-begin-bg"],
	fenceContenu: CLASSES_CODE,
	fenceFermeture: [...CLASSES_CODE, "HyperMD-codeblock-end", "HyperMD-codeblock-end-bg"],
	titre: (niveau: number) => ["HyperMD-header", `HyperMD-header-${niveau}`],
	puce: ["HyperMD-list-line", "HyperMD-list-line-1"],
	tache: ["HyperMD-list-line", "HyperMD-list-line-1", "HyperMD-task-line"],
	citation: ["HyperMD-quote", "HyperMD-quote-1"],
	callout: ["HyperMD-callout", "HyperMD-quote", "HyperMD-quote-1"],
	tableau: ["HyperMD-table-1", "HyperMD-table-row", "HyperMD-table-row-0"],
	math: ["HyperMD-math"],
	separateur: ["HyperMD-hr", "HyperMD-hr-bg"],
} as const;

export function ligne(texte: string, classesLigne?: readonly string[], jetons?: readonly JetonSpec[]): LigneSpec {
	return {
		texte,
		...(classesLigne !== undefined && { classesLigne }),
		...(jetons !== undefined && { jetons }),
	};
}
