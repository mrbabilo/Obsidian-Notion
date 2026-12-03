// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { App, PluginManifest } from "obsidian";
import NotionFlowPlugin from "../src/main";
import { DEFAULT_SETTINGS } from "../src/settings";
import { t } from "../src/i18n";
import { controlesReglages, creerApp, enregistrementsDe } from "./mocks/obsidian";

const manifeste = { id: "obsidian-notion", name: "Notion Flow" } as PluginManifest;

function creerPlugin(): NotionFlowPlugin {
	return new NotionFlowPlugin(creerApp() as App, manifeste);
}

describe("NotionFlowPlugin", () => {
	it("a des réglages par défaut conformes", () => {
		expect(DEFAULT_SETTINGS).toEqual({
			caractereMenu: "/",
			placeholderMenu: true,
			poigneesActivees: true,
			toolbarSelection: true,
			panneauProprietesReplie: false,
		});
	});

	it("charge les réglages par défaut et enregistre l'onglet de réglages", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
		expect(enregistrementsDe(plugin).onglets).toHaveLength(1);
	});

	it("complète des réglages enregistrés partiels avec les valeurs par défaut", async () => {
		const plugin = creerPlugin();
		await plugin.saveData({ caractereMenu: "!" });
		await plugin.onload();
		expect(plugin.settings).toEqual({ ...DEFAULT_SETTINGS, caractereMenu: "!" });
	});

	it("tolère un data.json qui n'est pas un objet", async () => {
		const plugin = creerPlugin();
		await plugin.saveData("n'importe quoi");
		await plugin.onload();
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
	});

	it("n'enregistre aucune extension au squelette", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		expect(enregistrementsDe(plugin).extensions).toEqual([]);
	});
});

describe("onglet de réglages", () => {
	it("affiche un contrôle par réglage avec des textes français connus", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0];
		expect(onglet).toBeDefined();
		onglet?.display();
		expect(controlesReglages.get(onglet!.containerEl)).toHaveLength(5);
		// Les clés de ces textes sont composées dynamiquement : le test de src/ ne les voit pas.
		for (const cle of ["placeholderMenu", "poigneesActivees", "toolbarSelection", "panneauProprietesReplie"]) {
			for (const suffixe of ["nom", "desc"]) {
				const complete = `reglages.${cle}.${suffixe}`;
				expect(t(complete), complete).not.toBe(complete);
			}
		}
	});

	it("enregistre un changement de réglage", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		const [texte, placeholder] = controlesReglages.get(onglet.containerEl)!;
		await texte!.declencher("!");
		await placeholder!.declencher(false);
		expect(plugin.settings.caractereMenu).toBe("!");
		expect(plugin.settings.placeholderMenu).toBe(false);
		expect(await plugin.loadData()).toMatchObject({ caractereMenu: "!", placeholderMenu: false });
		await texte!.declencher("");
		expect(plugin.settings.caractereMenu).toBe("/");
	});
});
