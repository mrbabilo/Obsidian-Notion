// @vitest-environment jsdom
import { EditorState } from "@codemirror/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App, MarkdownPostProcessorContext, PluginManifest } from "obsidian";
import NotionFlowPlugin from "../src/main";
import { desactiverReglesTemplater } from "../src/modeles/auto";
import { rendreBloc } from "../src/blocs/rendu";
import { TYPES_BLOC } from "../src/blocs/types";
import { DEFAULT_SETTINGS } from "../src/settings";
import { CLASSE_PANNEAU_REPLIE } from "../src/panneau";
import { t } from "../src/i18n";
import { FACET_REGLAGES, type ReglagesMenuSlash } from "../src/slash/extension";
import { FACET_POIGNEES, type ReglagesPoignees } from "../src/poignees/extension";
import { FACET_TOOLBAR, type ReglagesToolbar } from "../src/toolbar/extension";
import { controlesReglages, creerApp, enregistrementsDe, Events, messagesNotices, viderNotices } from "./mocks/obsidian";
import { MODULE_MENU_NATIF } from "../src/compat/menu-natif";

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
			modelesAutoActives: false,
			modelesAuto: [],
			stylesGlobaux: { h1: {}, h2: {}, h3: {}, bloc: {} },
			dossierBibliotheque: "05 Pièces jointes/Bibliothèque",
			jetonNotion: "",
			dossierImportNotion: "Import Notion",
		});
	});

	it("charge les réglages par défaut et enregistre l'onglet de réglages", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		expect(plugin.settings).toEqual(DEFAULT_SETTINGS);
		expect(enregistrementsDe(plugin).onglets).toHaveLength(1);
	});

	it("enregistre les commandes de la bibliothèque d'images (tâche 17), du menu de la page (v1.x) et de l'import Notion (v2), en français", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const commandes = enregistrementsDe(plugin).commandes;
		expect(commandes.map((c) => c.id)).toEqual(["bibliotheque-inserer-illustration", "bibliotheque-banniere", "import-notion", "menu-page"]);
		for (const commande of commandes.slice(0, 2)) {
			expect(commande.name).toContain("Bibliothèque");
			expect(typeof commande.callback).toBe("function");
		}
		expect(commandes[2]!.name).toBe(t("commande.importNotion"));
		expect(typeof commandes[2]!.callback).toBe("function");
		expect(commandes[3]!.name).toBe(t("commande.menuPage"));
		expect(typeof commandes[3]!.callback).toBe("function");
	});

	it("pose l'icône de ruban du menu de la page", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const rubans = enregistrementsDe(plugin).rubans;
		expect(rubans).toHaveLength(1);
		expect(rubans[0]!.icone).toBe("more-horizontal");
		expect(rubans[0]!.titre).toBe(t("commande.menuPage"));
		expect(typeof rubans[0]!.rappel).toBe("function");
	});

	it("enregistre les post-processeurs de lecture (couleurs T13, puces T16) — aucun conflit possible, contrairement aux langages", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		expect(enregistrementsDe(plugin).postProcesseurs).toHaveLength(2);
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

	/** Un plugin chargé avec un app complet (vault/workspace événementiels, plugins optionnels). */
	function creerPluginAvecMenu(): { plugin: NotionFlowPlugin; miseAJourOptions: ReturnType<typeof vi.fn> } {
		const miseAJourOptions = vi.fn();
		const app = {
			vault: new Events(),
			workspace: Object.assign(new Events(), { updateOptions: miseAJourOptions, onLayoutReady: () => {} }),
		} as unknown as App;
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
		// Texte, 5 interrupteurs, texte du dossier de la bibliothèque (tâche 17), jeton et dossier de
		// l'import Notion (v2), bouton d'ajout de règle, 3 menus + 3 cases de gras, 1 menu de bloc
		// (tâche 15 ; les règles sont rendues avant les styles).
		expect(controlesReglages.get(onglet!.containerEl)).toHaveLength(17);
		// Les clés de ces textes sont composées dynamiquement : le test de src/ ne les voit pas.
		for (const cle of ["placeholderMenu", "poigneesActivees", "toolbarSelection", "panneauProprietesReplie", "modelesAutoActives"]) {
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

	it("le dossier de bibliothèque est normalisé au réglage comme au chargement (trim, slashes finaux, non-chaîne → défaut)", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		await controlesReglages.get(onglet.containerEl)![6]!.declencher(" Biblio /");
		expect(plugin.settings.dossierBibliotheque).toBe("Biblio");
		expect(await plugin.loadData()).toMatchObject({ dossierBibliotheque: "Biblio" });

		const plugin2 = creerPlugin();
		await plugin2.saveData({ dossierBibliotheque: 42 });
		await plugin2.onload();
		expect(plugin2.settings.dossierBibliotheque).toBe("05 Pièces jointes/Bibliothèque");
	});
});

