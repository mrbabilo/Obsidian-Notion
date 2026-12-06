import { beforeEach, describe, expect, it, vi } from "vitest";
import type { App, Component, MarkdownPostProcessorContext, PluginManifest, TFile } from "obsidian";
import NotionFlowPlugin from "../../src/main";
import { t } from "../../src/i18n";
import { oublierAvertissements } from "../../src/blocs/donnees";
import { brancherDonnees, noteApresClic } from "../../src/blocs/liaison";
import { creerElementBloc, rendreBloc } from "../../src/blocs/rendu";
import type { BlocConfig, ContexteRendu, TypeBloc } from "../../src/blocs/types";
import { Events, MarkdownRenderChild, creerApp, creerCycle, enregistrementsDe, messagesNotices, viderNotices } from "../mocks/obsidian";

/** Laisse s'exécuter les promesses et minuteries en attente (lectures et écritures asynchrones). */
const vider = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Cache de métadonnées simulé : un émetteur d'événements (`changed`) et un frontmatter modifiable. */
class CacheFaux extends Events {
	/** `undefined` : cache pas prêt ou note sans frontmatter. */
	frontmatter: Record<string, unknown> | undefined;
	getFileCache = vi.fn((_f: TFile) => (this.frontmatter ? { frontmatter: this.frontmatter } : null));
	constructor(frontmatter: Record<string, unknown> | undefined) {
		super();
		this.frontmatter = frontmatter;
	}
}

interface OptionsMonde {
	/** Frontmatter visible dans le cache d'Obsidian. */
	cache?: Record<string, unknown>;
	/** Texte de la note sur « disque » (relu quand le cache n'a rien). */
	texte?: string;
	sansFichier?: boolean;
	/** Extension du fichier de la note (défaut : `md`) ; `canvas` simule une carte de canvas. */
	extension?: string;
	/** Chemin de la note (défaut : `Notes/N.md`). */
	sourcePath?: string;
	/**
	 * Le cache d'Obsidian ne reflète l'écriture qu'au moment de l'écho `changed`, déclenché
	 * **après** la résolution de `processFrontMatter` (comme le vrai : l'indexation est asynchrone).
	 */
	echoDiffere?: boolean;
	/** Écriture rejetée avec cette erreur. */
	ecritureRejette?: Error;
	/** Écriture suspendue jusqu'à `liberer()` (pour observer l'affichage optimiste). */
	ecritureSuspendue?: boolean;
}

/** Faux Obsidian : coffre, cache, `processFrontMatter` qui écrit puis déclenche `changed` comme le fait Obsidian. */
function creerMonde(options: OptionsMonde = {}) {
	const sourcePath = options.sourcePath ?? "Notes/N.md";
	const fichier = { path: sourcePath, extension: options.extension ?? "md" } as TFile;
	const cache = new CacheFaux(options.cache);
	const cachedRead = vi.fn(async (_f: TFile) => options.texte ?? "");
	const liberations: (() => void)[] = [];
	const ecritures: Record<string, unknown>[] = [];
	const processFrontMatter = vi.fn(async (f: TFile, fn: (fm: Record<string, unknown>) => void) => {
		if (options.ecritureSuspendue) await new Promise<void>((resolve) => liberations.push(resolve));
		if (options.ecritureRejette) throw options.ecritureRejette;
		const fm = { ...(cache.frontmatter ?? {}) };
		fn(fm);
		ecritures.push({ ...fm });
		const publier = (): void => {
			cache.frontmatter = fm;
			cache.trigger("changed", f, "", {});
		};
		if (options.echoDiffere) setTimeout(publier, 5);
		else publier();
	});
	// Le faux Obsidian hérite de `creerApp()` : le plugin y est chargé, et son chargement appelle
	// `workspace.updateOptions()` (reconstruction des éditeurs après enregistrement des extensions).
	// Le vault étend celui de `creerApp()` (un `Events`) : le plugin s'y est branché pour les
	// modèles automatiques (tâche 14) ; les méthodes spécifiques au test s'ajoutent dessus.
	const base = creerApp();
	const app = {
		...base,
		vault: Object.assign(base.vault, {
			getFileByPath: (c: string) => (c === sourcePath && !options.sansFichier ? fichier : null),
			cachedRead,
		}),
		metadataCache: cache,
		fileManager: { processFrontMatter },
	} as unknown as App;
	const ctx: ContexteRendu = { app, plugin: {} as NotionFlowPlugin, sourcePath };
	return {
		app,
		ctx,
		cache,
		fichier,
		cachedRead,
		processFrontMatter,
		ecritures,
		/** Termine une écriture suspendue. */
		liberer: () => liberations.shift()?.(),
	};
}

/** Rend et branche un bloc ; `cycle` est le composant de vie du bloc, chargé. */
function monter(type: TypeBloc, config: BlocConfig, ctx: ContexteRendu) {
	const cycle = creerCycle();
	const el = creerElementBloc(type, config, ctx, document);
	brancherDonnees(el, type, config, ctx, cycle);
	return { el, cycle };
}

const PROGRESS: BlocConfig = { type: "progress", propriete: "avancement" };
const RATING: BlocConfig = { type: "rating", propriete: "note", max: 5 };

function largeur(el: HTMLElement): string | undefined {
	return el.querySelector<HTMLElement>(".nf-progress__remplissage")?.style.width;
}
function etoiles(el: HTMLElement): HTMLElement[] {
	return [...el.querySelectorAll<HTMLElement>(".nf-rating__etoile")];
}
function pleines(el: HTMLElement): number {
	return el.querySelectorAll(".nf-rating__etoile--pleine").length;
}

