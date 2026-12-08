import { markdown } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import {
	adapterArbre,
	adapterArbreEnSerie,
	classesDuNom,
	debutCalloutAuDessus,
	NOMS_ABSTRAITS,
	normaliserNoeud,
	type NoeudSyntaxe,
} from "../../src/arbre/adaptateur";
import { CLASSES, debutDeLigne, etatObsidian, etatObsidianVivant, ligne, nomObsidian, type LigneSpec } from "./arbre-obsidian";

/** Noms de la chaîne, de la racine au bout. */
function noms(racine: NoeudSyntaxe): string[] {
	const resultat: string[] = [];
	for (let n: NoeudSyntaxe | undefined = racine; n; n = n.enfants[0]) resultat.push(n.nom);
	return resultat;
}

function dernier(racine: NoeudSyntaxe): NoeudSyntaxe {
	let n = racine;
	while (n.enfants[0]) n = n.enfants[0];
	return n;
}

describe("classesDuNom", () => {
	it("découpe un nom Obsidian en classes (jointure par « _ »)", () => {
		expect(classesDuNom("formatting_formatting-header_header_header-1")).toEqual([
			"formatting",
			"formatting-header",
			"header",
			"header-1",
		]);
		expect(classesDuNom("")).toEqual([]);
	});
});