describe("panneau des propriétés replié (tâche 18)", () => {
	afterEach(() => {
		document.body.classList.remove(CLASSE_PANNEAU_REPLIE);
	});

	it("au chargement, la classe suit le réglage enregistré", async () => {
		const plugin = creerPlugin();
		await plugin.saveData({ panneauProprietesReplie: true });
		await plugin.onload();
		expect(document.body.classList.contains(CLASSE_PANNEAU_REPLIE)).toBe(true);

		const plugin2 = creerPlugin();
		await plugin2.onload();
		expect(document.body.classList.contains(CLASSE_PANNEAU_REPLIE)).toBe(false);
	});

	it("l'interrupteur de l'onglet pose et retire la classe immédiatement", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		// Texte, puis les 5 interrupteurs : le panneau des propriétés est le 4e (index 4).
		const interrupteur = controlesReglages.get(onglet.containerEl)![4]!;
		await interrupteur.declencher(true);
		expect(plugin.settings.panneauProprietesReplie).toBe(true);
		expect(document.body.classList.contains(CLASSE_PANNEAU_REPLIE)).toBe(true);
		await interrupteur.declencher(false);
		expect(document.body.classList.contains(CLASSE_PANNEAU_REPLIE)).toBe(false);
	});
});

describe("styles globaux (tâche 15)", () => {
	/** Ordre des contrôles de l'onglet : texte, 5 interrupteurs, bouton d'ajout, puis les styles. */
	function afficherOnglet(plugin: NotionFlowPlugin) {
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		return controlesReglages.get(onglet.containerEl)!;
	}

	afterEach(() => {
		document.body.removeAttribute("style");
	});

	it("un changement de couleur s'enregistre et s'applique sur body", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const controles = afficherOnglet(plugin);
		await controles[10]!.declencher("green"); // menu de couleur du titre 1
		expect(plugin.settings.stylesGlobaux.h1.couleur).toBe("green");
		expect(document.body.style.getPropertyValue("--nf-h1-couleur")).toBe("var(--nf-palette-green)");
		expect(await plugin.loadData()).toMatchObject({ stylesGlobaux: { h1: { couleur: "green" } } });
	});

	it("la case de gras pose la variable de graisse ; le bloc pose la variable de bloc", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const controles = afficherOnglet(plugin);
		await controles[11]!.declencher(true); // case de gras du titre 1
		await controles[16]!.declencher("red_background"); // menu de couleur des blocs
		expect(plugin.settings.stylesGlobaux.h1.gras).toBe(true);
		expect(document.body.style.getPropertyValue("--nf-h1-gras")).toBe("800");
		expect(document.body.style.getPropertyValue("--nf-bloc-couleur")).toBe("var(--nf-palette-red_background)");
	});

	it("« Par défaut » retire la variable (héritage du thème, pas l'ancienne valeur)", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const controles = afficherOnglet(plugin);
		await controles[10]!.declencher("green");
		await controles[10]!.declencher("");
		expect(document.body.style.getPropertyValue("--nf-h1-couleur")).toBe("");
	});

	it("des styles corrompus dans data.json retombent sur l'héritage au chargement", async () => {
		const plugin = creerPlugin();
		await plugin.saveData({
			stylesGlobaux: { h1: { couleur: "turquoise", gras: "oui" }, h2: { couleur: "pink", gras: true } },
		});
		await plugin.onload();
		expect(plugin.settings.stylesGlobaux).toEqual({ h1: {}, h2: { couleur: "pink", gras: true }, h3: {}, bloc: {} });
	});

	it("au chargement, les styles réglés sont appliqués sur body", async () => {
		const plugin = creerPlugin();
		await plugin.saveData({ stylesGlobaux: { h1: {}, h2: {}, h3: {}, bloc: { couleur: "blue" } } });
		await plugin.onload();
		expect(document.body.style.getPropertyValue("--nf-bloc-couleur")).toBe("var(--nf-palette-blue)");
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

describe("modèles automatiques par dossier (tâche 14)", () => {
	beforeEach(() => viderNotices());

	/** Un app complet, avec (ou sans) Templater installé et ses réglages non officiels. */
	function creerAppAvecTemplater(reglagesTemplater: unknown | undefined): NotionFlowPlugin {
		const app = {
			vault: new Events(),
			workspace: Object.assign(new Events(), { updateOptions: () => {}, onLayoutReady: () => {} }),
			...(reglagesTemplater === undefined ? {} : { plugins: { plugins: { "templater-obsidian": { settings: reglagesTemplater } } } }),
		} as unknown as App;
		return new NotionFlowPlugin(app, manifeste);
	}

	it("un data.json malformé est assaini au chargement : interrupteur coercé, règles invalides jetées", async () => {
		const plugin = creerAppAvecTemplater(undefined);
		await plugin.saveData({ modelesAutoActives: "oui", modelesAuto: [{ dossier: "02", modele: "M" }, "x", { dossier: "" }] });
		await plugin.onload();
		expect(plugin.settings.modelesAutoActives).toBe(false);
		expect(plugin.settings.modelesAuto).toEqual([{ dossier: "02", modele: "M" }]);
	});

	it("Templater actif sur un dossier réglé : la règle est retirée et sauvegardée, une notice nomme le dossier", async () => {
		const plugin = creerAppAvecTemplater({
			enable_folder_templates: true,
			folder_templates: [{ folder: "02", template: "t.md" }],
		});
		await plugin.saveData({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02", modele: "M" }, { dossier: "03", modele: "N" }],
		});
		await plugin.onload();
		expect(plugin.settings.modelesAuto).toEqual([{ dossier: "03", modele: "N" }]);
		expect(await plugin.loadData()).toMatchObject({ modelesAuto: [{ dossier: "03", modele: "N" }] });
		expect(messagesNotices()).toEqual([t("modeles.templater", { dossiers: "02" })]);
	});

	it("Templater actif mais dossiers disjoints, ou déclencheur inactif : rien ne bouge, aucune notice", async () => {
		const plugin = creerAppAvecTemplater({
			enable_folder_templates: true,
			folder_templates: [{ folder: "09 Archive", template: "t.md" }],
		});
		await plugin.saveData({ modelesAutoActives: true, modelesAuto: [{ dossier: "02", modele: "M" }] });
		await plugin.onload();
		expect(plugin.settings.modelesAuto).toEqual([{ dossier: "02", modele: "M" }]);
		expect(messagesNotices()).toEqual([]);

		const plugin2 = creerAppAvecTemplater({
			enable_folder_templates: false,
			folder_templates: [{ folder: "02", template: "t.md" }],
		});
		await plugin2.saveData({ modelesAutoActives: true, modelesAuto: [{ dossier: "02", modele: "M" }] });
		await plugin2.onload();
		expect(plugin2.settings.modelesAuto).toEqual([{ dossier: "02", modele: "M" }]);
		expect(messagesNotices()).toEqual([]);
	});

	it("desactiverReglesTemplater est idempotent : un second passage ne retire rien de plus, aucune notice", async () => {
		const plugin = creerAppAvecTemplater({
			enable_folder_templates: true,
			folder_templates: [{ folder: "02", template: "t.md" }],
		});
		await plugin.saveData({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02", modele: "M" }, { dossier: "03", modele: "N" }],
		});
		await plugin.onload();
		viderNotices();
		const dossiers = await desactiverReglesTemplater(plugin);
		expect(dossiers).toEqual([]);
		expect(plugin.settings.modelesAuto).toEqual([{ dossier: "03", modele: "N" }]);
		expect(messagesNotices()).toEqual([]);
	});

	it("l'ajout d'une règle vide n'écrit pas dans data.json : la sauvegarde suit la première saisie", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		const [boutonAjouter] = controlesReglages.get(onglet.containerEl)!.slice(9);
		await boutonAjouter!.declencher(true);
		expect(plugin.settings.modelesAuto).toEqual([{ dossier: "", modele: "" }]);
		// Rien de persisté tant que rien n'est saisi (la règle vide serait jetée au rechargement).
		expect(await plugin.loadData()).toBeNull();
		await onglet.display();
		const [champDossier] = controlesReglages.get(onglet.containerEl)!.slice(9);
		await champDossier!.declencher("02 Notes");
		expect(await plugin.loadData()).toMatchObject({ modelesAuto: [{ dossier: "02 Notes", modele: "" }] });
	});

	it("l'interrupteur des modèles automatiques s'enregistre comme les autres", async () => {		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		const [interrupteur] = controlesReglages.get(onglet.containerEl)!.slice(5);
		await interrupteur!.declencher(true);
		expect(plugin.settings.modelesAutoActives).toBe(true);
		expect(await plugin.loadData()).toMatchObject({ modelesAutoActives: true });
	});

	it("une règle s'ajoute depuis l'onglet, s'édite, puis se supprime", async () => {
		const plugin = creerPlugin();
		await plugin.onload();
		const onglet = enregistrementsDe(plugin).onglets[0]!;
		onglet.display();
		const controles = controlesReglages.get(onglet.containerEl)!;
		// Aucune règle : le dernier contrôle de la section règles est le bouton « ajouter »
		// (après le texte du dossier de bibliothèque, tâche 17).
		await controles[9]!.declencher(true);
		expect(plugin.settings.modelesAuto).toEqual([{ dossier: "", modele: "" }]);

		onglet.display();
		const reRendus = controlesReglages.get(onglet.containerEl)!;
		// Texte, 5 interrupteurs, texte bibliothèque, jeton + dossier d'import, 2 textes de la
		// règle, bouton supprimer, bouton ajouter, 7 contrôles de styles (tâche 15).
		expect(reRendus).toHaveLength(20);
		await reRendus[9]!.declencher("02 Notes");
		await reRendus[10]!.declencher("Modèles/Note.md");
		expect(plugin.settings.modelesAuto).toEqual([{ dossier: "02 Notes", modele: "Modèles/Note.md" }]);
		expect(await plugin.loadData()).toMatchObject({ modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Note.md" }] });

		await reRendus[11]!.declencher(true); // bouton « supprimer » de la règle
		expect(plugin.settings.modelesAuto).toEqual([]);
	});
});

describe("coexistence avec le menu slash natif d'Obsidian", () => {
	/** Un module principal factice, avec son état. */
	function moduleNatif(actif: boolean) {
		const module = {
			enabled: actif,
			disable: vi.fn(() => {
				module.enabled = false;
			}),
			enable: vi.fn(() => {
				module.enabled = true;
			}),
		};
		return module;
	}

	function appAvecMenuNatif(module: ReturnType<typeof moduleNatif>): App {
		const app = creerApp();
		(app as unknown as { internalPlugins: unknown }).internalPlugins = { plugins: { [MODULE_MENU_NATIF]: module } };
		return app;
	}

	beforeEach(() => viderNotices());

	it("désactive le module natif au chargement (deux menus sur « / » se disputeraient le clavier) et le réactive au déchargement", async () => {
		const module = moduleNatif(true);
		const plugin = new NotionFlowPlugin(appAvecMenuNatif(module), manifeste);
		await plugin.onload();
		expect(module.enabled).toBe(false);
		expect(messagesNotices()).toEqual([t("compat.menuNatif.desactive")]);
		plugin.onunload();
		expect(module.enabled).toBe(true);
	});

	it("ne touche pas à un module natif déjà désactivé, et ne le réactive pas au déchargement", async () => {
		const module = moduleNatif(false);
		const plugin = new NotionFlowPlugin(appAvecMenuNatif(module), manifeste);
		await plugin.onload();
		expect(module.disable).not.toHaveBeenCalled();
		expect(messagesNotices()).toEqual([]);
		plugin.onunload();
		expect(module.enable).not.toHaveBeenCalled();
		expect(module.enabled).toBe(false);
	});

	it("le conflit n'existe que sur « / » : un autre caractère de déclencheur laisse le module natif tranquille", async () => {
		const module = moduleNatif(true);
		const plugin = new NotionFlowPlugin(appAvecMenuNatif(module), manifeste);
		await plugin.saveData({ caractereMenu: "!" });
		await plugin.onload();
		expect(module.enabled).toBe(true);
		expect(module.disable).not.toHaveBeenCalled();
		expect(messagesNotices()).toEqual([]);
	});

	it("changer le caractère à chaud suit : « / » coupe le module natif, un autre caractère le rend", async () => {
		const module = moduleNatif(true);
		const plugin = new NotionFlowPlugin(appAvecMenuNatif(module), manifeste);
		await plugin.onload();
		expect(module.enabled).toBe(false);

		plugin.settings.caractereMenu = "!";
		plugin.reconfigurerMenuSlash();
		expect(module.enabled).toBe(true);

		plugin.settings.caractereMenu = "/";
		plugin.reconfigurerMenuSlash();
		expect(module.enabled).toBe(false);
	});

	it("si la réactivation échoue au déchargement, une notice le dit", async () => {
		const module = moduleNatif(true);
		delete (module as { enable?: unknown }).enable; // le module natif sans API publique : échec.
		const plugin = new NotionFlowPlugin(appAvecMenuNatif(module), manifeste);
		await plugin.onload();
		viderNotices();
		plugin.onunload();
		expect(module.enabled).toBe(false);
		expect(messagesNotices()).toEqual([t("compat.menuNatif.reactivationEchouee")]);
	});
});