beforeEach(() => {
	viderNotices();
	oublierAvertissements();
});

describe("noteApresClic", () => {
	it("choisit l'étoile cliquée, sauf si c'est la note actuelle (retour à 0)", () => {
		expect(noteApresClic(3, null)).toBe(3);
		expect(noteApresClic(3, 0)).toBe(3);
		expect(noteApresClic(3, 2)).toBe(3);
		expect(noteApresClic(3, 3)).toBe(0);
	});
});

describe("progress lié au frontmatter", () => {
	it("affiche la valeur du cache et suit une modification faite ailleurs (panneau Propriétés, Bases)", async () => {
		const { ctx, cache, fichier } = creerMonde({ cache: { avancement: 40 } });
		const { el } = monter("progress", PROGRESS, ctx);
		expect(largeur(el)).toBe("40%");
		cache.frontmatter = { avancement: 75 };
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(largeur(el)).toBe("75%");
		expect(el.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow")).toBe("75");
		expect(el.querySelector(".nf-progress__valeur")?.textContent).toBe("75 %");
	});

	it("passe de vide à rempli quand la propriété apparaît, et revient à vide quand elle disparaît", async () => {
		const { ctx, cache, fichier } = creerMonde({ cache: {} });
		const { el } = monter("progress", PROGRESS, ctx);
		expect(el.classList.contains("nf-progress--vide")).toBe(true);
		cache.frontmatter = { avancement: 10 };
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(el.classList.contains("nf-progress--vide")).toBe(false);
		expect(largeur(el)).toBe("10%");
		cache.frontmatter = {};
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(el.classList.contains("nf-progress--vide")).toBe(true);
		expect(largeur(el)).toBe("0%");
		expect(el.querySelector("[role=progressbar]")?.hasAttribute("aria-valuenow")).toBe(false);
	});

	it("cache pas prêt au premier rendu : relit la note (BOM + CRLF) et complète l'affichage", async () => {
		const { ctx } = creerMonde({ texte: "﻿---\r\navancement: 65\r\n---\r\nCorps" });
		const { el } = monter("progress", PROGRESS, ctx);
		expect(el.classList.contains("nf-progress--vide")).toBe(true);
		await vider();
		expect(el.classList.contains("nf-progress--vide")).toBe(false);
		expect(largeur(el)).toBe("65%");
	});

	it("accepte « 40% » écrit dans la propriété", async () => {
		const { ctx } = creerMonde({ cache: { avancement: "40%" } });
		const { el } = monter("progress", PROGRESS, ctx);
		expect(largeur(el)).toBe("40%");
	});

	it("ignore les modifications d'une autre note", async () => {
		const { ctx, cache } = creerMonde({ cache: { avancement: 40 } });
		const { el } = monter("progress", PROGRESS, ctx);
		await vider();
		cache.getFileCache.mockClear();
		cache.frontmatter = { avancement: 90 };
		cache.trigger("changed", { path: "Autre.md" } as TFile, "", {});
		await vider();
		expect(cache.getFileCache).not.toHaveBeenCalled();
		expect(largeur(el)).toBe("40%");
	});

	it("suit un renommage : même objet fichier au nouveau chemin → rafraîchi ; autre objet à l'ancien chemin → ignoré", async () => {
		const { ctx, cache, fichier } = creerMonde({ cache: { avancement: 10 } });
		const { el } = monter("progress", PROGRESS, ctx);
		await vider();
		// Obsidian renomme en place : c'est le même objet `TFile`, dont le chemin change.
		(fichier as { path: string }).path = "Nouveau/Nom.md";
		cache.frontmatter = { avancement: 55 };
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(largeur(el)).toBe("55%");

		// Un fichier distinct qui occupe l'ancien chemin n'est pas la note du bloc.
		cache.getFileCache.mockClear();
		cache.frontmatter = { avancement: 90 };
		cache.trigger("changed", { path: "Notes/N.md", extension: "md" } as TFile, "", {});
		await vider();
		expect(cache.getFileCache).not.toHaveBeenCalled();
		expect(largeur(el)).toBe("55%");
	});

	it("un fichier distinct qui porte désormais le chemin de la note du bloc la rafraîchit", async () => {
		const { ctx, cache } = creerMonde({ cache: { avancement: 10 } });
		const { el } = monter("progress", PROGRESS, ctx);
		await vider();
		cache.frontmatter = { avancement: 60 };
		cache.trigger("changed", { path: "Notes/N.md", extension: "md" } as TFile, "", {});
		await vider();
		expect(largeur(el)).toBe("60%");
	});

	it("YAML cassé : notice, bloc vide, aucune exception", async () => {
		const { ctx } = creerMonde({ texte: "---\navancement: [cassé\n---\n" });
		const { el } = monter("progress", PROGRESS, ctx);
		await vider();
		expect(messagesNotices()).toEqual([t("donnees.yamlInvalide", { note: "Notes/N.md" })]);
		expect(el.classList.contains("nf-progress--vide")).toBe(true);
	});

	it("note introuvable (renommée, supprimée) : notice, bloc vide, rien n'est écouté", () => {
		const { ctx, cache } = creerMonde({ sansFichier: true });
		const { el } = monter("progress", PROGRESS, ctx);
		expect(messagesNotices()).toEqual([t("donnees.fichierIntrouvable", { note: "Notes/N.md" })]);
		expect(el.classList.contains("nf-progress--vide")).toBe(true);
		expect(cache.nombreAbonnes()).toBe(0);
	});

	it("n'a aucun contrôle d'édition : seule la propriété s'édite", () => {
		const { ctx } = creerMonde({ cache: { avancement: 40 } });
		const { el } = monter("progress", PROGRESS, ctx);
		expect(el.querySelector("button, input, [role=slider], [tabindex]")).toBeNull();
	});
});

describe("note qui n'est pas une note Markdown (carte de canvas, fichier JSON)", () => {
	it("rating : lecture seule, aucun écouteur, processFrontMatter jamais appelé, une seule notice", async () => {
		const { ctx, cache, processFrontMatter, cachedRead } = creerMonde({
			extension: "canvas",
			sourcePath: "Cartes/Idees.canvas",
			cache: { note: 3 },
		});
		const a = monter("rating", RATING, ctx);
		const b = monter("rating", RATING, ctx);
		expect(messagesNotices()).toEqual([t("donnees.noteNonMarkdown", { note: "Cartes/Idees.canvas" })]);
		for (const { el } of [a, b]) {
			expect(el.getAttribute("role")).toBe("img");
			expect(el.classList.contains("nf-rating--interactif")).toBe(false);
			expect(etoiles(el).some((e) => e.hasAttribute("tabindex") || e.hasAttribute("role"))).toBe(false);
			etoiles(el)[1]?.click();
			etoiles(el)[1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		}
		await vider();
		expect(processFrontMatter).not.toHaveBeenCalled();
		expect(cachedRead).not.toHaveBeenCalled();
		expect(cache.nombreAbonnes()).toBe(0);
	});

	it("progress : lecture seule, aucun écouteur ni relecture du fichier", async () => {
		const { ctx, cache, cachedRead } = creerMonde({ extension: "canvas", sourcePath: "C.canvas" });
		const { el } = monter("progress", PROGRESS, ctx);
		await vider();
		expect(cache.nombreAbonnes()).toBe(0);
		expect(cachedRead).not.toHaveBeenCalled();
		expect(el.classList.contains("nf-progress--vide")).toBe(true);
	});

	it("n'accepte que l'extension « md » exacte (pas « markdown », pas « MD », pas vide)", () => {
		for (const extension of ["markdown", "MD", "", "md.bak", "txt"]) {
			viderNotices();
			oublierAvertissements();
			const { ctx, cache } = creerMonde({ extension });
			const { el } = monter("rating", RATING, ctx);
			expect(el.getAttribute("role"), extension).toBe("img");
			expect(cache.nombreAbonnes(), extension).toBe(0);
		}
	});
});

describe("note introuvable : une seule notice", () => {
	it("deux blocs sur un chemin inconnu ou vide ne produisent qu'une notice", () => {
		const { ctx } = creerMonde({ sansFichier: true, sourcePath: "" });
		monter("progress", PROGRESS, ctx);
		monter("rating", RATING, ctx);
		monter("rating", RATING, ctx);
		expect(messagesNotices()).toEqual([t("donnees.fichierIntrouvableSansChemin")]);
	});

	it("chemin vide : message sans guillemets vides ; chemin inconnu : le chemin est cité", () => {
		const vide = creerMonde({ sansFichier: true, sourcePath: "" });
		monter("rating", RATING, vide.ctx);
		const [messageVide] = messagesNotices();
		expect(messageVide).toBeDefined();
		expect(messageVide).not.toContain("« »");
		expect(messageVide).not.toContain("«  »");
		expect(messageVide).toContain("note de ce bloc");

		viderNotices();
		const inconnu = creerMonde({ sansFichier: true, sourcePath: "Dossier/Absente.md" });
		monter("rating", RATING, inconnu.ctx);
		expect(messagesNotices()).toEqual([t("donnees.fichierIntrouvable", { note: "Dossier/Absente.md" })]);
		expect(messagesNotices()[0]).toContain("« Dossier/Absente.md »");
	});

	it("la note retrouvée puis de nouveau perdue prévient à nouveau", () => {
		const perdu = creerMonde({ sansFichier: true });
		monter("progress", PROGRESS, perdu.ctx);
		const trouve = creerMonde({ cache: { avancement: 1 } });
		monter("progress", PROGRESS, trouve.ctx);
		monter("progress", PROGRESS, perdu.ctx);
		expect(messagesNotices()).toHaveLength(2);
	});
});

describe("désabonnement au démontage du bloc", () => {
	it("retire l'écouteur `changed` et ne touche plus au bloc après unload()", async () => {
		const { ctx, cache, fichier, cachedRead } = creerMonde({ cache: { avancement: 40 } });
		const { el, cycle } = monter("progress", PROGRESS, ctx);
		expect(cache.nombreAbonnes("changed")).toBe(1);
		cycle.unload();
		expect(cache.nombreAbonnes("changed")).toBe(0);
		cache.getFileCache.mockClear();
		cache.frontmatter = { avancement: 99 };
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(cache.getFileCache).not.toHaveBeenCalled();
		expect(cachedRead).not.toHaveBeenCalled();
		expect(largeur(el)).toBe("40%");
	});

	it("une lecture déjà lancée qui se termine après le démontage n'écrit plus dans le DOM", async () => {
		const { ctx, cache } = creerMonde({ texte: "---\navancement: 80\n---\n" });
		const { el, cycle } = monter("progress", PROGRESS, ctx);
		cycle.unload();
		await vider();
		expect(largeur(el)).toBe("0%");
		expect(cache.nombreAbonnes()).toBe(0);
	});

	it("chaque bloc a son propre abonnement, retiré avec lui", () => {
		const { ctx, cache } = creerMonde({ cache: { avancement: 1, note: 2 } });
		const a = monter("progress", PROGRESS, ctx);
		const b = monter("rating", RATING, ctx);
		expect(cache.nombreAbonnes("changed")).toBe(2);
		a.cycle.unload();
		expect(cache.nombreAbonnes("changed")).toBe(1);
		b.cycle.unload();
		expect(cache.nombreAbonnes("changed")).toBe(0);
	});

	it("un rating n'écrit plus après le démontage", async () => {
		const { ctx, processFrontMatter } = creerMonde({ cache: { note: 2 } });
		const { el, cycle } = monter("rating", RATING, ctx);
		cycle.unload();
		etoiles(el)[3]?.click();
		await vider();
		expect(processFrontMatter).not.toHaveBeenCalled();
	});
});

describe("rating lié au frontmatter", () => {
	it("est un groupe de boutons radio accessible : une étoile cochée, un seul point d'entrée au clavier", () => {
		const { ctx } = creerMonde({ cache: { note: 3 } });
		const { el } = monter("rating", RATING, ctx);
		expect(el.getAttribute("role")).toBe("radiogroup");
		expect(el.getAttribute("aria-label")).toBe(t("bloc.rating.groupe", { propriete: "note" }));
		const liste = etoiles(el);
		expect(liste.map((e) => e.getAttribute("role"))).toEqual(Array<string>(5).fill("radio"));
		expect(liste.map((e) => e.getAttribute("aria-checked"))).toEqual(["false", "false", "true", "false", "false"]);
		expect(liste.map((e) => e.tabIndex)).toEqual([-1, -1, 0, -1, -1]);
		expect(liste.every((e) => !e.hasAttribute("aria-hidden"))).toBe(true);
		expect(liste[1]?.getAttribute("aria-label")).toBe(t("bloc.rating.etoile", { n: 2, max: 5 }));
	});

	it("sans note : aucune étoile cochée, la première est le point d'entrée clavier", () => {
		const { ctx } = creerMonde({ cache: {} });
		const { el } = monter("rating", RATING, ctx);
		expect(el.classList.contains("nf-rating--vide")).toBe(true);
		expect(etoiles(el).map((e) => e.getAttribute("aria-checked"))).toEqual(Array<string>(5).fill("false"));
		expect(etoiles(el).map((e) => e.tabIndex)).toEqual([0, -1, -1, -1, -1]);
	});

	it("un clic sur l'étoile n écrit n par processFrontMatter, en conservant les autres clés", async () => {
		const { ctx, processFrontMatter, ecritures, fichier } = creerMonde({ cache: { titre: "Plan", note: 1 } });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[3]?.click();
		await vider();
		expect(processFrontMatter).toHaveBeenCalledExactlyOnceWith(fichier, expect.any(Function));
		expect(ecritures).toEqual([{ titre: "Plan", note: 4 }]);
		expect(pleines(el)).toBe(4);
		expect(messagesNotices()).toEqual([]);
	});

	it("crée la propriété quand la note n'a pas de frontmatter", async () => {
		const { ctx, ecritures } = creerMonde({ texte: "Juste du texte" });
		const { el } = monter("rating", RATING, ctx);
		await vider();
		etoiles(el)[1]?.click();
		await vider();
		expect(ecritures).toEqual([{ note: 2 }]);
		expect(pleines(el)).toBe(2);
	});

	it("re-cliquer sur l'étoile égale à la note la remet à 0 (comme Notion)", async () => {
		const { ctx, ecritures } = creerMonde({ cache: { note: 3 } });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[2]?.click();
		await vider();
		expect(ecritures).toEqual([{ note: 0 }]);
		expect(pleines(el)).toBe(0);
		// Et recliquer ensuite choisit de nouveau.
		etoiles(el)[2]?.click();
		await vider();
		expect(ecritures.at(-1)).toEqual({ note: 3 });
	});

	it("la note est bornée par max : pas d'étoile au-delà, valeur existante trop grande ramenée à max", async () => {
		const { ctx, ecritures } = creerMonde({ cache: { note: 9 } });
		const config: BlocConfig = { type: "rating", propriete: "note", max: 3 };
		const { el } = monter("rating", config, ctx);
		expect(etoiles(el)).toHaveLength(3);
		expect(pleines(el)).toBe(3);
		// L'étoile 3 est la note courante (9 bornée à 3) : un clic la remet à 0, jamais à 9.
		etoiles(el)[2]?.click();
		await vider();
		expect(ecritures).toEqual([{ note: 0 }]);
		for (const ecrite of ecritures) expect(ecrite.note).toBeLessThanOrEqual(3);
	});

	it("affiche immédiatement le choix (optimiste), avant la fin de l'écriture", async () => {
		const { ctx, liberer } = creerMonde({ cache: { note: 1 }, ecritureSuspendue: true });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[3]?.click();
		expect(pleines(el)).toBe(4);
		expect(el.getAttribute("aria-busy")).toBe("true");
		liberer();
		await vider();
		expect(pleines(el)).toBe(4);
		expect(el.hasAttribute("aria-busy")).toBe(false);
	});

	it("écriture en échec : retour à l'ancienne valeur et notice", async () => {
		const { ctx } = creerMonde({ cache: { note: 2 }, ecritureRejette: new Error("disque plein") });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[4]?.click();
		expect(pleines(el)).toBe(5);
		await vider();
		expect(pleines(el)).toBe(2);
		expect(etoiles(el).map((e) => e.getAttribute("aria-checked"))).toEqual(["false", "true", "false", "false", "false"]);
		expect(messagesNotices()).toEqual([t("donnees.ecritureEchec", { propriete: "note" })]);
		expect(el.hasAttribute("aria-busy")).toBe(false);
	});

	it("YAML cassé à l'écriture : notice dédiée, ancienne valeur rétablie, aucune exception", async () => {
		const erreur = Object.assign(new Error("yaml"), { name: "YAMLParseError" });
		const { ctx } = creerMonde({ cache: { note: 1 }, ecritureRejette: erreur });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[2]?.click();
		await vider();
		expect(pleines(el)).toBe(1);
		expect(messagesNotices()).toEqual([t("donnees.yamlInvalideEcriture", { note: "Notes/N.md" })]);
	});

	it("note introuvable : notice, bloc vide non cliquable (lecture seule, aucun rôle interactif)", async () => {
		const { ctx, processFrontMatter } = creerMonde({ sansFichier: true });
		const { el } = monter("rating", RATING, ctx);
		expect(messagesNotices()).toEqual([t("donnees.fichierIntrouvable", { note: "Notes/N.md" })]);
		expect(el.getAttribute("role")).toBe("img");
		expect(el.classList.contains("nf-rating--vide")).toBe(true);
		etoiles(el)[2]?.click();
		await vider();
		expect(processFrontMatter).not.toHaveBeenCalled();
		expect(pleines(el)).toBe(0);
		expect(etoiles(el).some((e) => e.hasAttribute("tabindex"))).toBe(false);
	});

	it("Entrée et Espace sur l'étoile focalisée écrivent la note, une autre touche non", async () => {
		const { ctx, ecritures } = creerMonde({ cache: {} });
		const { el } = monter("rating", RATING, ctx);
		const evt = (key: string): KeyboardEvent => new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
		const entree = evt("Enter");
		etoiles(el)[1]?.dispatchEvent(entree);
		await vider();
		expect(entree.defaultPrevented).toBe(true);
		expect(ecritures).toEqual([{ note: 2 }]);
		const espace = evt(" ");
		etoiles(el)[3]?.dispatchEvent(espace);
		await vider();
		expect(espace.defaultPrevented).toBe(true);
		expect(ecritures.at(-1)).toEqual({ note: 4 });
		const autre = evt("a");
		etoiles(el)[0]?.dispatchEvent(autre);
		await vider();
		expect(autre.defaultPrevented).toBe(false);
		expect(ecritures).toHaveLength(2);
	});

	it("les flèches déplacent le focus (sans écrire) et le point d'entrée suit", async () => {
		const { ctx, processFrontMatter } = creerMonde({ cache: { note: 2 } });
		const { el } = monter("rating", RATING, ctx);
		document.body.append(el);
		const liste = etoiles(el);
		liste[1]?.focus();
		liste[1]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
		expect(document.activeElement).toBe(liste[2]);
		expect(liste.map((e) => e.tabIndex)).toEqual([-1, -1, 0, -1, -1]);
		liste[2]?.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
		expect(document.activeElement).toBe(liste[4]);
		liste[4]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
		expect(document.activeElement).toBe(liste[4]);
		liste[4]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true }));
		expect(document.activeElement).toBe(liste[0]);
		liste[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
		expect(document.activeElement).toBe(liste[0]);
		await vider();
		expect(processFrontMatter).not.toHaveBeenCalled();
		el.remove();
	});

	it("le focus reste sur l'étoile activée après l'écriture (mise à jour en place, pas de reconstruction)", async () => {
		const { ctx } = creerMonde({ cache: { note: 1 } });
		const { el } = monter("rating", RATING, ctx);
		document.body.append(el);
		const liste = etoiles(el);
		liste[3]?.focus();
		liste[3]?.click();
		await vider();
		expect(document.activeElement).toBe(liste[3]);
		expect(etoiles(el)[3]).toBe(liste[3]);
		el.remove();
	});

	it("suit une modification de la propriété faite ailleurs", async () => {
		const { ctx, cache, fichier } = creerMonde({ cache: { note: 2 } });
		const { el } = monter("rating", RATING, ctx);
		cache.frontmatter = { note: 5 };
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(pleines(el)).toBe(5);
		expect(etoiles(el).map((e) => e.getAttribute("aria-checked"))).toEqual(["false", "false", "false", "false", "true"]);
		cache.frontmatter = {};
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(pleines(el)).toBe(0);
		expect(el.classList.contains("nf-rating--vide")).toBe(true);
	});

	it("deux blocs sur la même propriété restent d'accord", async () => {
		const { ctx } = creerMonde({ cache: { note: 1 } });
		const a = monter("rating", RATING, ctx);
		const b = monter("rating", RATING, ctx);
		etoiles(a.el)[3]?.click();
		await vider();
		expect(pleines(a.el)).toBe(4);
		expect(pleines(b.el)).toBe(4);
	});

	it("deux clics rapides : écritures sérialisées, le dernier clic gagne", async () => {
		const { ctx, processFrontMatter, ecritures, liberer } = creerMonde({ cache: { note: 1 }, ecritureSuspendue: true });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[1]?.click();
		etoiles(el)[2]?.click();
		etoiles(el)[3]?.click();
		expect(processFrontMatter).toHaveBeenCalledTimes(1);
		expect(pleines(el)).toBe(4);
		liberer();
		await vider();
		liberer();
		await vider();
		expect(processFrontMatter).toHaveBeenCalledTimes(2);
		expect(ecritures.map((e) => e.note)).toEqual([2, 4]);
		expect(pleines(el)).toBe(4);
	});

	it("un échec pendant des clics rapides ramène à la dernière valeur confirmée, sans écrire la valeur en attente", async () => {
		const { ctx, liberer, processFrontMatter } = creerMonde({
			cache: { note: 2 },
			ecritureRejette: new Error("x"),
			ecritureSuspendue: true,
		});
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[3]?.click();
		etoiles(el)[4]?.click();
		expect(pleines(el)).toBe(5);
		liberer();
		await vider();
		expect(pleines(el)).toBe(2);
		expect(processFrontMatter).toHaveBeenCalledTimes(1);
		expect(messagesNotices()).toHaveLength(1);
	});

	it("n'écrase pas l'affichage optimiste par une lecture qui arrive pendant l'écriture", async () => {
		const { ctx, cache, fichier, liberer } = creerMonde({ cache: { note: 1 }, ecritureSuspendue: true });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[3]?.click();
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(pleines(el)).toBe(4);
		liberer();
		await vider();
		expect(pleines(el)).toBe(4);
	});
});

