import { describe, expect, it } from "vitest";
import { importerBaseDeDonnees, type EnvironnementImport } from "../../src/import/importeur";
import type { ClientNotion } from "../../src/import/cliente";

/*
 * L'importeur bout en bout d'une base de données Notion : notes en Markdown (frontmatter
 * + corps converti), fichier .base (vue par défaut), rapport d'import qui cite chaque
 * perte, et relations résolues en wikilinks à la deuxième passe. Le client et le coffre
 * sont des objets de test — aucune requête réelle.
 */

function environnementDeTest(): EnvironnementImport & { ecritures: Array<{ chemin: string; contenu: string }>; dossiers: string[]; notices: string[] } {
	const ecritures: Array<{ chemin: string; contenu: string }> = [];
	const dossiers: string[] = [];
	const notices: string[] = [];
	return {
		ecritures,
		dossiers,
		notices,
		async creerDossier(chemin: string) {
			dossiers.push(chemin);
		},
		async ecrire(chemin: string, contenu: string) {
			ecritures.push({ chemin, contenu });
		},
		notifier(message: string) {
			notices.push(message);
		},
	};
}

const page = (id: string, proprietes: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
	id,
	properties: proprietes,
	has_children: false,
	...extra,
});

describe("importerBaseDeDonnees", () => {
	it("écrit les notes, le .base et le rapport dans le dossier du titre", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Ma base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({ id: "ds1", properties: [{ name: "Nom", type: "title" }, { name: "Statut", type: "select" }] }),
			pagesDeDataSource: async () => [page("p1", { Nom: { type: "title", title: [{ plain_text: "Fiche 1" }] }, Statut: { type: "select", select: { name: "Cours" } } })],
			blocsDePage: async () => [],
		} as unknown as ClientNotion;

		const r = await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import Notion" });

		expect(r.notes).toBe(1);
		expect(env.dossiers).toEqual(["Import Notion/Ma base"]);
		const note = env.ecritures.find((e) => e.chemin === "Import Notion/Ma base/Fiche 1.md");
		expect(note).toBeDefined();
		expect(note!.contenu).toContain("Statut: Cours");
		const base = env.ecritures.find((e) => e.chemin === "Import Notion/Ma base/Ma base.base");
		expect(base).toBeDefined();
		expect(base!.contenu).toContain('file.inFolder("Import Notion/Ma base")');
		const rapport = env.ecritures.find((e) => e.chemin.startsWith("Import Notion/Ma base/Rapport import"));
		expect(rapport).toBeDefined();
		expect(rapport!.contenu).toContain("1 note");
	});

	it("résout les relations importées en wikilinks à la deuxième passe", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({
				id: "ds1",
				properties: [
					{ name: "Nom", type: "title" },
					{ name: "Liée", type: "relation" },
				],
			}),
			pagesDeDataSource: async () => [
				page("p1", { Nom: { type: "title", title: [{ plain_text: "Fiche A" }] }, Liée: { type: "relation", relation: [{ id: "p2" }] } }),
				page("p2", { Nom: { type: "title", title: [{ plain_text: "Fiche B" }] } }),
			],
			blocsDePage: async () => [],
		} as unknown as ClientNotion;

		await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import" });
		const noteA = env.ecritures.find((e) => e.chemin.endsWith("Fiche A.md"))!;
		expect(noteA.contenu).toContain("[[Fiche B]]");
		expect(noteA.contenu).not.toContain("p2");
	});

	it("une relation non importée est signalée dans le rapport et retirée du frontmatter", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({
				id: "ds1",
				properties: [
					{ name: "Nom", type: "title" },
					{ name: "Liée", type: "relation" },
				],
			}),
			pagesDeDataSource: async () => [
				page("p1", { Nom: { type: "title", title: [{ plain_text: "Fiche A" }] }, Liée: { type: "relation", relation: [{ id: "introuvable" }] } }),
			],
			blocsDePage: async () => [],
		} as unknown as ClientNotion;

		const r = await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import" });
		const noteA = env.ecritures.find((e) => e.chemin.endsWith("Fiche A.md"))!;
		expect(noteA.contenu).not.toContain("introuvable");
		expect(r.pertes.join(" ")).toContain("non importée");
	});

	it("convertit le corps de la page (blocs enfants) en Markdown après le frontmatter", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({ id: "ds1", properties: [{ name: "Nom", type: "title" }] }),
			pagesDeDataSource: async () => [
				page("p1", { Nom: { type: "title", title: [{ plain_text: "Leçon" }] } }, { has_children: true }),
			],
			blocsDePage: async (id: string) =>
				id === "p1"
					? [
							{
								id: "b1",
								type: "paragraph",
								has_children: false,
								paragraph: { rich_text: [{ plain_text: "À retenir pour le contrôle" }] },
							},
						]
					: [],
		} as unknown as ClientNotion;

		await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import" });
		const note = env.ecritures.find((e) => e.chemin.endsWith("Leçon.md"))!;
		expect(note.contenu).toContain("À retenir pour le contrôle");
		expect(note.contenu.indexOf("À retenir")).toBeGreaterThan(note.contenu.indexOf("---"));
	});

	it("déduplique les titres identiques en « Titre (2) »", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({ id: "ds1", properties: [{ name: "Nom", type: "title" }] }),
			pagesDeDataSource: async () => [
				page("p1", { Nom: { type: "title", title: [{ plain_text: "Fiche" }] } }),
				page("p2", { Nom: { type: "title", title: [{ plain_text: "Fiche" }] } }),
			],
			blocsDePage: async () => [],
		} as unknown as ClientNotion;

		const r = await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import" });
		expect(r.notes).toBe(2);
		expect(env.ecritures.some((e) => e.chemin.endsWith("/Fiche.md"))).toBe(true);
		expect(env.ecritures.some((e) => e.chemin.endsWith("/Fiche (2).md"))).toBe(true);
	});

	it("une page sans titre tombe sur « Sans titre »", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({ id: "ds1", properties: [{ name: "Fait", type: "checkbox" }] }),
			pagesDeDataSource: async () => [page("p1", { Fait: { type: "checkbox", checkbox: true } })],
			blocsDePage: async () => [],
		} as unknown as ClientNotion;

		await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import" });
		expect(env.ecritures.some((e) => e.chemin.endsWith("/Sans titre.md"))).toBe(true);
	});

	it("cite les pertes (URL signée, rollup non calculé) dans le rapport", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({
				id: "ds1",
				properties: [
					{ name: "Nom", type: "title" },
					{ name: "Pièces", type: "files" },
					{ name: "Médiane", type: "rollup" },
				],
			}),
			pagesDeDataSource: async () => [
				page("p1", {
					Nom: { type: "title", title: [{ plain_text: "Avec pièce" }] },
					Pièces: { type: "files", files: [{ type: "file", name: "scan.pdf", file: { url: "https://x/y", expiry_time: "2027-01-01" } }] },
					Médiane: { type: "rollup", rollup: { type: "unsupported" } },
				}),
			],
			blocsDePage: async () => [],
		} as unknown as ClientNotion;

		const r = await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import" });
		const rapport = env.ecritures.find((e) => e.chemin.startsWith("Import/Rapport import"))!;
		expect(rapport.contenu).toContain("URL signée");
		expect(rapport.contenu).toContain("rollup");
		expect(r.pertes.length).toBeGreaterThan(0);
	});

	it("garde le marqueur de la page (id Notion) dans le frontmatter pour les liens", async () => {
		const env = environnementDeTest();
		const cliente = {
			chargerBase: async () => ({ id: "b1", title: [{ plain_text: "Base" }], data_sources: [{ id: "ds1" }] }),
			chargerDataSource: async () => ({ id: "ds1", properties: [{ name: "Nom", type: "title" }] }),
			pagesDeDataSource: async () => [page("p1", { Nom: { type: "title", title: [{ plain_text: "Fiche 1" }] } })],
			blocsDePage: async () => [],
		} as unknown as ClientNotion;

		await importerBaseDeDonnees(cliente, "b1", env, { dossier: "Import" });
		const note = env.ecritures.find((e) => e.chemin.endsWith("Fiche 1.md"))!;
		expect(note.contenu).toContain("notion_id: p1");
	});
});
