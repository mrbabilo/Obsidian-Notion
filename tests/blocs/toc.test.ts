import { describe, expect, it } from "vitest";
import { construireToc, type TitreNote } from "../../src/blocs/toc";
import { parseBloc } from "../../src/blocs/registre";
import { TYPES_BLOC } from "../../src/blocs/types";
import { t } from "../../src/i18n";
import { construireCatalogue, resoudreModele } from "../../src/slash/catalogue";

/** Titres factices, à la forme exacte du cache d'Obsidian (`HeadingCache` : `level` + `heading`). */
function titres(...paires: [niveau: number, texte: string][]): TitreNote[] {
	return paires.map(([niveau, texte]) => ({ niveau, texte }));
}

// ───────────────────────── Parsing ─────────────────────────

describe("parseBloc — toc", () => {
	const valide = (yaml: string): { type: "toc"; profondeur: number; numerotee: boolean } => {
		const resultat = parseBloc("toc", yaml);
		if (!resultat.ok) throw new Error(`attendu ok : ${JSON.stringify(resultat)}`);
		return resultat.valeur as { type: "toc"; profondeur: number; numerotee: boolean };
	};

	it("est un type de bloc connu", () => {
		expect(TYPES_BLOC).toContain("toc");
	});

	it("bloc vide → défauts (profondeur 3, non numérotée)", () => {
		expect(valide("")).toEqual({ type: "toc", profondeur: 3, numerotee: false });
		expect(valide("   \n  ")).toEqual({ type: "toc", profondeur: 3, numerotee: false });
	});

	it("bloc réduit à des commentaires → défauts (pas une erreur de bloc vide)", () => {
		expect(valide("# juste un commentaire")).toEqual({ type: "toc", profondeur: 3, numerotee: false });
	});

	it("profondeur et numérotation explicites respectées", () => {
		expect(valide("profondeur: 2")).toEqual({ type: "toc", profondeur: 2, numerotee: false });
		expect(valide("profondeur: 6\nnumerotee: true")).toEqual({ type: "toc", profondeur: 6, numerotee: true });
	});

	it("config invalide → défauts, sans erreur", () => {
		for (const profondeur of [0, -2, 2.5, "beaucoup", true, [3], null]) {
			const yaml = `profondeur: ${typeof profondeur === "string" ? `"${profondeur}"` : JSON.stringify(profondeur)}`;
			expect(valide(yaml), yaml).toEqual({ type: "toc", profondeur: 3, numerotee: false });
		}
		for (const numerotee of ["oui", 1, null]) {
			const yaml = `numerotee: ${typeof numerotee === "string" ? `"${numerotee}"` : JSON.stringify(numerotee)}`;
			expect(valide(yaml), yaml).toEqual({ type: "toc", profondeur: 3, numerotee: false });
		}
	});

	it("racine non objet (liste ou texte seul) → erreur affichable", () => {
		const liste = parseBloc("toc", "- a\n- b");
		expect(liste.ok).toBe(false);
		if (!liste.ok) expect(liste.erreur.message).toBe(t("bloc.erreur.racine", { type: "toc" }));
		const texte = parseBloc("toc", "bonjour");
		expect(texte.ok).toBe(false);
		if (!texte.ok) expect(texte.erreur.message).toBe(t("bloc.erreur.racine", { type: "toc" }));
	});

	it("YAML cassé → erreur affichable, jamais d'exception", () => {
		const casse = parseBloc("toc", "profondeur: [pas fermé");
		expect(casse.ok).toBe(false);
		if (!casse.ok) expect(casse.erreur.message).toBe(t("bloc.erreur.yamlInvalide", { type: "toc" }));
	});
});

// ───────────────────────── construireToc (pur) ─────────────────────────

describe("construireToc — hiérarchie convertie en niveaux indentés", () => {
	it("h1/h2/h3 → niveaux 1/2/3, dans l'ordre du document", () => {
		const entrees = construireToc(titres([1, "Intro"], [2, "Première partie"], [3, "Détail"]));
		expect(entrees).toEqual([
			{ niveau: 1, texte: "Intro", cible: "Intro" },
			{ niveau: 2, texte: "Première partie", cible: "Première partie" },
			{ niveau: 3, texte: "Détail", cible: "Détail" },
		]);
	});

	it("h2 orphelin (aucun h1 avant) : indenté au premier niveau, sans vide à gauche", () => {
		const entrees = construireToc(titres([2, "Seul"], [3, "Dessous"]));
		expect(entrees.map((e) => e.niveau)).toEqual([1, 2]);
	});

	it("saut de niveau (h1 puis h3 sans h2) : le h3 est indenté au niveau suivant", () => {
		const entrees = construireToc(titres([1, "A"], [3, "B"]));
		expect(entrees.map((e) => e.niveau)).toEqual([1, 2]);
	});

	it("retour à un niveau supérieur : l'indentation repart proprement", () => {
		const entrees = construireToc(titres([1, "A"], [3, "B"], [2, "C"], [1, "D"]));
		expect(entrees.map((e) => e.niveau)).toEqual([1, 2, 2, 1]);
	});
});