describe("rating : clavier et clic dans un widget (live preview, callout)", () => {
	/** Monte le rating dans le document ; `remontes` recueille les touches/clics qui atteignent `document`. */
	function monterDansDocument(note: number) {
		const monde = creerMonde({ cache: { note } });
		const { el } = monter("rating", RATING, monde.ctx);
		document.body.append(el);
		const remontes: string[] = [];
		const ecouteur = (evenement: Event): void => {
			remontes.push(evenement.type);
		};
		document.addEventListener("keydown", ecouteur);
		document.addEventListener("click", ecouteur);
		const nettoyer = (): void => {
			document.removeEventListener("keydown", ecouteur);
			document.removeEventListener("click", ecouteur);
			el.remove();
		};
		return { ...monde, el, remontes, nettoyer };
	}
	const touche = (key: string, modificateurs: KeyboardEventInit = {}): KeyboardEvent =>
		new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...modificateurs });

	it("une touche avec Ctrl, Cmd ou Alt n'est pas traitée : ni écriture, ni focus déplacé, ni événement arrêté", async () => {
		const { el, ecritures, remontes, nettoyer } = monterDansDocument(2);
		const liste = etoiles(el);
		liste[1]?.focus();
		for (const modificateur of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
			for (const key of ["Enter", " ", "ArrowRight", "Home"]) {
				const evenement = touche(key, modificateur);
				liste[1]?.dispatchEvent(evenement);
				expect(evenement.defaultPrevented, `${key} ${JSON.stringify(modificateur)}`).toBe(false);
			}
		}
		await vider();
		expect(ecritures).toEqual([]);
		expect(document.activeElement).toBe(liste[1]);
		// Les 12 événements sont remontés jusqu'au document : les raccourcis d'Obsidian restent disponibles.
		expect(remontes).toEqual(Array<string>(12).fill("keydown"));
		nettoyer();
	});

	it("une touche traitée (Entrée, Espace, flèches, Début, Fin) est arrêtée avant les raccourcis d'Obsidian", async () => {
		const { el, remontes, nettoyer } = monterDansDocument(2);
		const liste = etoiles(el);
		liste[1]?.focus();
		for (const key of ["Enter", " ", "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"]) {
			const evenement = touche(key);
			(document.activeElement ?? liste[1])?.dispatchEvent(evenement);
			expect(evenement.defaultPrevented, key).toBe(true);
		}
		await vider();
		expect(remontes).toEqual([]);
		nettoyer();
	});

	it("une touche non traitée (lettre) n'est ni empêchée ni arrêtée", () => {
		const { el, remontes, nettoyer } = monterDansDocument(2);
		const evenement = touche("a");
		etoiles(el)[1]?.dispatchEvent(evenement);
		expect(evenement.defaultPrevented).toBe(false);
		expect(remontes).toEqual(["keydown"]);
		nettoyer();
	});

	it("le clic sur une étoile appelle preventDefault (un callout ne bascule pas en source)", async () => {
		const { el, ecritures, nettoyer } = monterDansDocument(1);
		const clic = new MouseEvent("click", { bubbles: true, cancelable: true });
		etoiles(el)[2]?.dispatchEvent(clic);
		expect(clic.defaultPrevented).toBe(true);
		await vider();
		expect(ecritures).toEqual([{ note: 3 }]);
		nettoyer();
	});
});