describe("normaliserNoeud — noms de nœuds d'Obsidian 1.15.1 vers noms abstraits", () => {
	const n = (classes: readonly string[]): string[] => normaliserNoeud(nomObsidian(classes));

	it("racine", () => {
		expect(normaliserNoeud("Document")).toEqual(["document"]);
	});

	it("code block : fence (ouverture, contenu, fermeture) et bloc indenté", () => {
		expect(n(CLASSES.fenceOuverture)).toEqual(["code"]);
		expect(n(CLASSES.fenceContenu)).toEqual(["code"]);
		expect(n(CLASSES.fenceFermeture)).toEqual(["code"]);
		expect(n(["hmd-indented-code"])).toEqual(["code"]);
		expect(n(["hmd-codeblock", "keyword"])).toEqual(["code"]);
		expect(n(["inline-code"])).toEqual(["code"]);
	});

	it("tableau", () => {
		expect(n(CLASSES.tableau)).toEqual(["tableau"]);
		expect(n(["HyperMD-table-2", "HyperMD-table-row", "HyperMD-table-row-3", "HyperMD-table-rtl"])).toEqual(["tableau"]);
	});

	it("formules : bloc $$ (classe de ligne) et jetons math", () => {
		expect(n(CLASSES.math)).toEqual(["math"]);
		expect(n(["math"])).toEqual(["math"]);
		expect(n(["formatting", "formatting-math", "formatting-math-begin", "math"])).toEqual(["math"]);
	});

	it("frontmatter", () => {
		expect(n(["hmd-frontmatter"])).toEqual(["frontmatter"]);
		expect(n(["hmd-frontmatter", "atom"])).toEqual(["frontmatter"]);
	});

	it("titre, séparateur, note de bas de page", () => {
		expect(n(CLASSES.titre(2))).toEqual(["titre"]);
		expect(n(["HyperMD-header-line", "HyperMD-header-line-1"])).toEqual(["titre"]);
		expect(normaliserNoeud("formatting_formatting-header_formatting-header-1_header_header-1")).toEqual(["titre"]);
		expect(n(CLASSES.separateur)).toEqual(["separateur"]);
		expect(n(["HyperMD-footnote"])).toEqual(["paragraphe"]);
	});

	it("conteneurs : citation, callout, liste, tâche — du plus extérieur au plus intérieur", () => {
		expect(n(CLASSES.citation)).toEqual(["citation", "paragraphe"]);
		expect(n(CLASSES.callout)).toEqual(["callout", "paragraphe"]);
		expect(n(CLASSES.puce)).toEqual(["liste", "paragraphe"]);
		expect(n(CLASSES.tache)).toEqual(["liste", "paragraphe"]);
		expect(n(["HyperMD-list-line", "HyperMD-list-line-1", "HyperMD-list-line-nobullet"])).toEqual(["liste", "paragraphe"]);
		expect(n([...CLASSES.citation, ...CLASSES.fenceContenu])).toEqual(["citation", "code"]);
		expect(n([...CLASSES.puce, ...CLASSES.fenceContenu])).toEqual(["liste", "code"]);
		expect(n([...CLASSES.callout, ...CLASSES.tableau])).toEqual(["callout", "tableau"]);
	});

	it("jeton inline ordinaire → inline (transparent) ; classe de ligne inconnue → inconnu", () => {
		expect(n(["strong"])).toEqual(["inline"]);
		expect(n(["em", "strong"])).toEqual(["inline"]);
		expect(n(["hashtag", "meta"])).toEqual(["inline"]);
		expect(n(["HyperMD-nouveau-venu"])).toEqual(["inconnu"]);
	});

	it("classe de ligne inconnue COMBINÉE à des classes connues → inconnu (un seul refus suffit)", () => {
		expect(n([...CLASSES.citation, "HyperMD-nouveau-venu"])).toEqual(["inconnu"]);
		expect(n([...CLASSES.callout, "HyperMD-a-venir"])).toEqual(["inconnu"]);
		expect(n([...CLASSES.puce, ...CLASSES.fenceOuverture, "HyperMD-x"])).toEqual(["inconnu"]);
		expect(n([...CLASSES.tache, "HyperMD-quote", "HyperMD-inconnu"])).toEqual(["inconnu"]);
		expect(n(["HyperMD-hr", "HyperMD-hr-bg", "HyperMD-demain"])).toEqual(["inconnu"]);
	});

	it("les combinaisons de classes connues restent reconnues (liste des classes de ligne d'Obsidian 1.15.1)", () => {
		// Toutes les familles de classes `HyperMD-…` lues dans app.js (avec des classes numérotées pour échantillon).
		const familles: readonly (readonly string[])[] = [
			["HyperMD-codeblock", "HyperMD-codeblock-bg", "HyperMD-codeblock-begin", "HyperMD-codeblock-begin-bg", "HyperMD-codeblock-end", "HyperMD-codeblock-end-bg"],
			["HyperMD-header", "HyperMD-header-1", "HyperMD-header-6", "HyperMD-header-line", "HyperMD-header-line-2"],
			["HyperMD-list-line", "HyperMD-list-line-3", "HyperMD-list-line-nobullet", "HyperMD-task-line"],
			["HyperMD-quote", "HyperMD-quote-2", "HyperMD-quote-lazy", "HyperMD-callout"],
			["HyperMD-table-1", "HyperMD-table-2", "HyperMD-table-row", "HyperMD-table-row-3", "HyperMD-table-rtl"],
			["HyperMD-math"],
			["HyperMD-hr", "HyperMD-hr-bg"],
			["HyperMD-footnote"],
		];
		const toutes = familles.flat();
		expect(toutes).toHaveLength(28);
		for (const classe of toutes) {
			expect(NOMS_ABSTRAITS, classe).toContain(n([classe])[0]);
			expect(n([classe])[0], classe).not.toBe("inconnu");
		}
		// Combinaisons réelles : conteneur + bloc.
		expect(n([...CLASSES.citation, ...CLASSES.fenceContenu])).toEqual(["citation", "code"]);
		expect(n([...CLASSES.callout, ...CLASSES.tableau])).toEqual(["callout", "tableau"]);
		expect(n([...CLASSES.puce, "HyperMD-task-line"])).toEqual(["liste", "paragraphe"]);
		expect(n([...CLASSES.citation, ...CLASSES.titre(2)])).toEqual(["citation", "titre"]);
	});

	it("ne produit que des noms de la liste fermée", () => {
		const essais = [CLASSES.fenceOuverture, CLASSES.callout, CLASSES.tableau, ["strong"], ["HyperMD-x"], []];
		for (const classes of essais) {
			for (const nom of n(classes)) expect(NOMS_ABSTRAITS).toContain(nom);
		}
	});
});

