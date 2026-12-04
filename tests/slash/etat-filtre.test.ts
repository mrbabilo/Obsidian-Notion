import { describe, expect, it } from "vitest";
import { adapterArbre } from "../../src/arbre/adaptateur";
import { construireCatalogue } from "../../src/slash/catalogue";
import { annoterItems, typeCourant } from "../../src/slash/etat-filtre";
import { filtrerItems } from "../../src/slash/filtre";
import type { ItemAnnote, ItemCatalogue, TypeCourant } from "../../src/slash/types";
import { CLASSES, etatObsidian, ligne } from "../arbre/arbre-obsidian";
import { chaine, n } from "../arbre/noeuds";

const catalogue = construireCatalogue();

/** Type courant d'une ligne `texte` dont la chaîne d'ancêtres est `document > …noms`. */
const type = (noms: readonly string[], texte: string): TypeCourant | null =>
	typeCourant(chaine("document", ...noms), texte);

/** Ids des items cochés du catalogue pour ce type courant. */
const idsCoches = (courant: TypeCourant | null): string[] =>
	annoterItems(catalogue, courant)
		.filter((i) => i.coche)
		.map((i) => i.id);

describe("typeCourant — arbres fabriqués", () => {
	it("un paragraphe, avec ou sans jeton inline", () => {
		expect(type(["paragraphe"], "du texte")).toBe("paragraphe");
		expect(type(["paragraphe", "inline"], "du **gras**")).toBe("paragraphe");
	});

	it("titres : le niveau se lit dans la ligne", () => {
		expect(type(["titre"], "# Grand")).toBe("titre1");
		expect(type(["titre"], "## Moyen")).toBe("titre2");
		expect(type(["titre", "inline"], "### Petit")).toBe("titre3");
	});

	it("null au-delà des titres 1 à 3 (hors catalogue) et pour un titre « setext » sans dièses", () => {
		expect(type(["titre"], "#### Très petit")).toBeNull();
		expect(type(["titre"], "###### x")).toBeNull();
		expect(type(["titre"], "Titre souligné en dessous")).toBeNull();
	});

	it("listes : à puces, numérotée, tâche", () => {
		expect(type(["liste", "paragraphe"], "- une puce")).toBe("puces");
		expect(type(["liste", "paragraphe"], "* une puce")).toBe("puces");
		expect(type(["liste", "paragraphe"], "1. numérotée")).toBe("numerotee");
		expect(type(["liste", "paragraphe"], "12) numérotée")).toBe("numerotee");
		expect(type(["liste", "paragraphe"], "- [ ] à faire")).toBe("todo");
		expect(type(["liste", "paragraphe"], "- [x] faite")).toBe("todo");
	});

	it("null si la ligne ne dit pas ce que l'arbre annonce : suite d'un item de liste, sans marqueur", () => {
		expect(type(["liste", "paragraphe"], "  suite de l'item")).toBeNull();
	});

	it("citation, callout, et menu dépliant (callout repliable : `-` replié ou `+` déplié)", () => {
		expect(type(["citation", "paragraphe"], "> une citation")).toBe("citation");
		expect(type(["callout", "paragraphe"], "> [!note] Titre")).toBe("callout");
		// Le corps d'un callout : pour Obsidian, ces lignes sont de simples citations, que
		// l'adaptateur rattache au callout. Le bloc courant est le callout.
		expect(type(["callout", "paragraphe"], "> corps du callout")).toBe("callout");
		expect(type(["callout", "paragraphe"], "> [!note]- Replié")).toBe("toggle");
		expect(type(["callout", "paragraphe"], "> [!note]+ Déplié")).toBe("toggle");
		expect(type(["callout", "paragraphe"], "> > [!todo]- Imbriqué")).toBe("toggle");
		// Le marqueur de repli est collé à « ] » : ici, c'est un titre qui commence par un tiret.
		expect(type(["callout", "paragraphe"], "> [!note] - un titre")).toBe("callout");
	});

	it("imbrications : le type le plus caractéristique de la ligne gagne (titre, puis liste, puis callout ou citation)", () => {
		expect(type(["citation", "titre"], "> ## Titre")).toBe("titre2");
		expect(type(["callout", "liste", "paragraphe"], "> - puce dans un callout")).toBe("puces");
		expect(type(["callout", "liste", "paragraphe"], "- > [!note] dans une liste")).toBe("puces");
	});

	it("bloc refusé par la whitelist (code, tableau, math, frontmatter, séparateur, inconnu…) → null, à toute profondeur", () => {
		for (const nom of ["code", "tableau", "math", "frontmatter", "separateur", "inconnu", "nom-jamais-vu"]) {
			expect(typeCourant(chaine("document", nom), "- [ ] x"), nom).toBeNull();
			expect(typeCourant(chaine("document", "callout", nom), "x"), nom).toBeNull();
		}
	});

	it("l'arbre dit le type de bloc, la ligne ne fait que le préciser", () => {
		expect(type(["paragraphe"], "## pas un titre pour l'arbre")).toBe("paragraphe");
		expect(type(["paragraphe"], "#un-tag")).toBe("paragraphe");
		expect(type(["paragraphe"], "- [ ] pas une tâche pour l'arbre")).toBe("paragraphe");
	});

	it("sans bloc de texte dans l'arbre → null ; une ligne vide dans un paragraphe → paragraphe", () => {
		expect(typeCourant(chaine("document"), "x")).toBeNull();
		expect(typeCourant(chaine("document", "inline"), "x")).toBeNull();
		expect(type(["paragraphe"], "")).toBe("paragraphe");
	});

	it("ne lève pas sur un arbre ramifié ou une ligne inhabituelle", () => {
		expect(typeCourant(n("document", n("paragraphe"), n("code")), "x")).toBeNull();
		expect(typeCourant(n("document", n("paragraphe"), n("inline")), "😀 \u0000 **#** ")).toBe("paragraphe");
	});
});