describe("notices à travers plusieurs rendus d'un même bloc (réentrées du curseur en live preview)", () => {
	it("note introuvable : une seule notice pour deux rendus successifs, une seconde après guérison puis nouvelle panne", () => {
		const perdu = creerMonde({ sansFichier: true });
		const premier = monter("rating", RATING, perdu.ctx);
		expect(messagesNotices()).toHaveLength(1);
		premier.cycle.unload();
		// Nouvelle instance de widget, même bloc, même panne : pas de seconde notice.
		const second = monter("rating", RATING, perdu.ctx);
		expect(messagesNotices()).toHaveLength(1);
		second.cycle.unload();
		// La panne cesse : un rendu qui la constate efface l'avertissement.
		const trouve = creerMonde({ cache: { note: 1 } });
		monter("rating", RATING, trouve.ctx).cycle.unload();
		expect(messagesNotices()).toHaveLength(1);
		// Nouvelle panne : nouvelle notice.
		monter("rating", RATING, perdu.ctx);
		expect(messagesNotices()).toEqual([
			t("donnees.fichierIntrouvable", { note: "Notes/N.md" }),
			t("donnees.fichierIntrouvable", { note: "Notes/N.md" }),
		]);
	});

	it("YAML cassé : une seule notice pour deux rendus, puis une autre après réparation et nouvelle casse", async () => {
		const casse = creerMonde({ texte: "---\nnote: [cassé\n---\n" });
		const premier = monter("rating", RATING, casse.ctx);
		await vider();
		premier.cycle.unload();
		const second = monter("rating", RATING, casse.ctx);
		await vider();
		second.cycle.unload();
		expect(messagesNotices()).toEqual([t("donnees.yamlInvalide", { note: "Notes/N.md" })]);

		// Réparé : un rendu qui relit le texte sain efface l'avertissement…
		const repare = creerMonde({ texte: "---\nnote: 3\n---\n" });
		monter("rating", RATING, repare.ctx).cycle.unload();
		await vider();
		// … et une nouvelle casse est de nouveau signalée.
		monter("rating", RATING, casse.ctx);
		await vider();
		expect(messagesNotices()).toHaveLength(2);
	});

	it("note qui n'est pas Markdown : une seule notice pour deux rendus", () => {
		const canvas = creerMonde({ extension: "canvas", sourcePath: "C.canvas", cache: {} });
		monter("progress", PROGRESS, canvas.ctx).cycle.unload();
		monter("progress", PROGRESS, canvas.ctx);
		expect(messagesNotices()).toEqual([t("donnees.noteNonMarkdown", { note: "C.canvas" })]);
	});
});

