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
 * Ce module ne sert qu'aux tests de l'adaptateur (`tests/arbre/`), de la chaîne complète
 * adaptateur → whitelist et du menu slash (`tests/slash/`). Les tests de `whitelist.ts` fabriquent,
 * eux, des `NoeudSyntaxe` abstraits.
 */
import { defineLanguageFacet, Language } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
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
export function etatObsidian(lignes: readonly LigneSpec[], extensions: Extension = []): EditorState {
	const { doc, arbre } = construireArbre(lignes);
	const langage = new Language(defineLanguageFacet(), new AnalyseurFixe(arbre), [], "obsidian-fictif");
	return EditorState.create({ doc, extensions: [langage, extensions] });
}

// ─── Arbre « vivant » : classé depuis le texte, à chaque analyse ────────────────────────────────

interface EtatFences {
	/** Caractère et longueur de la fence ouverte (` ``` `, `~~~`…) ; `null` hors fence. */
	ouverte: string | null;
}

/**
 * Classes de ligne d'une ligne de texte, comme Obsidian les pose (simplifié) : fences suivies d'une
 * ligne à l'autre, titre, tâche, liste, citation et en-tête d'encadré, tableau, séparateur — cumulées
 * pour une citation qui contient l'un d'eux. `undefined` : paragraphe ordinaire (aucun nœud de ligne).
 */
function classesVivantes(lignes: readonly string[], numero: number, fences: EtatFences): readonly string[] | undefined {
	const ligne = lignes[numero] ?? "";
	let suite = ligne;
	let conteneurs: string[] = [];
	if (/^ {0,3}[ \t]*>/.test(suite)) {
		conteneurs = [...CLASSES.citation];
		suite = suite.replace(/^ {0,3}[ \t]*>[ \t]?/, "");
	}
	if (fences.ouverte !== null) {
		const fermeture = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(suite);
		if (fermeture && fermeture[1]![0] === fences.ouverte[0] && fermeture[1]!.length >= fences.ouverte.length) {
			fences.ouverte = null;
			return [...conteneurs, ...CLASSES.fenceFermeture];
		}
		return [...conteneurs, ...CLASSES.fenceContenu];
	}
	const ouverture = /^ {0,3}(`{3,}|~{3,}).*$/.exec(suite);
	if (ouverture) {
		fences.ouverte = ouverture[1]!;
		return [...conteneurs, ...CLASSES.fenceOuverture];
	}
	if (conteneurs.length > 0 && /^\[![^\]]*\]/.test(suite)) return ["HyperMD-callout", ...CLASSES.citation];
	if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/.test(suite)) return [...conteneurs, ...CLASSES.separateur];
	// Tableau : une ligne à barres suivie d'une ligne de délimiteurs, puis ses lignes à barres.
	const rangée = /^\|.*\|[ \t]*$/.test(suite);
	const delimitateurs = (suivante: string | undefined): boolean => suivante !== undefined && /^\|?[ \t:|-]+\|?[ \t]*$/.test(suivante) && suivante.includes("-");
	if (rangée && (delimitateurs(lignes[numero + 1]) || estTableau(lignes, numero - 1, delimitateurs))) return [...conteneurs, ...CLASSES.tableau];
	const titre = /^ {0,3}(#{1,6})(?:[ \t]|$)/.exec(suite);
	if (titre) return [...conteneurs, ...CLASSES.titre(titre[1]!.length)];
	// Ligne de continuation d'un item (indentée, sans marqueur) sous une liste.
	if (/^[ \t]+\S/.test(ligne) && precedentDansUneListe(lignes, numero - 1)) return CONTINUATION_LISTE;
	if (/^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[[^\]]\](?:[ \t]|$)/.test(suite)) return [...conteneurs, "HyperMD-task-line", ...CLASSES.puce];
	if (/^[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/.test(suite)) return [...conteneurs, ...CLASSES.puce];
	return conteneurs.length > 0 ? conteneurs : undefined;
}

const CONTINUATION_LISTE = ["HyperMD-list-line", "HyperMD-list-line-nobullet"];

/** Vrai si la ligne `numero` est un item de liste ou sa suite (remontée bornée à la première ligne non indentée). */
function precedentDansUneListe(lignes: readonly string[], numero: number): boolean {
	for (let n = numero; n >= 0; n--) {
		const texte = lignes[n];
		if (texte === undefined || texte.trim() === "") return false;
		if (/^[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/.test(texte)) return true;
		if (!/^[ \t]+\S/.test(texte)) return false;
	}
	return false;
}

/** Vrai si la ligne `numero` fait partie d'un tableau (en-tête suivi de ses rangées, vides comprises). */
function estTableau(lignes: readonly string[], numero: number, delimitateurs: (suivante: string | undefined) => boolean): boolean {
	for (let n = numero; n >= 0; n--) {
		const texte = lignes[n];
		if (texte === undefined || texte.trim() === "") return false;
		if (delimitateurs(lignes[n + 1])) return true;
		if (!/^\|.*\|[ \t]*$/.test(texte)) return false;
	}
	return false;
}

class AnalyseurVivant extends Parser {
	createParse(input: Input): PartialParse {
		// L'entrée couvre la plage analysée (tout le document ici) : les positions sont relatives à son début.
		const fences: EtatFences = { ouverte: null };
		const texte = input.read(0, input.length).split("\n");
		const lignes: LigneSpec[] = texte.map((ligne, numero) => {
			const classesLigne = classesVivantes(texte, numero, fences);
			return classesLigne === undefined ? { texte: ligne } : { texte: ligne, classesLigne };
		});
		const arbre = construireArbre(lignes).arbre;
		return {
			parsedPos: arbre.length,
			stoppedAt: null,
			advance: () => arbre,
			stopAt: () => undefined,
		};
	}
}

/**
 * État dont l'arbre « à la Obsidian » suit le texte : à chaque analyse, les classes de ligne sont
 * relues depuis le document. Pour les scénarios où l'on tape (le menu s'ouvre, la coche change de
 * ligne) ; pour épingler des classes exactes, préférer {@link etatObsidian}.
 */
export function etatObsidianVivant(doc: string, extensions: Extension = []): EditorState {
	const langage = new Language(defineLanguageFacet(), new AnalyseurVivant(), [], "obsidian-fictif-vivant");
	return EditorState.create({ doc, extensions: [langage, extensions] });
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
