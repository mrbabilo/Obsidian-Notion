// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { App, MarkdownPostProcessorContext, PluginManifest } from "obsidian";
import NotionFlowPlugin from "../src/main";
import { rendreBloc } from "../src/blocs/rendu";
import { TYPES_BLOC } from "../src/blocs/types";
import { DEFAULT_SETTINGS } from "../src/settings";
import { t } from "../src/i18n";
import { FACET_REGLAGES, type ReglagesMenuSlash } from "../src/slash/extension";
import { FACET_POIGNEES, type ReglagesPoignees } from "../src/poignees/extension";
import { FACET_TOOLBAR, type ReglagesToolbar } from "../src/toolbar/extension";
import { controlesReglages, creerApp, enregistrementsDe, messagesNotices, viderNotices } from "./mocks/obsidian";

// Même comportement que le vrai `rendreBloc`, mais observable : un gestionnaire neutralisé ne doit pas l'appeler.
vi.mock("../src/blocs/rendu", async (importOriginal) => {
	const reel = await importOriginal<typeof import("../src/blocs/rendu")>();
	return { ...reel, rendreBloc: vi.fn(reel.rendreBloc) };
});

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

	it("enregistre le post-processeur de lecture des couleurs (aucun conflit possible, contrairement aux langages)", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		expect(enregistrementsDe(plugin).postProcesseurs).toHaveLength(1);
	});

	it("complète des réglages enregistrés partiels avec les valeurs par défaut", async () => {
		const plugin = creerPlugin();
		await plugin.saveData({ caractereMenu: "!" });
		await plugin.onload();
		expect(plugin.settings).toEqual({ ...DEFAULT_SETTINGS, caractereMenu: "!" });
	});

	it("un caractère de menu invalide dans data.json est corrigé au chargement (sinon le menu ne s'ouvrirait jamais)", async () => {
		const plugin = creerPlugin();
		await plugin.saveData({ caractereMenu: "ab" });
		await plugin.onload();
		expect(plugin.settings.caractereMenu).toBe("/");
	});

	it("tolère un data.json qui n'est pas un objet", async () => {
		const plugin = creerPlugin();
		await plugin.saveData("n'importe quoi");
		await plugin.onload();
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
	});

	/**
	 * Un plugin chargé avec un espace de travail espion : `updateOptions` est ce qu'Obsidian
	 * appelle quand le tableau d'extensions du plugin change (le mock du module ne le porte pas,
	 * `creerApp` restant minimal pour les autres tests).
	 */
	function creerPluginAvecMenu(): { plugin: NotionFlowPlugin; miseAJourOptions: ReturnType<typeof vi.fn> } {
		const miseAJourOptions = vi.fn();
		const app = { workspace: { updateOptions: miseAJourOptions } } as unknown as App;
		return { plugin: new NotionFlowPlugin(app, manifeste), miseAJourOptions };
	}

	it("enregistre l'extension du menu slash via chargementExtensions, muni des réglages chargés", async () => {
		const { plugin, miseAJourOptions } = creerPluginAvecMenu();
		await plugin.saveData({ caractereMenu: "!" });
		await plugin.onload();
		const extensions = enregistrementsDe(plugin).extensions;
		expect(extensions).toHaveLength(1);
		// Un tableau : Obsidian le lit à chaque (re)création d'éditeur, et le modifie à chaud.
		expect(extensions[0]).toBeInstanceOf(Array);
		// Et les éditeurs déjà ouverts reçoivent l'extension : l'espace de travail est averti.
		expect(miseAJourOptions).toHaveBeenCalled();
	});

	it("un réglage du menu change recrée l'extension dans le même tableau, sans enregistrer deux fois", async () => {
		const { plugin, miseAJourOptions } = creerPluginAvecMenu();
		await plugin.onload();
		const extensions = enregistrementsDe(plugin).extensions;
		expect(extensions).toHaveLength(1);
		const avant = (extensions[0] as unknown[])[0];
		miseAJourOptions.mockClear();
		plugin.reconfigurerMenuSlash();
		// Le même tableau, une extension neuve : Obsidian relit le tableau à updateOptions.
		expect(extensions).toHaveLength(1);
		expect((extensions[0] as unknown[])[0]).not.toBe(avant);
		expect(miseAJourOptions).toHaveBeenCalled();
		// Une reconfiguration ne duplique pas l'enregistrement.
		plugin.reconfigurerMenuSlash();
		expect(enregistrementsDe(plugin).extensions).toHaveLength(1);
	});

	it("le réglage du caractère atteint la facet de l'extension enregistrée, y compris après reconfiguration", async () => {
		const { plugin } = creerPluginAvecMenu();
		await plugin.saveData({ caractereMenu: "!" });
		await plugin.onload();
		// Ce qu'un éditeur voit réellement : la facet lue dans un état muni du tableau enregistré.
		const facetDe = (): ReglagesMenuSlash => EditorState.create({ extensions: enregistrementsDe(plugin).extensions }).facet(FACET_REGLAGES);
		expect(facetDe()).toEqual({ declencheur: "!", placeholder: true });
		plugin.settings.caractereMenu = ";";
		plugin.settings.placeholderMenu = false;
		plugin.reconfigurerMenuSlash();
		expect(facetDe()).toEqual({ declencheur: ";", placeholder: false });
	});

	it("le réglage des poignées atteint son facet, y compris après reconfiguration", async () => {
		const { plugin } = creerPluginAvecMenu();
		await plugin.saveData({ poigneesActivees: false });
		await plugin.onload();
		const facetDe = (): ReglagesPoignees => EditorState.create({ extensions: enregistrementsDe(plugin).extensions }).facet(FACET_POIGNEES);
		expect(facetDe()).toEqual({ activees: false });
		plugin.settings.poigneesActivees = true;
		plugin.reconfigurerPoignees();
		expect(facetDe()).toEqual({ activees: true });
		// Le tableau reste unique : une reconfiguration ne duplique pas l'enregistrement.
		expect(enregistrementsDe(plugin).extensions).toHaveLength(1);
	});

	it("le réglage de la toolbar atteint son facet, y compris après reconfiguration", async () => {
		const { plugin } = creerPluginAvecMenu();
		await plugin.saveData({ toolbarSelection: false });
		await plugin.onload();
		const facetDe = (): ReglagesToolbar => EditorState.create({ extensions: enregistrementsDe(plugin).extensions }).facet(FACET_TOOLBAR);
		expect(facetDe()).toEqual({ activees: false });
		plugin.settings.toolbarSelection = true;
		plugin.reconfigurerToolbar();
		expect(facetDe()).toEqual({ activees: true });
		// Le tableau reste unique : une reconfiguration ne duplique pas l'enregistrement.
		expect(enregistrementsDe(plugin).extensions).toHaveLength(1);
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

	it("un caractère de menu invalide retombe sur « / » ; un caractère valide, même non latin, est conservé", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		const [texte] = controlesReglages.get(onglet.containerEl)!;
		// Plusieurs caractères, lettre, accentué, chiffre, espace : le menu ne s'ouvrirait pas à la frappe.
		for (const invalide of ["ab", "!!", "a", "é", "7", " ", "\t"]) {
			await texte!.declencher(invalide);
			expect(plugin.settings.caractereMenu, JSON.stringify(invalide)).toBe("/");
		}
		await texte!.declencher(";");
		expect(plugin.settings.caractereMenu).toBe(";");
		await texte!.declencher("→");
		expect(plugin.settings.caractereMenu).toBe("→");
		// La règle appliquée est celle que promet la description du réglage (cohérence i18n).
		const description = t("reglages.caractereMenu.desc");
		expect(description).toContain("Un seul caractère");
		expect(description).toContain("ni lettre");
		expect(description).toContain("ni chiffre");
		expect(description).toContain("espace");
	});
});