describe("déchargement pendant une écriture", () => {
	it("le cycle déchargé pendant une écriture : ni écouteur, ni relecture, ni exception à la fin de l'écriture", async () => {
		const { ctx, cache, fichier, liberer, cachedRead } = creerMonde({ cache: { note: 1 }, ecritureSuspendue: true });
		const { el, cycle } = monter("rating", RATING, ctx);
		etoiles(el)[3]?.click();
		cycle.unload();
		expect(cache.nombreAbonnes("changed")).toBe(0);
		cache.getFileCache.mockClear();
		cache.trigger("changed", fichier, "", {});
		liberer();
		await vider();
		expect(cache.getFileCache).not.toHaveBeenCalled();
		expect(cachedRead).not.toHaveBeenCalled();
		expect(el.hasAttribute("aria-busy")).toBe(false);
	});

	it("écriture en échec après le déchargement : le bloc détaché n'est plus touché", async () => {
		const { ctx, liberer } = creerMonde({ cache: { note: 2 }, ecritureSuspendue: true, ecritureRejette: new Error("x") });
		const { el, cycle } = monter("rating", RATING, ctx);
		etoiles(el)[3]?.click();
		expect(pleines(el)).toBe(4);
		cycle.unload();
		liberer();
		await vider();
		expect(pleines(el)).toBe(4);
	});
});