describe("adapterArbre — arbre « à la Obsidian »", () => {
	it("ligne de paragraphe sans nœud de ligne → document > paragraphe synthétique", () => {
		const etat = etatObsidian([ligne("Un simple paragraphe")]);
		const chaine = adapterArbre(etat)(5);
		expect(noms(chaine)).toEqual(["document", "paragraphe"]);
		expect(chaine.de).toBe(0);
		expect(chaine.à).toBe(etat.doc.length);
		expect(dernier(chaine)).toMatchObject({ nom: "paragraphe", de: 0, à: 20 });
	});

	it("contenu de fence → code, même sans jeton ; ligne vide d'une fence (nœud de longueur nulle) aussi", () => {
		const etat = etatObsidian([
			ligne("```js", CLASSES.fenceOuverture),
			ligne("const a = 1;", CLASSES.fenceContenu),
			ligne("", CLASSES.fenceContenu),
			ligne("```", CLASSES.fenceFermeture),
			ligne("après"),
		]);
		const chaine = adapterArbre(etat);
		expect(noms(chaine(debutDeLigne(etat, 0) + 3))).toContain("code");
		expect(noms(chaine(debutDeLigne(etat, 1) + 5))).toContain("code");
		expect(noms(chaine(debutDeLigne(etat, 2)))).toContain("code");
		expect(noms(chaine(debutDeLigne(etat, 3) + 3))).toContain("code");
		expect(noms(chaine(debutDeLigne(etat, 4) + 2))).not.toContain("code");
	});

	it("bloc de code indenté (classe de jeton) → code", () => {
		const etat = etatObsidian([ligne("    let x = 1", undefined, [{ de: 4, a: 13, classes: ["hmd-indented-code"] }])]);
		expect(noms(adapterArbre(etat)(8))).toContain("code");
	});

	it("tableau, math, frontmatter, séparateur", () => {
		const etat = etatObsidian([
			ligne("| a | b |", CLASSES.tableau),
			ligne("$$", CLASSES.math),
			ligne("---", undefined, [{ de: 0, a: 3, classes: ["hmd-frontmatter"] }]),
			ligne("---", CLASSES.separateur),
		]);
		const chaine = adapterArbre(etat);
		expect(noms(chaine(debutDeLigne(etat, 0) + 2))).toContain("tableau");
		expect(noms(chaine(debutDeLigne(etat, 1) + 1))).toContain("math");
		expect(noms(chaine(debutDeLigne(etat, 2) + 1))).toContain("frontmatter");
		expect(noms(chaine(debutDeLigne(etat, 3) + 1))).toContain("separateur");
	});

	it("titre, liste, citation : conteneurs avant l'inline, jeton à la position en dernier", () => {
		const etat = etatObsidian([
			ligne("## Titre", CLASSES.titre(2), [{ de: 0, a: 2, classes: ["formatting", "formatting-header", "header", "header-2"] }]),
			ligne("- un **gras**", CLASSES.puce, [{ de: 6, a: 12, classes: ["strong"] }]),
		]);
		const chaine = adapterArbre(etat);
		expect(noms(chaine(debutDeLigne(etat, 0) + 5))).toEqual(["document", "titre"]);
		expect(noms(chaine(debutDeLigne(etat, 1) + 8))).toEqual(["document", "liste", "paragraphe", "inline"]);
		// Hors du jeton : pas d'inline.
		expect(noms(chaine(debutDeLigne(etat, 1) + 3))).toEqual(["document", "liste", "paragraphe"]);
	});

	it("callout : l'en-tête et le corps (lignes de citation) sont reconnus comme callout par le texte", () => {
		const etat = etatObsidian([
			ligne("> [!note] Titre", CLASSES.callout),
			ligne("> corps", CLASSES.citation),
			ligne("> encore", CLASSES.citation),
			ligne(""),
			ligne("> citation seule", CLASSES.citation),
		]);
		const chaine = adapterArbre(etat);
		expect(noms(chaine(debutDeLigne(etat, 0) + 4))).toContain("callout");
		expect(noms(chaine(debutDeLigne(etat, 1) + 4))).toContain("callout");
		expect(noms(chaine(debutDeLigne(etat, 2) + 4))).toContain("callout");
		const citation = noms(chaine(debutDeLigne(etat, 4) + 4));
		expect(citation).toContain("citation");
		expect(citation).not.toContain("callout");
	});

	it("code dans un callout : la chaîne contient callout et code", () => {
		const etat = etatObsidian([
			ligne("> [!note]", CLASSES.callout),
			ligne("> ```js", [...CLASSES.citation, ...CLASSES.fenceOuverture]),
			ligne("> x", [...CLASSES.citation, ...CLASSES.fenceContenu]),
		]);
		const resultat = noms(adapterArbre(etat)(debutDeLigne(etat, 2) + 3));
		expect(resultat).toContain("callout");
		expect(resultat).toContain("code");
	});

	it("classe de ligne inconnue (dérive d'Obsidian) → inconnu, même combinée à une classe connue", () => {
		const seule = etatObsidian([ligne("texte", ["HyperMD-nouveau-venu"])]);
		expect(noms(adapterArbre(seule)(2))).toContain("inconnu");
		const combinee = etatObsidian([ligne("> texte", [...CLASSES.citation, "HyperMD-nouveau-venu"])]);
		const chaine = adapterArbre(combinee)(3);
		expect(noms(chaine)).toContain("inconnu");
		expect(noms(chaine)).not.toContain("citation");
	});

	it("arbre pas encore analysé à cette position → inconnu (jamais « paragraphe » par défaut)", () => {
		// Pas de langage : aucun arbre disponible.
		const etat = EditorState.create({ doc: "texte\n```\ncode\n```" });
		const chaine = adapterArbre(etat)(8);
		expect(noms(chaine)).toEqual(["document", "inconnu"]);
	});

	it("position hors du document → ramenée dans le document, sans exception", () => {
		const etat = etatObsidian([ligne("abc")]);
		const chaine = adapterArbre(etat);
		expect(() => chaine(-5)).not.toThrow();
		expect(() => chaine(999)).not.toThrow();
		expect(noms(chaine(999))).toEqual(["document", "paragraphe"]);
	});

	it("document vide", () => {
		const etat = etatObsidian([ligne("")]);
		expect(noms(adapterArbre(etat)(0))).toEqual(["document", "paragraphe"]);
	});
});

