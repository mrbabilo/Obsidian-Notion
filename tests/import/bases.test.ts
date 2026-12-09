import { describe, expect, it } from "vitest";
import { genererBase, type VueNotion } from "../../src/import/bases";

/*
 * Génération du fichier .base d'Obsidian d'après une data source Notion (schéma + vues),
 * §10.5 de docs/audits/etude-api-bases-notion.md et syntaxe officielle de Bases :
 * un filtre est un objet à une seule clé and/or/not ; les vues non représentables sont
 * dégradées en table et signalées dans `pertes` — jamais perdu en silence.
 */

const SCHEMAS = [
	{ name: "Nom", type: "title" },
	{ name: "Statut", type: "status" },
	{ name: "Note", type: "number" },
	{ name: "Échéance", type: "date" },
];

describe("genererBase — squelette", () => {
	it("filtre racine : la base ne montre que le dossier importé", () => {
		const r = genererBase(SCHEMAS, [], { dossier: "Import Notion/Ma base" });
		expect(r.contenu).toContain('file.inFolder("Import Notion/Ma base")');
		expect(r.contenu).toContain("views:");
	});

	it("sans vue Notion : une vue de table « Tout » avec toutes les propriétés en colonnes", () => {
		const r = genererBase(SCHEMAS, [], { dossier: "Import Notion" });
		expect(r.contenu).toContain("type: table");
		expect(r.contenu).toContain("- Statut");
		expect(r.contenu).toContain("- Note");
		expect(r.contenu).not.toContain("- Nom"); // la propriété titre est le nom de la note
		expect(r.pertes).toEqual([]);
	});
});

describe("genererBase — correspondance des vues", () => {
	it("une vue table Notion devient une vue table (colonnes dans l'ordre du schéma)", () => {
		const vues: VueNotion[] = [{ nom: "Tout voir", type: "table" }];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.contenu).toContain("name: Tout voir");
		expect(r.contenu).toContain("type: table");
	});

	it("une vue board devient un kanban groupé", () => {
		const vues: VueNotion[] = [
			{ nom: "Par statut", type: "board", groupe: { propriete: "Statut", direction: "ASC" } },
		];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.contenu).toContain("type: kanban");
		expect(r.contenu).toContain("property: Statut");
		expect(r.contenu).toContain("direction: ASC");
	});

	it("une vue gallery devient cards, une vue list reste list", () => {
		const r = genererBase(
			SCHEMAS,
			[
				{ nom: "Galerie", type: "gallery" },
				{ nom: "Liste", type: "list" },
			],
			{ dossier: "Import" },
		);
		expect(r.contenu).toContain("type: cards");
		expect(r.contenu).toContain("type: list");
	});

	it("les vues sans équivalent (calendrier, graphique…) sont dégradées en table et signalées", () => {
		const r = genererBase(
			SCHEMAS,
			[
				{ nom: "Calendrier", type: "calendar" },
				{ nom: "Graphique", type: "chart" },
			],
			{ dossier: "Import" },
		);
		expect(r.contenu).not.toContain("type: calendar");
		expect(r.pertes.join(" ")).toContain("Calendrier");
		expect(r.pertes.join(" ")).toContain("Graphique");
	});

	it("les tris Notion ne sont pas portables en YAML : perte signalée", () => {
		const r = genererBase(SCHEMAS, [{ nom: "Triée", type: "table", tris: [{ property: "Note", direction: "descending" }] }], {
			dossier: "Import",
		});
		expect(r.pertes.join(" ")).toContain("Tri");
	});
});

describe("genererBase — traduction des filtres", () => {
	it("un filtre select equals devient une comparaison d'égalité", () => {
		const vues: VueNotion[] = [
			{ nom: "Faites", type: "table", filtre: { property: "Statut", status: { equals: "Fait" } } },
		];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.contenu).toContain('Statut == "Fait"');
	});

	it("un filtre texte contains devient .contains()", () => {
		const vues: VueNotion[] = [
			{ nom: "Algo", type: "table", filtre: { property: "Titre", rich_text: { contains: "algo" } } },
		];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.contenu).toContain('Titre.contains("algo")');
	});

	it("un filtre nombre devient une comparaison", () => {
		const vues: VueNotion[] = [
			{ nom: "Bonnes notes", type: "table", filtre: { property: "Note", number: { greater_than: 10 } } },
		];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.contenu).toContain("Note > 10");
	});

	it("un filtre date is_empty devient .isEmpty()", () => {
		const vues: VueNotion[] = [
			{ nom: "Sans échéance", type: "table", filtre: { property: "Échéance", date: { is_empty: true } } },
		];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.contenu).toContain("Échéance.isEmpty()");
	});

	it("un filtre composé and garde ses deux conditions", () => {
		const vues: VueNotion[] = [
			{
				nom: "Urgentes",
				type: "table",
				filtre: {
					and: [
						{ property: "Statut", status: { equals: "À faire" } },
						{ property: "Note", number: { greater_than_or_equal_to: 15 } },
					],
				},
			},
		];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.contenu).toContain('Statut == "À faire"');
		expect(r.contenu).toContain("Note >= 15");
	});

	it("un opérateur inconnu est laissé de côté avec une perte (pas de base muette)", () => {
		const vues: VueNotion[] = [
			{ nom: "Exotique", type: "table", filtre: { property: "Note", number: { past_week: {} } } },
		];
		const r = genererBase(SCHEMAS, vues, { dossier: "Import" });
		expect(r.pertes.join(" ")).toContain("Exotique");
	});

	it("un nom de propriété avec espace est cité dans la condition", () => {
		const schemas = [
			{ name: "Nom", type: "title" },
			{ name: "Ma propriété", type: "checkbox" },
		];
		const vues: VueNotion[] = [{ nom: "Faites", type: "table", filtre: { property: "Ma propriété", checkbox: { equals: true } } }];
		const r = genererBase(schemas, vues, { dossier: "Import" });
		expect(r.contenu).toContain('note["Ma propriété"] == true');
	});
});