describe("rating : relecture après une écriture", () => {
	it("écho `changed` arrivé APRÈS la résolution de l'écriture : l'affichage ne repasse pas par l'ancienne valeur", async () => {
		const { ctx, cache } = creerMonde({ cache: { note: 1 }, echoDiffere: true });
		const { el } = monter("rating", RATING, ctx);
		const vus: number[] = [];
		const observer = new MutationObserver(() => vus.push(pleines(el)));
		observer.observe(el, { subtree: true, attributes: true, childList: true, characterData: true });
		etoiles(el)[3]?.click();
		await new Promise((resolve) => setTimeout(resolve, 1));
		// L'écriture est terminée mais le cache d'Obsidian n'a pas encore ré-indexé la note.
		expect(cache.frontmatter).toEqual({ note: 1 });
		expect(pleines(el)).toBe(4);
		await new Promise((resolve) => setTimeout(resolve, 15));
		expect(cache.frontmatter).toEqual({ note: 4 });
		expect(pleines(el)).toBe(4);
		observer.disconnect();
		expect(vus.every((n) => n === 4)).toBe(true);
	});

	it("double clic, écho de la première écriture arrivé pendant la seconde : l'affichage ne repasse jamais par l'ancienne valeur", async () => {
		// Écritures suspendues (durée réelle d'`processFrontMatter`) et cache ré-indexé après coup.
		const { ctx, cache, ecritures, liberer } = creerMonde({ cache: { note: 1 }, ecritureSuspendue: true, echoDiffere: true });
		const { el } = monter("rating", RATING, ctx);
		const vus: number[] = [];
		const observer = new MutationObserver(() => vus.push(pleines(el)));
		observer.observe(el, { subtree: true, attributes: true, childList: true, characterData: true });
		etoiles(el)[1]?.click();
		etoiles(el)[3]?.click();
		liberer();
		// L'écho de la première écriture (cache = 2) arrive alors que la seconde est en cours.
		await new Promise((resolve) => setTimeout(resolve, 15));
		expect(cache.frontmatter).toEqual({ note: 2 });
		liberer();
		await new Promise((resolve) => setTimeout(resolve, 20));
		observer.disconnect();
		expect(ecritures.map((e) => e.note)).toEqual([2, 4]);
		expect(pleines(el)).toBe(4);
		// Une fois le dernier clic affiché (4), plus aucune valeur intermédiaire ne réapparaît.
		const premier = vus.indexOf(4);
		expect(premier).toBeGreaterThanOrEqual(0);
		expect(vus.slice(premier).every((n) => n === 4), `valeurs vues : ${vus.join(",")}`).toBe(true);
	});

	it("`changed` externe arrivé pendant une écriture qui échoue : la valeur réelle est relue ensuite", async () => {
		const { ctx, cache, fichier, liberer } = creerMonde({
			cache: { note: 1 },
			ecritureRejette: new Error("disque"),
			ecritureSuspendue: true,
		});
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[3]?.click();
		// Pendant l'écriture, la propriété est modifiée ailleurs (panneau Propriétés).
		cache.frontmatter = { note: 5 };
		cache.trigger("changed", fichier, "", {});
		await vider();
		expect(pleines(el)).toBe(4);
		liberer();
		await vider();
		// Sans relecture, on afficherait 1 (dernière valeur confirmée) alors que la note dit 5.
		expect(pleines(el)).toBe(5);
	});

	it("`changed` externe arrivé pendant une écriture réussie : pas de relecture, la valeur écrite (sur le frontmatter frais) s'affiche", async () => {
		const { ctx, cache, fichier, liberer } = creerMonde({ cache: { note: 1 }, ecritureSuspendue: true, echoDiffere: true });
		const { el } = monter("rating", RATING, ctx);
		etoiles(el)[1]?.click();
		cache.frontmatter = { note: 5, tags: ["x"] };
		cache.trigger("changed", fichier, "", {});
		liberer();
		await new Promise((resolve) => setTimeout(resolve, 20));
		// L'écriture a eu lieu sur le frontmatter courant puis l'écho a publié 2.
		expect(pleines(el)).toBe(2);
	});
});

