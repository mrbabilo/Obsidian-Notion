import { describe, expect, it, vi } from "vitest";
import type { App } from "obsidian";
import { executerCommandeParId, templaterInfo } from "../src/interop-obsidian";

function appAvec(commands: unknown): App {
	return { commands } as unknown as App;
}

describe("executerCommandeParId — API non officielle d'Obsidian", () => {
	it("appelle executeCommandById avec l'id et renvoie true si la commande a tourné", () => {
		const executeCommandById = vi.fn(() => true);
		expect(executerCommandeParId(appAvec({ executeCommandById }), "app:reload")).toBe(true);
		expect(executeCommandById).toHaveBeenCalledExactlyOnceWith("app:reload");
	});

	it("renvoie false quand la commande n'existe pas (ou n'est pas disponible)", () => {
		expect(executerCommandeParId(appAvec({ executeCommandById: () => false }), "inexistante:x")).toBe(false);
	});

	it("renvoie false, sans exception, quand l'API est absente", () => {
		expect(executerCommandeParId({} as App, "a:b")).toBe(false);
		expect(executerCommandeParId(appAvec(undefined), "a:b")).toBe(false);
		expect(executerCommandeParId(appAvec({}), "a:b")).toBe(false);
		expect(executerCommandeParId(appAvec({ executeCommandById: "pas une fonction" }), "a:b")).toBe(false);
	});

	it("renvoie false, sans exception, quand la commande lève", () => {
		const executeCommandById = () => {
			throw new Error("boum");
		};
		expect(executerCommandeParId(appAvec({ executeCommandById }), "a:b")).toBe(false);
	});

	it("garde le `this` de l'objet commands (méthode appelée sur son objet)", () => {
		const commands = {
			vus: [] as string[],
			executeCommandById(this: { vus: string[] }, id: string): boolean {
				this.vus.push(id);
				return true;
			},
		};
		expect(executerCommandeParId(appAvec(commands), "x:y")).toBe(true);
		expect(commands.vus).toEqual(["x:y"]);
	});
});

/**
 * Détection de Templater (tâche 14) — même statut non officiel que `app.commands` :
 * `app.plugins.plugins["templater-obsidian"].settings` porte le réglage
 * `enable_folder_templates` (déclencheur actif) et la liste `folder_templates`
 * (`{folder, template}[]`, dossier « / » = partout). Accès défensif : forme inattendue
 * ⇒ « inactif », jamais d'exception.
 */
function appAvecPlugins(contenu: unknown): App {
	return { plugins: contenu } as unknown as App;
}

describe("templaterInfo — API non officielle d'Obsidian", () => {
	it("lit le déclencheur actif et la liste des dossiers réglés", () => {
		const app = appAvecPlugins({
			plugins: {
				"templater-obsidian": {
					settings: {
						enable_folder_templates: true,
						folder_templates: [{ folder: "02", template: "t.md" }, { folder: "/", template: "défaut.md" }],
					},
				},
			},
		});
		expect(templaterInfo(app)).toEqual({ actif: true, dossiers: ["02", "/"] });
	});

	it("Templater installé mais déclencheur désactivé : inactif (les dossiers ne comptent pas)", () => {
		const app = appAvecPlugins({
			plugins: {
				"templater-obsidian": {
					settings: { enable_folder_templates: false, folder_templates: [{ folder: "02", template: "t.md" }] },
				},
			},
		});
		expect(templaterInfo(app)).toEqual({ actif: false, dossiers: [] });
	});

	it("forme inattendue : inactif, sans exception (app sans plugins, plugin absent, réglages absents ou non objet)", () => {
		expect(templaterInfo({} as App)).toEqual({ actif: false, dossiers: [] });
		expect(templaterInfo(appAvecPlugins(undefined))).toEqual({ actif: false, dossiers: [] });
		expect(templaterInfo(appAvecPlugins({ plugins: {} }))).toEqual({ actif: false, dossiers: [] });
		expect(templaterInfo(appAvecPlugins({ plugins: { "templater-obsidian": {} } }))).toEqual({ actif: false, dossiers: [] });
		expect(templaterInfo(appAvecPlugins({ plugins: { "templater-obsidian": { settings: "x" } } }))).toEqual({
			actif: false,
			dossiers: [],
		});
	});

	it("déclencheur actif sans liste de dossiers (ou liste impaire) : actif, dossiers vides — l'activation reste vraie", () => {
		const sansListe = appAvecPlugins({
			plugins: { "templater-obsidian": { settings: { enable_folder_templates: true } } },
		});
		expect(templaterInfo(sansListe)).toEqual({ actif: true, dossiers: [] });
		const listeImpaire = appAvecPlugins({
			plugins: { "templater-obsidian": { settings: { enable_folder_templates: true, folder_templates: ["x", { folder: "02" }, null] } } },
		});
		expect(templaterInfo(listeImpaire)).toEqual({ actif: true, dossiers: ["02"] });
	});
});