describe("adapterArbreEnSerie — lecture en série du même état", () => {
	/*
	 * `adapterArbre` relit l'arbre depuis sa racine à chaque position (le parcours de Lezer part du
	 * début du document) : très bien pour une lecture ponctuelle (le menu slash en fait deux ou trois),
	 * pas pour lire les lignes d'un bloc long. La lecture en série relit l'arbre par fenêtres de lignes
	 * et doit rendre, position par position, exactement la même chaîne.
	 */
	const documents: readonly (readonly LigneSpec[] | string)[] = [
		[
			ligne("> [!note] T", CLASSES.callout),
			ligne("> corps", CLASSES.citation),
			ligne(""),
			ligne("```js", CLASSES.fenceOuverture),
			ligne("", CLASSES.fenceContenu),
			ligne("let **a**", CLASSES.fenceContenu, [{ de: 4, a: 10, classes: ["strong"] }]),
			ligne("```", CLASSES.fenceFermeture),
			ligne("- un **gras**", CLASSES.puce, [{ de: 6, a: 12, classes: ["strong"] }]),
			ligne("    indenté", undefined, [{ de: 4, a: 11, classes: ["hmd-indented-code"] }]),
			ligne(" HyperMD-à-venir ", ["HyperMD-nouveau-venu"]),
		],
		"---\ntitre: x\n---\n\n# Titre\n\n> [!note]- replié\n> corps\n> suite\n\n- a\n  - b\n    suite\n\n```js\nx\n\ny\n```\n| a |\n| - |\n",
		// Plus de 256 lignes : la lecture en série change de fenêtre (les index > 0 sont comparés).
		[
			...Array.from({ length: 300 }, (_, i) => ligne(`ligne ${i}`)),
			ligne("```js", CLASSES.fenceOuverture),
			ligne("code dans la fence", CLASSES.fenceContenu),
			ligne("```", CLASSES.fenceFermeture),
			ligne("- une liste après la fence", CLASSES.puce),
		],
		"",
	];

	it("donne, position par position, la même chaîne que adapterArbre", () => {
		for (const document of documents) {
			const etat = typeof document === "string" ? etatObsidianVivant(document) : etatObsidian(document);
			const simple = adapterArbre(etat);
			const serie = adapterArbreEnSerie(etat);
			for (let pos = 0; pos <= etat.doc.length; pos++) expect(serie(pos), `position ${pos}`).toEqual(simple(pos));
			// Une seconde passe relit le cache : même réponse.
			expect(serie(etat.doc.length)).toEqual(simple(etat.doc.length));
		}
	});

	it("sans langage (arbre absent) : « inconnu », comme la lecture simple", () => {
		const etat = EditorState.create({ doc: "texte\n```\ncode\n```" });
		expect(adapterArbreEnSerie(etat)(8)).toEqual(adapterArbre(etat)(8));
		expect(adapterArbreEnSerie(etat)(8)).toMatchObject({ nom: "document", enfants: [{ nom: "inconnu" }] });
	});

	it("une position hors document est ramenée dedans, sans exception", () => {
		const serie = adapterArbreEnSerie(etatObsidian([ligne("abc")]));
		expect(() => serie(-5)).not.toThrow();
		expect(serie(999)).toEqual(adapterArbre(etatObsidian([ligne("abc")]))(999));
	});

	it("coût : lire 2 000 lignes d'un même état ne coûte pas 2 000 parcours de l'arbre", () => {
		const lignes = Array.from({ length: 2000 }, (_, i) => ligne(`ligne ${i}`, i % 3 === 0 ? CLASSES.puce : i % 3 === 1 ? CLASSES.fenceContenu : undefined));
		const etat = etatObsidian(lignes);
		const serie = adapterArbreEnSerie(etat);
		const debut = performance.now();
		let lues = 0;
		for (let numero = 1; numero <= etat.doc.lines; numero++) {
			lues += serie(etat.doc.line(numero).from).enfants.length;
		}
		const duree = performance.now() - debut;
		expect(lues).toBeGreaterThan(1000);
		// Large : un parcours par fenêtre, pas un par ligne (la lecture simple met plus de 100 ms ici).
		// Marge à 50 ms : une machine chargée a déjà mesuré 20,2 ms sur un seuil à 20 (test instable).
		expect(duree).toBeLessThan(50);
	});
});