describe("langage de bloc déjà pris par un autre plugin (ex. Buttons : ```button)", () => {
	function ctxMarkdown(): { ctx: MarkdownPostProcessorContext; addChild: ReturnType<typeof vi.fn> } {
		const addChild = vi.fn();
		return { ctx: { sourcePath: "Notes/N.md", addChild } as unknown as MarkdownPostProcessorContext, addChild };
	}

	beforeEach(() => {
		viderNotices();
		vi.mocked(rendreBloc).mockClear();
	});

	it("le chargement ne rejette pas, les autres langages sont enregistrés et le conflit est signalé par une notice nommant le langage", async () => {
		const plugin = creerPlugin();
		enregistrementsDe(plugin).langagesPris.add("button");
		await expect(plugin.onload()).resolves.toBeUndefined();
		const acceptes = enregistrementsDe(plugin)
			.processeursBlocs.filter((p) => !p.refuse)
			.map((p) => p.langage)
			.sort();
		expect(acceptes).toEqual(TYPES_BLOC.filter((type) => type !== "button").sort());
		expect(messagesNotices()).toEqual([t("bloc.conflitLangage", { langage: "button" })]);
		expect(messagesNotices()[0]).toContain("```button");
		expect(messagesNotices()[0]).toContain("lecture");
	});

	it("le gestionnaire déjà passé à Obsidian pour le langage pris ne rend rien (il rappellerait sinon notre rendu en lecture)", async () => {
		const plugin = creerPlugin();
		enregistrementsDe(plugin).langagesPris.add("button");
		await plugin.onload();
		const fuite = enregistrementsDe(plugin).processeursBlocs.find((p) => p.langage === "button");
		expect(fuite?.refuse).toBe(true);
		const el = document.createElement("div");
		const { ctx, addChild } = ctxMarkdown();
		await fuite?.gestionnaire("label: Go\nactions:\n  - type: open\n    valeur: N", el, ctx);
		expect(el.childNodes).toHaveLength(0);
		expect(addChild).not.toHaveBeenCalled();
		expect(rendreBloc).not.toHaveBeenCalled();
	});

	it("le gestionnaire d'un autre langage rend normalement", async () => {
		const plugin = creerPlugin();
		enregistrementsDe(plugin).langagesPris.add("button");
		await plugin.onload();
		const etiquette = enregistrementsDe(plugin).processeursBlocs.find((p) => p.langage === "label");
		const el = document.createElement("div");
		const { ctx, addChild } = ctxMarkdown();
		await etiquette?.gestionnaire("texte: Salut", el, ctx);
		expect(el.querySelector(".nf-label")?.textContent).toBe("Salut");
		expect(addChild).toHaveBeenCalledTimes(1);
		expect(rendreBloc).toHaveBeenCalledTimes(1);
	});

	it("plusieurs conflits : une notice par langage, tous les autres langages enregistrés", async () => {
		const plugin = creerPlugin();
		enregistrementsDe(plugin).langagesPris.add("button").add("rating");
		await plugin.onload();
		expect(messagesNotices()).toEqual([
			t("bloc.conflitLangage", { langage: "button" }),
			t("bloc.conflitLangage", { langage: "rating" }),
		]);
		const acceptes = enregistrementsDe(plugin).processeursBlocs.filter((p) => !p.refuse);
		expect(acceptes.map((p) => p.langage).sort()).toEqual(["card", "label", "progress", "toc"]);
		// Les réglages et l'onglet sont bien chargés malgré le conflit.
		expect(enregistrementsDe(plugin).onglets).toHaveLength(1);
	});

	it("une autre erreur d'enregistrement n'est pas présentée comme un conflit : notice distincte avec le message réel, garde coupée, autres langages enregistrés", async () => {
		const plugin = creerPlugin();
		enregistrementsDe(plugin).erreursAutres.set("card", "boom inattendu");
		await expect(plugin.onload()).resolves.toBeUndefined();
		const messages = messagesNotices();
		expect(messages).toHaveLength(1);
		expect(messages[0]).toBe(t("bloc.enregistrementImpossible", { langage: "card", detail: "Error: boom inattendu" }));
		expect(messages[0]).not.toContain("déjà pris");
		const fuite = enregistrementsDe(plugin).processeursBlocs.find((p) => p.langage === "card");
		const el = document.createElement("div");
		const { ctx, addChild } = ctxMarkdown();
		await fuite?.gestionnaire("titre: T", el, ctx);
		expect(el.childNodes).toHaveLength(0);
		expect(addChild).not.toHaveBeenCalled();
		expect(enregistrementsDe(plugin).processeursBlocs.filter((p) => !p.refuse)).toHaveLength(5);
	});

	it("le message réel d'une autre erreur est tronqué dans la notice", async () => {
		const plugin = creerPlugin();
		enregistrementsDe(plugin).erreursAutres.set("label", "x".repeat(1000));
		await plugin.onload();
		const [message] = messagesNotices();
		expect(message!.length).toBeLessThan(400);
		expect(message).toContain("…");
	});

	it("sans conflit : aucune notice, tous les langages acceptés", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		expect(messagesNotices()).toEqual([]);
		expect(enregistrementsDe(plugin).processeursBlocs.filter((p) => !p.refuse)).toHaveLength(6);
	});
});