describe("rendreBloc avec un cycle de vie", () => {
	it("branche un rating : le bloc rendu est interactif et le démontage du cycle retire l'écouteur", async () => {
		const { ctx, cache } = creerMonde({ cache: { note: 2 } });
		const cycle = creerCycle();
		const conteneur = document.createElement("div");
		rendreBloc("rating", "propriete: note", conteneur, ctx, cycle);
		const el = conteneur.querySelector<HTMLElement>(".nf-rating");
		expect(el?.getAttribute("role")).toBe("radiogroup");
		expect(cache.nombreAbonnes("changed")).toBe(1);
		cycle.unload();
		expect(cache.nombreAbonnes("changed")).toBe(0);
	});

	it("sans cycle, le rendu reste statique : aucun écouteur, aucun contrôle", () => {
		const { ctx, cache } = creerMonde({ cache: { note: 2 } });
		const conteneur = document.createElement("div");
		rendreBloc("rating", "propriete: note", conteneur, ctx);
		expect(conteneur.querySelector(".nf-rating")?.getAttribute("role")).toBe("img");
		expect(cache.nombreAbonnes()).toBe(0);
	});

	it("ne branche rien sur un bloc d'erreur ni sur les types sans données", () => {
		const { ctx, cache } = creerMonde({ cache: {} });
		const cycle = creerCycle();
		const conteneur = document.createElement("div");
		rendreBloc("rating", "propriete: [cassé", conteneur, ctx, cycle);
		rendreBloc("label", "texte: Salut", conteneur, ctx, cycle);
		rendreBloc("card", "titre: T", conteneur, ctx, cycle);
		expect(cache.nombreAbonnes()).toBe(0);
	});

	it("ne lève jamais même si l'app est inutilisable (pas de metadataCache.on)", () => {
		const ctx = { app: { vault: { getFileByPath: () => ({ path: "N.md" }) } }, plugin: {}, sourcePath: "N.md" } as unknown as ContexteRendu;
		const cycle = creerCycle();
		const conteneur = document.createElement("div");
		expect(() => rendreBloc("progress", "propriete: p", conteneur, ctx, cycle)).not.toThrow();
		expect(conteneur.querySelector(".nf-progress, .nf-erreur")).not.toBeNull();
	});
});