describe("debutCalloutAuDessus", () => {
	const doc = (lignes: string[]): { line(n: number): { text: string } } => ({ line: (n) => ({ text: lignes[n - 1] ?? "" }) });

	it("remonte le bloc de citation contigu jusqu'à sa première ligne", () => {
		const d = doc(["texte", "> [!tip]+ x", "> a", "> b", "", "> c"]);
		expect(debutCalloutAuDessus(d, 4)).toBe(true);
		expect(debutCalloutAuDessus(d, 3)).toBe(true);
		expect(debutCalloutAuDessus(d, 2)).toBe(true);
		expect(debutCalloutAuDessus(d, 6)).toBe(false);
	});

	it("un [!x] qui n'est pas en première ligne de la citation n'est pas un callout", () => {
		const d = doc(["> a", "> [!note]", "> b"]);
		expect(debutCalloutAuDessus(d, 3)).toBe(false);
	});

	it("borne la remontée (document pathologique)", () => {
		const lignes = Array.from({ length: 5000 }, () => "> x");
		lignes[0] = "> [!note]";
		expect(debutCalloutAuDessus(doc(lignes), 5000)).toBe(false);
	});
});

describe("adapterArbre — mécanique de remontée des ancêtres (lang-markdown, noms non pertinents)", () => {
	const texte = "intro\n\n> citation avec **gras** ici\n\n- item\n";

	function chaineA(pos: number): NoeudSyntaxe {
		const etat = EditorState.create({ doc: texte, extensions: [markdown()] });
		return adapterArbre(etat)(pos);
	}

	it("renvoie une chaîne unique de la racine au nœud le plus profond, aux plages emboîtées", () => {
		const pos = texte.indexOf("gras") + 1;
		const racine = chaineA(pos);
		expect(racine.de).toBe(0);
		expect(racine.à).toBe(texte.length);
		const chaine: NoeudSyntaxe[] = [];
		for (let n: NoeudSyntaxe | undefined = racine; n; n = n.enfants[0]) {
			expect(n.enfants.length).toBeLessThanOrEqual(1);
			chaine.push(n);
		}
		expect(chaine.length).toBeGreaterThan(3);
		for (let i = 1; i < chaine.length; i++) {
			expect(chaine[i]?.de).toBeGreaterThanOrEqual(chaine[i - 1]?.de ?? 0);
			expect(chaine[i]?.à).toBeLessThanOrEqual(chaine[i - 1]?.à ?? 0);
		}
		// Le gras (`**gras**`) fait partie des ancêtres du caractère visé.
		const debutGras = texte.indexOf("**gras**");
		expect(chaine.some((n) => n.de === debutGras && n.à === debutGras + "**gras**".length)).toBe(true);
		for (const n of chaine) expect(NOMS_ABSTRAITS).toContain(n.nom);
	});

	it("une position différente donne une chaîne différente", () => {
		const dansLaCitation = noms(chaineA(texte.indexOf("gras") + 1)).length;
		const dansLIntro = noms(chaineA(2)).length;
		expect(dansLaCitation).toBeGreaterThan(dansLIntro);
	});
});