describe("typeCourant — chaîne complète (arbre « à la Obsidian »)", () => {
	it("paragraphe, titre 2, tâche, puce, fence, callout (en-tête et corps), citation, menu dépliant", () => {
		const etat = etatObsidian([
			ligne("Un paragraphe"),
			ligne("## Titre", CLASSES.titre(2)),
			ligne("- [ ] une tâche", CLASSES.tache),
			ligne("- une puce", CLASSES.puce),
			ligne("```js", CLASSES.fenceOuverture),
			ligne("let a;", CLASSES.fenceContenu),
			ligne("```", CLASSES.fenceFermeture),
			ligne("> [!note] Titre", CLASSES.callout),
			ligne("> corps", CLASSES.citation),
			ligne(""),
			ligne("> une citation", CLASSES.citation),
			ligne(""),
			ligne("> [!tip]- Replié", CLASSES.callout),
		]);
		const arbre = adapterArbre(etat);
		// Ligne n (1-based), curseur en fin de ligne.
		const typeDeLaLigne = (numero: number): TypeCourant | null => {
			const l = etat.doc.line(numero);
			return typeCourant(arbre(l.to), l.text);
		};
		const attendus = [
			"paragraphe",
			"titre2",
			"todo",
			"puces",
			null,
			null,
			null,
			"callout",
			"callout",
			"paragraphe",
			"citation",
			"paragraphe",
			"toggle",
		];
		for (const [i, attendu] of attendus.entries()) {
			expect(typeDeLaLigne(i + 1), `ligne ${i + 1}`).toBe(attendu);
		}
	});
});

