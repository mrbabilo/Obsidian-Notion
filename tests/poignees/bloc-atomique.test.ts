import { EditorState, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { adapterArbre, adapterArbreEnSerie } from "../../src/arbre/adaptateur";
import { blocAtomique } from "../../src/poignees/bloc-atomique";
import { CLASSES, etatObsidian, etatObsidianVivant, ligne, type LigneSpec } from "../arbre/arbre-obsidian";
import { chaine, n } from "../arbre/noeuds";

/*
 * `blocAtomique` sur arbres fabriqués (brief, étape 1). Deux lectures :
 *  - arbre « à la Obsidian » épinglé (`etatObsidian`) : les classes exactes de chaque ligne ;
 *  - arbre « vivant » (`etatObsidianVivant`) : classé depuis le texte, pour les documents longs.
 * La fonction est pure : elle reçoit la chaîne de la ligne survolée, le document et le lecteur
 * d'arbre, comme l'extension les lui donne.
 */

/**
 * Bloc de la ligne `survolée` (1-based) d'un état, lu comme le fait l'extension : le lecteur en série
 * (`adapterArbreEnSerie`), qui lit les lignes voisines sans repartir de la racine à chacune.
 */
function blocDe(etat: EditorState, survolée: number) {
	const arbre = adapterArbreEnSerie(etat);
	return blocAtomique(arbre(etat.doc.line(survolée).from), etat.doc, arbre);
}

/** Bloc de la ligne `survolée` d'un document à l'arbre vivant. */
function blocDuTexte(doc: string, survolée: number) {
	return blocDe(etatObsidianVivant(doc), survolée);
}

/**
 * Pour un arbre épinglé : `attendus` donne, par numéro de ligne survolée, les lignes `[début, fin]`
 * du bloc attendu (ou `null` : aucune poignée).
 */
function verifier(lignes: readonly LigneSpec[], attendus: Record<number, readonly [number, number] | null>): void {
	const etat = etatObsidian(lignes);
	for (const [survol, plage] of Object.entries(attendus)) {
		const numero = Number(survol);
		const bloc = blocDe(etat, numero);
		if (plage === null) expect(bloc, `ligne ${numero}`).toBeNull();
		else
			expect(bloc, `ligne ${numero}`).toEqual({
				de: etat.doc.line(plage[0]).from,
				à: etat.doc.line(plage[1]).to,
				ligneDebut: plage[0],
				ligneFin: plage[1],
			});
	}
}

describe("blocAtomique — sans document : le nœud fait foi", () => {
	it("un nœud de bloc reconnu renvoie sa propre plage", () => {
		for (const nom of ["paragraphe", "titre", "liste", "citation", "callout", "code", "tableau", "math"]) {
			expect(blocAtomique(n(nom)), nom).toEqual({ de: 0, à: 10 });
		}
		// Toute la chaîne : la plage est celle du nœud reçu, quel que soit son niveau.
		expect(blocAtomique(chaine("document", "callout", "paragraphe"))).toEqual({ de: 0, à: 10 });
	});

	it("une ligne vide (nœud de longueur nulle) → null", () => {
		expect(blocAtomique({ nom: "paragraphe", de: 5, à: 5, enfants: [] })).toBeNull();
	});

	it("inconnu, frontmatter, séparateur → null, même combinés à un bloc reconnu", () => {
		for (const refuse of ["inconnu", "frontmatter", "separateur"]) {
			expect(blocAtomique(n(refuse)), refuse).toBeNull();
			expect(blocAtomique(chaine("document", "citation", refuse)), refuse).toBeNull();
			expect(blocAtomique(chaine("document", refuse, "paragraphe")), refuse).toBeNull();
		}
	});

	it("ni la racine seule ni un jeton seul ne forment un bloc", () => {
		expect(blocAtomique(chaine("document"))).toBeNull();
		expect(blocAtomique(chaine("document", "inline"))).toBeNull();
	});
});

describe("blocAtomique — blocs d'une ligne", () => {
	it("un paragraphe est une ligne (aucune classe de ligne) ; deux paragraphes adjacents sont deux blocs", () => {
		verifier([ligne("Premier"), ligne("Deuxième")], { 1: [1, 1], 2: [2, 2] });
	});

	it("un titre est une ligne ; deux titres adjacents restent deux blocs", () => {
		verifier([ligne("# Un", CLASSES.titre(1)), ligne("# Deux", CLASSES.titre(1)), ligne("suite")], { 1: [1, 1], 2: [2, 2], 3: [3, 3] });
	});

	it("survoler le milieu d'une ligne (un jeton) donne le bloc de la ligne entière", () => {
		const etat = etatObsidian([ligne("Un **mot** ici", undefined, [{ de: 3, a: 12, classes: ["formatting", "strong"] }])]);
		const arbre = adapterArbre(etat);
		const Attendu = { de: 0, à: etat.doc.length, ligneDebut: 1, ligneFin: 1 };
		expect(blocAtomique(arbre(0), etat.doc, arbre)).toEqual(Attendu);
		expect(blocAtomique(arbre(8), etat.doc, arbre)).toEqual(Attendu);
	});

	it("une ligne de code en ligne seule est un bloc d'une ligne, comme un paragraphe", () => {
		const etat = etatObsidian([ligne("`x`", undefined, [{ de: 0, a: 3, classes: ["inline-code"] }]), ligne("suite")]);
		expect(blocDe(etat, 1)).toEqual({ de: 0, à: 3, ligneDebut: 1, ligneFin: 1 });
	});
});

describe("blocAtomique — blocs de plusieurs lignes", () => {
	it("un callout est entier : en-tête et corps, depuis n'importe laquelle de ses lignes", () => {
		verifier(
			[ligne("> [!note] Titre", CLASSES.callout), ligne("> corps", CLASSES.citation), ligne("> suite", CLASSES.citation), ligne(""), ligne("après")],
			{ 1: [1, 3], 2: [1, 3], 3: [1, 3], 4: null, 5: [5, 5] },
		);
	});

	it("une citation sans en-tête d'encadré est un bloc, comme un callout", () => {
		verifier([ligne("> a", CLASSES.citation), ligne("> b", CLASSES.citation), ligne("texte")], { 1: [1, 2], 2: [1, 2], 3: [3, 3] });
	});

	it("une fence est entière (ouverture, contenu, ligne vide, fermeture), depuis n'importe laquelle de ses lignes", () => {
		verifier(
			[ligne("```js", CLASSES.fenceOuverture), ligne("const a;", CLASSES.fenceContenu), ligne("", CLASSES.fenceContenu), ligne("```", CLASSES.fenceFermeture), ligne("après")],
			{ 1: [1, 4], 2: [1, 4], 3: null, 4: [1, 4], 5: [5, 5] },
		);
	});

	it("bord de document : une fence non fermée en fin de document va jusqu'au bout, sans saut de ligne final", () => {
		const etat = etatObsidian([ligne("avant"), ligne("```js", CLASSES.fenceOuverture), ligne("let a = 1;", CLASSES.fenceContenu)]);
		expect(blocDe(etat, 2)).toEqual({ de: 6, à: etat.doc.length, ligneDebut: 2, ligneFin: 3 });
		expect(blocDe(etat, 3)).toEqual({ de: 6, à: etat.doc.length, ligneDebut: 2, ligneFin: 3 });
		// Même chose sur l'arbre vivant, en chaîne.
		expect(blocDuTexte("avant\n```js\nlet a = 1;", 3)).toEqual({ de: 6, à: 22, ligneDebut: 2, ligneFin: 3 });
	});

	it("une fence en fin de document fermée, puis un paragraphe collé : deux blocs", () => {
		verifier(
			[ligne("```", CLASSES.fenceOuverture), ligne("x", CLASSES.fenceContenu), ligne("```", CLASSES.fenceFermeture), ligne("Fin")],
			{ 1: [1, 3], 2: [1, 3], 3: [1, 3], 4: [4, 4] },
		);
	});

	it("deux fences adjacentes (sans ligne vide) sont deux blocs", () => {
		const doc = "```js\na\n```\n```js\nb\n```";
		expect(blocDuTexte(doc, 1)).toEqual({ de: 0, à: 11, ligneDebut: 1, ligneFin: 3 });
		expect(blocDuTexte(doc, 3)).toEqual({ de: 0, à: 11, ligneDebut: 1, ligneFin: 3 });
		expect(blocDuTexte(doc, 4)).toEqual({ de: 12, à: 23, ligneDebut: 4, ligneFin: 6 });
		expect(blocDuTexte(doc, 6)).toEqual({ de: 12, à: 23, ligneDebut: 4, ligneFin: 6 });
	});

	it("une fence qui en contient une autre (quatre backticks autour de trois) n'en fait qu'un seul bloc", () => {
		const doc = "````md\n```js\na\n```\n````\naprès";
		for (const survolée of [1, 2, 3, 4, 5]) {
			expect(blocDuTexte(doc, survolée), `ligne ${survolée}`).toEqual({ de: 0, à: 23, ligneDebut: 1, ligneFin: 5 });
		}
		expect(blocDuTexte(doc, 6)).toEqual({ de: 24, à: 29, ligneDebut: 6, ligneFin: 6 });
	});

	it("une ligne de code en ligne après une fence est un bloc à part, pas la fin de la fence (relecture T9)", () => {
		// Un jeton `inline-code` qui occupe toute la largeur ne décrit pas une ligne de fence.
		verifier(
			[
				ligne("```bash", CLASSES.fenceOuverture),
				ligne("npm i", CLASSES.fenceContenu),
				ligne("```", CLASSES.fenceFermeture),
				ligne("`npm run dev`", undefined, [{ de: 0, a: 13, classes: ["inline-code"] }]),
				ligne("après"),
			],
			{ 1: [1, 3], 2: [1, 3], 3: [1, 3], 4: [4, 4], 5: [5, 5] },
		);
	});

	it("une ligne de math en ligne après un bloc `$$` est un bloc à part (relecture T9)", () => {
		verifier(
			[ligne("$$", CLASSES.math), ligne("y", CLASSES.math), ligne("$$", CLASSES.math), ligne("$y$", undefined, [{ de: 0, a: 3, classes: ["math"] }]), ligne("après")],
			{ 1: [1, 3], 2: [1, 3], 3: [1, 3], 4: [4, 4], 5: [5, 5] },
		);
	});

	it("un bloc de code indenté (jeton `hmd-indented-code`, sans classe de ligne) est un bloc entier", () => {
		const indenté = (texte: string): LigneSpec => ligne(`    ${texte}`, undefined, [{ de: 4, a: 4 + texte.length, classes: ["hmd-indented-code"] }]);
		verifier([ligne("avant"), ligne(""), indenté("let a"), indenté("let b"), ligne("après")], { 3: [3, 4], 4: [3, 4], 5: [5, 5] });
	});

	it("un tableau est entier (en-tête, délimiteurs, rangées)", () => {
		verifier(
			[ligne("texte"), ligne("| a | b |", CLASSES.tableau), ligne("| - | - |", CLASSES.tableau), ligne("| c | d |", CLASSES.tableau), ligne("fin")],
			{ 2: [2, 4], 3: [2, 4], 4: [2, 4], 1: [1, 1], 5: [5, 5] },
		);
	});

	it("un bloc de math est entier, ligne vide intérieure comprise", () => {
		verifier([ligne("$$", CLASSES.math), ligne("x", CLASSES.math), ligne("", CLASSES.math), ligne("$$", CLASSES.math), ligne("fin")], { 1: [1, 4], 2: [1, 4], 3: null, 4: [1, 4], 5: [5, 5] });
	});

	it("un bloc placé après un bloc rendu garde les positions du document (le widget ne décale rien)", () => {
		// Comme le live preview d'Obsidian : la fence est remplacée par un widget de bloc (StateField).
		const lignes = [ligne("```button", CLASSES.fenceOuverture), ligne("label: Go", CLASSES.fenceContenu), ligne("```", CLASSES.fenceFermeture), ligne("Après")];
		const deFence = 0;
		const àFence = 23;
		const rendu = StateField.define<DecorationSet>({
			create: () => Decoration.set([Decoration.replace({ block: true }).range(deFence, àFence)]),
			update: (valeur) => valeur,
			provide: (champ) => EditorView.decorations.from(champ),
		});
		const etat = etatObsidian(lignes, rendu);
		expect(etat.doc.sliceString(deFence, àFence)).toBe("```button\nlabel: Go\n```");
		expect(blocDe(etat, 1)).toEqual({ de: deFence, à: àFence, ligneDebut: 1, ligneFin: 3 });
		// Ce que renvoie `posAtCoords` sur la moitié basse du widget : la fin du bloc remplacé.
		expect(blocDe(etat, 3)).toEqual({ de: deFence, à: àFence, ligneDebut: 1, ligneFin: 3 });
		expect(blocDe(etat, 4)).toEqual({ de: 24, à: 29, ligneDebut: 4, ligneFin: 4 });
	});
});

describe("blocAtomique — listes", () => {
	const sousListe = ["HyperMD-list-line", "HyperMD-list-line-2"];
	const continuation = ["HyperMD-list-line", "HyperMD-list-line-nobullet"];

	it("une liste est entière : l'item, ses sous-items et ses lignes de continuation", () => {
		verifier(
			[
				ligne("- a", CLASSES.puce),
				ligne("  - b", sousListe),
				ligne("    - c", ["HyperMD-list-line", "HyperMD-list-line-3"]),
				ligne("  suite de a", continuation),
				ligne("- d", CLASSES.puce),
			],
			{ 1: [1, 5], 2: [1, 5], 3: [1, 5], 4: [1, 5], 5: [1, 5] },
		);
	});

	it("liste suivie d'un paragraphe : la liste s'arrête à la ligne vide", () => {
		verifier([ligne("- a", CLASSES.puce), ligne("- b", CLASSES.puce), ligne(""), ligne("Paragraphe")], { 1: [1, 2], 2: [1, 2], 3: null, 4: [4, 4] });
	});

	it("sans ligne vide, une ligne de texte à racine après la liste est un bloc à part (pas une suite d'item)", () => {
		verifier([ligne("- a", CLASSES.puce), ligne("Paragraphe"), ligne("- b", CLASSES.puce)], { 1: [1, 1], 2: [2, 2], 3: [3, 3] });
	});

	it("une fence à racine juste après un item est un bloc à part ; une fence indentée dans l'item fait partie de la liste", () => {
		const àLaRacine = [ligne("- item", CLASSES.puce), ligne("```js", CLASSES.fenceOuverture), ligne("x", CLASSES.fenceContenu), ligne("```", CLASSES.fenceFermeture)];
		verifier(àLaRacine, { 1: [1, 1], 2: [2, 4], 3: [2, 4], 4: [2, 4] });
		// Les lignes de la fence indentée ne portent pas la classe de liste : l'indentation suffit.
		const indentée = [
			ligne("- item", CLASSES.puce),
			ligne("  ```js", CLASSES.fenceOuverture),
			ligne("  x", CLASSES.fenceContenu),
			ligne("  ```", CLASSES.fenceFermeture),
			ligne("suite"),
		];
		verifier(indentée, { 1: [1, 4], 2: [1, 4], 3: [1, 4], 4: [1, 4], 5: [5, 5] });
	});

	it("listes numérotées et tâches ; une liste en fin de document sans saut de ligne final", () => {
		const doc = "1. un\n2. [ ] deux\n   - trois";
		for (const survolée of [1, 2, 3]) {
			expect(blocDuTexte(doc, survolée), `ligne ${survolée}`).toEqual({ de: 0, à: 28, ligneDebut: 1, ligneFin: 3 });
		}
	});

	it("une liste paresseuse (ligne vide entre deux items) est coupée en deux blocs", () => {
		const doc = "- a\n\n- b";
		expect(blocDuTexte(doc, 1)).toEqual({ de: 0, à: 3, ligneDebut: 1, ligneFin: 1 });
		expect(blocDuTexte(doc, 3)).toEqual({ de: 5, à: 8, ligneDebut: 3, ligneFin: 3 });
	});
});

describe("blocAtomique — conteneurs imbriqués : le bloc est celui du premier niveau", () => {
	it("un callout dans une liste fait partie de l'item, que ses lignes portent ou non la classe de liste", () => {
		const avecListe = [ligne("- item", CLASSES.puce), ligne("  > [!note]", [...CLASSES.puce.slice(0, 1), ...CLASSES.callout]), ligne("  > corps", [...CLASSES.puce.slice(0, 1), ...CLASSES.citation]), ligne("fin")];
		verifier(avecListe, { 1: [1, 3], 2: [1, 3], 3: [1, 3], 4: [4, 4] });
		const sansListe = [ligne("- item", CLASSES.puce), ligne("  > [!note]", CLASSES.callout), ligne("  > corps", CLASSES.citation), ligne("fin")];
		verifier(sansListe, { 1: [1, 3], 2: [1, 3], 3: [1, 3], 4: [4, 4] });
	});

	it("une liste dans un callout fait partie du callout", () => {
		verifier(
			[
				ligne("> [!note]", CLASSES.callout),
				ligne("> - a", [...CLASSES.citation, ...CLASSES.puce]),
				ligne(">   - b", [...CLASSES.citation, "HyperMD-list-line", "HyperMD-list-line-2"]),
				ligne("> fin", CLASSES.citation),
				ligne("dehors"),
			],
			{ 1: [1, 4], 2: [1, 4], 3: [1, 4], 4: [1, 4], 5: [5, 5] },
		);
	});

	it("un callout à racine juste après un item est un bloc à part (il n'est pas indenté dans l'item)", () => {
		verifier([ligne("- item", CLASSES.puce), ligne("> [!note]", CLASSES.callout), ligne("> corps", CLASSES.citation)], { 1: [1, 1], 2: [2, 3], 3: [2, 3] });
	});

	it("une citation paresseuse (ligne sans chevron, classée citation) reste dans le callout", () => {
		verifier(
			[ligne("> [!note]", CLASSES.callout), ligne("> corps", CLASSES.citation), ligne("suite sans chevron", ["HyperMD-quote", "HyperMD-quote-lazy"]), ligne("> fin", CLASSES.citation)],
			{ 1: [1, 4], 2: [1, 4], 3: [1, 4], 4: [1, 4] },
		);
	});
});

describe("blocAtomique — refus : aucune poignée", () => {
	it("une ligne vide, entre deux blocs ou dans une fence, n'a pas de poignée", () => {
		verifier([ligne("a"), ligne(""), ligne("b")], { 2: null });
		verifier([ligne("```", CLASSES.fenceOuverture), ligne("", CLASSES.fenceContenu), ligne("```", CLASSES.fenceFermeture)], { 2: null });
		// Une ligne de blancs seulement est vide.
		expect(blocDuTexte("a\n   \nb", 2)).toBeNull();
	});

	it("frontmatter, séparateur, classe inconnue, arbre absent", () => {
		const frontmatter = [ligne("---", undefined, [{ de: 0, a: 3, classes: ["hmd-frontmatter"] }]), ligne("titre: x", undefined, [{ de: 0, a: 8, classes: ["hmd-frontmatter"] }]), ligne("---", undefined, [{ de: 0, a: 3, classes: ["hmd-frontmatter"] }])];
		verifier(frontmatter, { 1: null, 2: null, 3: null });
		verifier([ligne("texte"), ligne("---", CLASSES.separateur), ligne("autre")], { 1: [1, 1], 2: null, 3: [3, 3] });
		// La ligne du dessous, dans la même suite, est privée de poignée aussi (voir « arbre partiellement analysé »).
		verifier([ligne("texte", ["HyperMD-nouveau-venu"]), ligne(""), ligne("autre")], { 1: null, 3: [3, 3] });
		// Sans langage, l'arbre n'est pas disponible : l'adaptateur répond « inconnu ».
		const sansArbre = EditorState.create({ doc: "une ligne" });
		const lecteur = adapterArbre(sansArbre);
		expect(blocAtomique(lecteur(0), sansArbre.doc, lecteur)).toBeNull();
	});

	it("un bloc HTML natif (rendu par Obsidian, que son arbre ne signale pas) n'a pas de poignée, sur aucune de ses lignes", () => {
		const html = '<div class="carte">\n  <p>Du texte</p>\n</div>';
		for (const survolée of [1, 2, 3]) {
			expect(blocDuTexte(html, survolée), `ligne ${survolée}`).toBeNull();
			// Idem sur un arbre épinglé sans classe (ce que produit l'arbre d'Obsidian).
			const etat = etatObsidian(html.split("\n").map((texte) => ligne(texte)));
			expect(blocDe(etat, survolée), `épinglé, ligne ${survolée}`).toBeNull();
		}
		// Un commentaire HTML ou une déclaration compte aussi.
		expect(blocDuTexte("<!-- une note -->", 1)).toBeNull();
		expect(blocDuTexte("<!DOCTYPE html>", 1)).toBeNull();
		// Un lien automatique `<https://…>` n'est pas du HTML.
		expect(blocDuTexte("<https://example.com>", 1)).toEqual({ de: 0, à: 21, ligneDebut: 1, ligneFin: 1 });
		// Du HTML en ligne dans un paragraphe reste un paragraphe.
		expect(blocDuTexte("un <b>mot</b>", 1)).toEqual({ de: 0, à: 13, ligneDebut: 1, ligneFin: 1 });
		// Une ligne qui *commence* par une balise complète est tenue pour du HTML (prudence, même en ligne).
		expect(blocDuTexte("<kbd>Ctrl</kbd> puis", 1)).toBeNull();
	});
});

describe("blocAtomique — arbre partiellement analysé : jamais un bloc tronqué", () => {
	const opaque = ["HyperMD-nouveau-venu"]; // Une classe que nous ne connaissons pas : même effet qu'une zone non analysée (« inconnu »).

	it("une ligne opaque dans la suite au-dessus du bloc → null", () => {
		verifier([ligne("x", opaque), ligne("- a", CLASSES.puce), ligne("- b", CLASSES.puce)], { 2: null, 3: null, 1: null });
	});

	it("une ligne opaque juste après la fin du bloc → null (la vraie fin est inconnue)", () => {
		verifier([ligne("```js", CLASSES.fenceOuverture), ligne("a", CLASSES.fenceContenu), ligne("b", opaque)], { 1: null, 2: null });
	});

	it("une ligne vide opaque ne prolonge pas la suite : le bloc au-dessus reste entier", () => {
		verifier([ligne("- a", CLASSES.puce), ligne("", opaque), ligne("- b", CLASSES.puce)], { 1: [1, 1], 3: [3, 3] });
	});

	it("un séparateur ou du frontmatter connus terminent proprement le bloc voisin", () => {
		verifier([ligne("```", CLASSES.fenceOuverture), ligne("a", CLASSES.fenceContenu), ligne("---", CLASSES.separateur)], { 1: [1, 2], 2: [1, 2], 3: null });
	});
});

describe("blocAtomique — sans lecteur d'arbre : le texte seul étend les blocs", () => {
	const seul = (lignes: readonly string[], survolée: number) => {
		const etat = etatObsidianVivant(lignes.join("\n"));
		const arbre = adapterArbre(etat);
		// La chaîne de la ligne survolée est lue, celles de ses voisines non.
		return blocAtomique(arbre(etat.doc.line(survolée).from), etat.doc);
	};

	it("une liste s'étend par les marqueurs et l'indentation ; une fence, elle, reste réduite à sa ligne", () => {
		expect(seul(["- a", "  - b", "- c"], 2)).toEqual({ de: 0, à: 13, ligneDebut: 1, ligneFin: 3 });
		expect(seul(["```js", "a", "```"], 2)).toEqual({ de: 6, à: 7, ligneDebut: 2, ligneFin: 2 });
		expect(seul(["```js", "a", "```"], 1)).toEqual({ de: 0, à: 5, ligneDebut: 1, ligneFin: 1 });
	});
});

describe("blocAtomique — coût", () => {
	it("une fence de 2 000 lignes : lecture bornée par la longueur du bloc", () => {
		const lignes = Array.from({ length: 2000 }, (_, i) =>
			ligne("const variable = valeur;".repeat(2), i === 0 ? CLASSES.fenceOuverture : i === 1999 ? CLASSES.fenceFermeture : CLASSES.fenceContenu),
		);
		const etat = etatObsidian(lignes);
		const debut = performance.now();
		const bloc = blocDe(etat, 1500);
		const duree = performance.now() - debut;
		expect(bloc).toEqual({ de: 0, à: etat.doc.length, ligneDebut: 1, ligneFin: 2000 });
		// Large : borne un ordre de grandeur (la lecture suit le bloc, jamais le document entier).
		expect(duree).toBeLessThan(100);
	});
});