describe("processeur de blocs du plugin", () => {
	const manifeste = { id: "obsidian-notion", name: "Notion Flow" } as PluginManifest;

	it("rattache chaque bloc au rendu via ctx.addChild : le décharger retire l'écouteur", async () => {
		const { app, cache } = creerMonde({ cache: { note: 4 } });
		const plugin = new NotionFlowPlugin(app, manifeste);
		await plugin.onload();
		const processeur = enregistrementsDe(plugin).processeursBlocs.find((p) => p.langage === "rating");
		const enfants: Component[] = [];
		const ctxMd = {
			sourcePath: "Notes/N.md",
			addChild: (enfant: Component) => {
				enfants.push(enfant);
				enfant.load();
			},
		} as unknown as MarkdownPostProcessorContext;
		const el = document.createElement("div");
		await processeur?.gestionnaire("propriete: note\nmax: 5", el, ctxMd);
		expect(enfants).toHaveLength(1);
		expect(enfants[0]).toBeInstanceOf(MarkdownRenderChild);
		expect((enfants[0] as MarkdownRenderChild).containerEl).toBe(el);
		expect(cache.nombreAbonnes("changed")).toBe(1);
		expect(pleines(el)).toBe(4);
		enfants[0]?.unload();
		expect(cache.nombreAbonnes("changed")).toBe(0);
	});
});