describe("construireToc — exclusion par profondeur", () => {
	const note = titres([1, "A"], [2, "B"], [3, "C"], [4, "D"], [6, "F"]);

	it("par défaut (profondeur 3), les titres de niveau 4 et plus sont exclus", () => {
		expect(construireToc(note).map((e) => e.texte)).toEqual(["A", "B", "C"]);
	});

	it("profondeur 2 exclut les titres de niveau 3 et plus", () => {
		expect(construireToc(note, { profondeur: 2 }).map((e) => e.texte)).toEqual(["A", "B"]);
	});

	it("profondeur 6 garde tout", () => {
		expect(construireToc(note, { profondeur: 6 })).toHaveLength(5);
	});
});

describe("construireToc — numérotation", () => {
	it("numérote hiérarchiquement : 1., 1.1., 1.2., 1.2.1., puis remise à zéro au titre suivant", () => {
		const entrees = construireToc(
			titres([1, "A"], [2, "B"], [2, "C"], [3, "D"], [1, "E"]),
			{ numerotee: true },
		);
		expect(entrees.map((e) => e.numero)).toEqual(["1.", "1.1.", "1.2.", "1.2.1.", "2."]);
	});

	it("sans l'option, aucune numérotation", () => {
		const entrees = construireToc(titres([1, "A"], [2, "B"]));
		for (const entree of entrees) expect(entree.numero).toBeUndefined();
	});

	it("la numérotation suit l'exclusion par profondeur (le numéro est celui de l'arbre affiché)", () => {
		const entrees = construireToc(titres([1, "A"], [2, "B"], [2, "C"]), { numerotee: true, profondeur: 2 });
		expect(entrees.map((e) => e.numero)).toEqual(["1.", "1.1.", "1.2."]);
	});
});

describe("construireToc — cibles (ancres des liens [[#Titre]])", () => {
	it("cible = texte brut du titre", () => {
		const entrees = construireToc(titres([1, "Une note au café"], [2, "Deuxième — partie (chap. 3)"]));
		expect(entrees.map((e) => e.cible)).toEqual(["Une note au café", "Deuxième — partie (chap. 3)"]);
	});

	it("titres vides exclus", () => {
		const entrees = construireToc(titres([1, ""], [2, "  "], [3, "Réel"]));
		expect(entrees.map((e) => e.texte)).toEqual(["Réel"]);
	});

	it("doublons : chaque occurrence reste listée, avec la même cible (le lien résout la première)", () => {
		const entrees = construireToc(titres([1, "Intro"], [2, "Intro"], [2, "Suite"]));
		expect(entrees.map((e) => e.cible)).toEqual(["Intro", "Intro", "Suite"]);
		expect(entrees.map((e) => e.texte)).toEqual(["Intro", "Intro", "Suite"]);
	});

	it("caractères spéciaux : la cible reste le texte tel quel, sans échappement (résolution par l'API d'Obsidian, pas par un parseur de wikilink)", () => {
		const entrees = construireToc(titres([1, "Pierre | Paul"], [2, "Étape #2"], [3, "Un [[wikilink]] dedans"]));
		expect(entrees.map((e) => e.cible)).toEqual(["Pierre | Paul", "Étape #2", "Un [[wikilink]] dedans"]);
	});

	it("aucun titre (ou cache absent) → liste vide", () => {
		expect(construireToc([])).toEqual([]);
	});
});

// ───────────────────────── Catalogue (relecture I2) ─────────────────────────

describe("entrée toc du catalogue", () => {
	const catalogue = construireCatalogue();

	it("item présent au catalogue, id unique", () => {
		const items = catalogue.filter((i) => i.id === "toc");
		expect(items).toHaveLength(1);
		expect(items[0]?.groupe).toBe("Blocs stylés");
		expect(items[0]?.label).toBe(t("slash.item.toc"));
	});

	it("modèle : fence ```toc vide et valide pour parseBloc (les champs ont des défauts)", () => {
		const item = catalogue.find((i) => i.id === "toc");
		if (!item) throw new Error("item toc absent");
		const { texte } = resoudreModele(item.modele);
		expect(texte.startsWith("\n```toc\n")).toBe(true);
		expect(texte.endsWith("```\n")).toBe(true);
		const corps = texte.split("\n").slice(2, -2).join("\n");
		const rendu = parseBloc("toc", corps);
		expect(rendu.ok, JSON.stringify(rendu)).toBe(true);
	});
});