describe("état filtré — de la ligne au menu annoté", () => {
	/** Ce qu'Obsidian émet pour chaque type de ligne (donnée de test, indépendante du catalogue). */
	const CLASSES_PAR_TYPE: Readonly<Record<string, readonly string[] | undefined>> = {
		paragraphe: undefined,
		titre1: CLASSES.titre(1),
		titre2: CLASSES.titre(2),
		titre3: CLASSES.titre(3),
		puces: CLASSES.puce,
		numerotee: CLASSES.puce,
		todo: CLASSES.tache,
		citation: CLASSES.citation,
		callout: CLASSES.callout,
		toggle: CLASSES.callout,
	};

	it("chaque item qui transforme une ligne est reconnu sur la ligne qu'il produit, et lui seul est coché", () => {
		const typesReconnus = new Set<TypeCourant>();
		for (const item of catalogue) {
			if (item.prefixeLigne === undefined) continue;
			const texte = `${item.prefixeLigne}du texte`;
			const etat = etatObsidian([ligne(texte, CLASSES_PAR_TYPE[item.type ?? ""])]);
			const courant = typeCourant(adapterArbre(etat)(texte.length), texte);
			expect(courant, texte).toBe(item.type);
			expect(idsCoches(courant), texte).toEqual([item.id]);
			if (courant !== null) typesReconnus.add(courant);
		}
		// Couverture : aucun type transformable du catalogue ne reste sans ligne.
		const typesDuCatalogue = catalogue.map((i) => i.type).filter((t) => t !== null);
		expect(typesReconnus.size).toBe(typesDuCatalogue.length);
	});
});

describe("annoterItems — coche et sous-libellés de l'état filtré", () => {
	it("paragraphe courant : « Texte » est le seul item coché", () => {
		expect(idsCoches("paragraphe")).toEqual(["texte"]);
	});

	it("titre 2 courant : « Titre 2 » coché, ni « Titre 1 » ni « Titre 3 »", () => {
		expect(idsCoches("titre2")).toEqual(["h2"]);
	});

	it("tâche courante : « Liste de tâches » coché", () => {
		expect(idsCoches("todo")).toEqual(["todo"]);
	});

	it("bloc courant sans type (null) : aucune coche, même sur les items d'insertion (type null)", () => {
		expect(idsCoches(null)).toEqual([]);
	});

	it("sous-libellé : « Transformer en » pour les items qui transforment la ligne, le groupe pour les autres", () => {
		const annote = annoterItems(catalogue, "paragraphe");
		for (const item of annote) {
			expect(item.sousLibelle, item.id).toBe(item.type === null ? item.groupe : "Transformer en");
		}
		expect(annote.find((i) => i.id === "h2")?.sousLibelle).toBe("Transformer en");
		expect(annote.find((i) => i.id === "label")?.sousLibelle).toBe("Blocs stylés");
		expect(annote.find((i) => i.id === "image")?.sousLibelle).toBe("Médias");
	});

	it("garde l'ordre et les champs des items, sans modifier les originaux", () => {
		const annote = annoterItems(catalogue, "titre1");
		const sansAnnotations = ({ coche: _coche, sousLibelle: _sousLibelle, ...reste }: ItemAnnote): unknown => reste;
		expect(annote.map(sansAnnotations)).toEqual(catalogue);
		for (const item of catalogue) expect(Object.hasOwn(item, "coche"), item.id).toBe(false);
	});

	it("liste vide → liste vide", () => {
		expect(annoterItems([], "paragraphe")).toEqual([]);
	});

	it("s'applique telles quelles aux résultats du filtre", () => {
		const visibles = filtrerItems(catalogue, "titre").visibles;
		const annote = annoterItems(visibles, "titre2");
		expect(annote.filter((i) => i.coche).map((i) => i.id)).toEqual(["h2"]);
		expect(annote.map((i) => i.id)).toEqual(visibles.map((i) => i.id));
	});

	it("des items hors catalogue de même type sont tous cochés ; sans catégorie, le sous-libellé est le groupe", () => {
		const items: ItemCatalogue[] = [
			{ id: "a", label: "A", motsCles: [], groupe: "G", type: "todo", modele: "$0" },
			{ id: "b", label: "B", motsCles: [], groupe: "G", type: "todo", modele: "$0" },
			{ id: "c", label: "C", motsCles: [], groupe: "G", type: null, modele: "$0" },
		];
		const annote = annoterItems(items, "todo");
		expect(annote.map((i) => i.coche)).toEqual([true, true, false]);
		expect(annote.map((i) => i.sousLibelle)).toEqual(["G", "G", "G"]);
	});
});
