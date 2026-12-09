import { describe, expect, it } from "vitest";
import { convertirPropriete, convertirProprietesPage, richTextVersTexte } from "../../src/import/proprietes";

/*
 * Conversion des valeurs de propriétés d'une page Notion en valeurs de frontmatter
 * Obsidian (table exhaustive §2 de docs/audits/etude-api-bases-notion.md). Fonctions
 * pures : une valeur inconnue ou vide ne casse rien, elle est signalée dans `pertes`
 * ou simplement absente du frontmatter.
 */

describe("richTextVersTexte", () => {
	it("concatène les textes des segments", () => {
		expect(
			richTextVersTexte([{ plain_text: "Salut " }, { plain_text: "monde" }]),
		).toBe("Salut monde");
	});

	it("rend une chaîne vide sans segment ou sans tableau", () => {
		expect(richTextVersTexte([])).toBe("");
		expect(richTextVersTexte(undefined)).toBe("");
		expect(richTextVersTexte("texte")).toBe("texte");
	});
});

const SCHEMA = (type: string, name = "Prop") => ({ name, type });

describe("convertirPropriete", () => {
	it("title → nom de fichier (texte), jamais dans le frontmatter", () => {
		const r = convertirPropriete(SCHEMA("title"), {
			type: "title",
			title: [{ plain_text: "Ma page" }],
		});
		expect(r.titre).toBe("Ma page");
		expect(r.proprietes).toEqual([]);
	});

	it("rich_text → propriété Texte", () => {
		const r = convertirPropriete(SCHEMA("rich_text", "Notes"), {
			type: "rich_text",
			rich_text: [{ plain_text: "du texte" }],
		});
		expect(r.proprietes).toEqual([{ nom: "Notes", valeur: "du texte", type: "rich_text" }]);
	});

	it("number → propriété Number", () => {
		const r = convertirPropriete(SCHEMA("number", "Note"), { type: "number", number: 3.5 });
		expect(r.proprietes).toEqual([{ nom: "Note", valeur: 3.5, type: "number" }]);
	});

	it("select → le nom de l'option ; option vide → rien", () => {
		const r = convertirPropriete(SCHEMA("select", "Type"), {
			type: "select",
			select: { name: "Cours ✏️", color: "blue" },
		});
		expect(r.proprietes).toEqual([{ nom: "Type", valeur: "Cours ✏️", type: "select" }]);
		expect(r.pertes).toEqual([]);
		const vide = convertirPropriete(SCHEMA("select", "Type"), { type: "select", select: null });
		expect(vide.proprietes).toEqual([]);
	});

	it("multi_select → une liste de noms", () => {
		const r = convertirPropriete(SCHEMA("multi_select", "Tags"), {
			type: "multi_select",
			multi_select: [{ name: "a" }, { name: "b" }],
		});
		expect(r.proprietes).toEqual([{ nom: "Tags", valeur: ["a", "b"], type: "multi_select" }]);
	});

	it("status → le nom de l'option", () => {
		const r = convertirPropriete(SCHEMA("status", "Statut"), {
			type: "status",
			status: { name: "In progress" },
		});
		expect(r.proprietes).toEqual([{ nom: "Statut", valeur: "In progress", type: "status" }]);
	});

	it("date → une Date ISO ; une plage ajoute une seconde propriété « nom_fin »", () => {
		const simple = convertirPropriete(SCHEMA("date", "Échéance"), {
			type: "date",
			date: { start: "2026-01-05", end: null, time_zone: null },
		});
		expect(simple.proprietes).toEqual([{ nom: "Échéance", valeur: "2026-01-05", type: "date" }]);
		const plage = convertirPropriete(SCHEMA("date", "Échéance"), {
			type: "date",
			date: { start: "2026-01-05", end: "2026-01-08" },
		});
		expect(plage.proprietes).toEqual([
			{ nom: "Échéance", valeur: "2026-01-05", type: "date" },
			{ nom: "Échéance_fin", valeur: "2026-01-08", type: "date" },
		]);
		expect(plage.pertes).toEqual([]);
	});

	it("date : un fuseau horaire explicite est perdu (signalé)", () => {
		const r = convertirPropriete(SCHEMA("date", "Échéance"), {
			type: "date",
			date: { start: "2026-01-05T10:00:00", end: null, time_zone: "Europe/Paris" },
		});
		expect(r.pertes.length).toBe(1);
		expect(r.pertes[0]).toContain("fuseau");
	});

	it("people → un nom seul ou une liste de noms", () => {
		const un = convertirPropriete(SCHEMA("people", "Auteur"), {
			type: "people",
			people: [{ name: "David", id: "u1" }],
		});
		expect(un.proprietes).toEqual([{ nom: "Auteur", valeur: "David", type: "people" }]);
		const deux = convertirPropriete(SCHEMA("people", "Auteur"), {
			type: "people",
			people: [{ name: "A" }, { name: "B" }],
		});
		expect(deux.proprietes[0]!.valeur).toEqual(["A", "B"]);
	});

	it("files : URL externe conservée ; fichier Notion → URL signée + perte datée", () => {
		const externe = convertirPropriete(SCHEMA("files", "Pièces"), {
			type: "files",
			files: [{ type: "external", external: { url: "https://exemple.fr/a.png" }, name: "a.png" }],
		});
		expect(externe.proprietes).toEqual([
			{ nom: "Pièces", valeur: ["https://exemple.fr/a.png"], type: "files" },
		]);
		expect(externe.pertes).toEqual([]);

		const interne = convertirPropriete(SCHEMA("files", "Pièces"), {
			type: "files",
			files: [{ type: "file", file: { url: "https://prod-files…/x.png", expiry_time: "2026-12-10T00:00:00Z" }, name: "x.png" }],
		});
		expect(interne.proprietes[0]!.valeur).toEqual(["https://prod-files…/x.png"]);
		expect(interne.pertes[0]).toContain("expire");
		expect(interne.pertes[0]).toContain("2026-12-10");
	});

	it("checkbox → un booléen, même à false", () => {
		const r = convertirPropriete(SCHEMA("checkbox", "Fait"), { type: "checkbox", checkbox: false });
		expect(r.proprietes).toEqual([{ nom: "Fait", valeur: false, type: "checkbox" }]);
	});

	it("url, email, phone_number → du texte ; vide → rien", () => {
		const r = convertirPropriete(SCHEMA("url", "Lien"), { type: "url", url: "https://a.fr" });
		expect(r.proprietes).toEqual([{ nom: "Lien", valeur: "https://a.fr", type: "url" }]);
		const vide = convertirPropriete(SCHEMA("url", "Lien"), { type: "url", url: null });
		expect(vide.proprietes).toEqual([]);
	});

	it("relation → les identifiants de pages (résolus en wikilinks plus tard) ; vide → rien", () => {
		const r = convertirPropriete(SCHEMA("relation", "Fiches liées"), {
			type: "relation",
			relation: [{ id: "abc" }, { id: "def" }],
		});
		expect(r.proprietes).toEqual([{ nom: "Fiches liées", valeur: ["abc", "def"], type: "relation" }]);
		const vide = convertirPropriete(SCHEMA("relation", "Fiches liées"), { type: "relation", relation: [] });
		expect(vide.proprietes).toEqual([]);
	});

	it("relation paginée (has_more) : perte signalée, identifiants lus quand même", () => {
		const r = convertirPropriete(SCHEMA("relation", "Fiches liées"), {
			type: "relation",
			relation: { has_more: true, next_cursor: "c1", results: [{ id: "abc" }] },
		});
		expect(r.proprietes[0]!.valeur).toEqual(["abc"]);
		expect(r.pertes[0]).toContain("relation");
	});

	it("rollup : nombre calculé → nombre ; non calculé par l'API → perte, rien d'écrit", () => {
		const nombre = convertirPropriete(SCHEMA("rollup", "Total"), {
			type: "rollup",
			rollup: { type: "number", number: 7 },
		});
		expect(nombre.proprietes).toEqual([{ nom: "Total", valeur: 7, type: "rollup" }]);
		const bloquee = convertirPropriete(SCHEMA("rollup", "Total"), {
			type: "rollup",
			rollup: { type: "unsupported", unsupported: {} },
		});
		expect(bloquee.proprietes).toEqual([]);
		expect(bloquee.pertes.length).toBe(1);
	});

	it("rollup : liste de valeurs liées (show_original) → liste de textes", () => {
		const r = convertirPropriete(SCHEMA("rollup", "Titres liés"), {
			type: "rollup",
			rollup: {
				type: "array",
				array: [
					{ type: "rich_text", rich_text: [{ plain_text: "Fiche A" }] },
					{ type: "title", title: [{ plain_text: "Fiche B" }] },
				],
			},
		});
		expect(r.proprietes[0]!.valeur).toEqual(["Fiche A", "Fiche B"]);
	});

	it("formula : résultat string → texte ; unsupported → perte", () => {
		const texte = convertirPropriete(SCHEMA("formula", "Calcul"), {
			type: "formula",
			formula: { type: "string", string: "42 €" },
		});
		expect(texte.proprietes).toEqual([{ nom: "Calcul", valeur: "42 €", type: "formula" }]);
		const perdue = convertirPropriete(SCHEMA("formula", "Calcul"), {
			type: "formula",
			formula: { type: "unsupported", unsupported: {} },
		});
		expect(perdue.proprietes).toEqual([]);
		expect(perdue.pertes.length).toBe(1);
	});

	it("created_time / created_by → date figée et nom", () => {
		const temps = convertirPropriete(SCHEMA("created_time", "Créé le"), {
			type: "created_time",
			created_time: "2026-01-02T03:04:05.000Z",
		});
		expect(temps.proprietes).toEqual([
			{ nom: "Créé le", valeur: "2026-01-02T03:04:05.000Z", type: "created_time" },
		]);
		const par = convertirPropriete(SCHEMA("created_by", "Créé par"), {
			type: "created_by",
			created_by: { name: "David", id: "u1" },
		});
		expect(par.proprietes).toEqual([{ nom: "Créé par", valeur: "David", type: "created_by" }]);
	});

	it("unique_id → « PREFIX-42 » ou « 42 »", () => {
		const avec = convertirPropriete(SCHEMA("unique_id", "ID"), {
			type: "unique_id",
			unique_id: { prefix: "TASK", number: 42 },
		});
		expect(avec.proprietes[0]!.valeur).toBe("TASK-42");
		const sans = convertirPropriete(SCHEMA("unique_id", "ID"), {
			type: "unique_id",
			unique_id: { prefix: null, number: 7 },
		});
		expect(sans.proprietes[0]!.valeur).toBe("7");
	});

	it("place → « nom (lat, lon) »", () => {
		const r = convertirPropriete(SCHEMA("place", "Lieu"), {
			type: "place",
			place: { lat: 48.85, lon: 2.35, name: "Paris", address: "1 rue de Rivoli" },
		});
		expect(r.proprietes[0]!.valeur).toBe("Paris (48.85, 2.35)");
	});

	it("button : aucune valeur exposée par l'API → perte, rien d'écrit", () => {
		const r = convertirPropriete(SCHEMA("button", "Action"), { type: "button", button: {} });
		expect(r.proprietes).toEqual([]);
		expect(r.pertes.length).toBe(1);
	});

	it("verification → l'état", () => {
		const r = convertirPropriete(SCHEMA("verification", "Vérif"), {
			type: "verification",
			verification: { state: "verified" },
		});
		expect(r.proprietes[0]!.valeur).toBe("verified");
	});

	it("type de propriété inconnu (l'API en ajoute régulièrement) → JSON sérialisé + perte", () => {
		const r = convertirPropriete(SCHEMA("cyber_doc", "Nouveau"), {
			type: "cyber_doc",
			cyber_doc: { extra: "valeur" },
		});
		expect(r.proprietes[0]!.valeur).toContain("valeur");
		expect(r.pertes[0]).toContain("cyber_doc");
	});
});

describe("convertirProprietesPage", () => {
	const SCHEMAS = [
		{ name: "Nom", type: "title" },
		{ name: "Type", type: "select" },
		{ name: "Fait", type: "checkbox" },
	];

	it("suit l'ordre du schéma, extrait le titre, saute les valeurs absentes", () => {
		const r = convertirProprietesPage(SCHEMAS, {
			Nom: { type: "title", title: [{ plain_text: "Fiche 1" }] },
			Type: { type: "select", select: { name: "Cours" } },
			Fait: { type: "checkbox", checkbox: false },
			"Jamais dans le schéma": { type: "rich_text", rich_text: [{ plain_text: "x" }] },
		});
		expect(r.titre).toBe("Fiche 1");
		expect(r.proprietes.map((p) => p.nom)).toEqual(["Type", "Fait"]);
	});

	it("une page sans titre donne un titre vide (le nom de fichier retombe sur « Sans titre »)", () => {
		const r = convertirProprietesPage(SCHEMAS, {
			Fait: { type: "checkbox", checkbox: true },
		});
		expect(r.titre).toBe("");
		expect(r.proprietes).toEqual([{ nom: "Fait", valeur: true, type: "checkbox" }]);
	});
});
