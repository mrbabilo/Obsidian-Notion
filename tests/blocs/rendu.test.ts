import { afterEach, describe, expect, it, vi } from "vitest";
import type { App, MarkdownPostProcessorContext, PluginManifest, TFile } from "obsidian";
import NotionFlowPlugin from "../../src/main";
import { t } from "../../src/i18n";
import { creerElementBloc, creerElementErreur, rendreBloc, resoudreImage, urlImage } from "../../src/blocs/rendu";
import { TYPES_BLOC, type BlocConfig, type ContexteRendu, type TypeBloc } from "../../src/blocs/types";
import { Events, creerApp, creerCycle, enregistrementsDe, type Component } from "../mocks/obsidian";

/** Faux coffre : des fichiers par chemin, un frontmatter par chemin, des ressources servies en `app://`. */
function creerContexte(options: {
	frontmatter?: Record<string, unknown>;
	/**
	 * Titres du cache, à la forme exacte d'Obsidian (`HeadingCache` : `level` + `heading`, plus
	 * `position` que le rendu ne lit pas).
	 */
	headings?: { level: number; heading: string }[];
	/** Chemins/liens que `getFirstLinkpathDest` sait résoudre. */
	fichiers?: string[];
	sourcePath?: string;
	sansFichierSource?: boolean;
} = {}): ContexteRendu {
	const sourcePath = options.sourcePath ?? "Notes/ma-note.md";
	const fichier = { path: sourcePath, extension: "md" } as TFile;
	// Le faux Obsidian hérite de `creerApp()` : le plugin y est chargé (son chargement appelle
	// `workspace.updateOptions()`). Le vault étend celui de `creerApp()` (un `Events`) : le
	// plugin s'y est branché pour les modèles automatiques (tâche 14) ; les méthodes
	// spécifiques au test s'ajoutent dessus.
	const base = creerApp();
	const app = {
		...base,
		vault: Object.assign(base.vault, {
			getFileByPath: (chemin: string) => (chemin === sourcePath && !options.sansFichierSource ? fichier : null),
			getResourcePath: (f: TFile) => `app://local/${encodeURI(f.path)}`,
		}),
		metadataCache: {
			getFileCache: (f: TFile) => {
				if (f !== fichier) return null;
				const cache: Record<string, unknown> = {};
				if (options.frontmatter) cache.frontmatter = options.frontmatter;
				if (options.headings) cache.headings = options.headings;
				return Object.keys(cache).length > 0 ? cache : null;
			},
			getFirstLinkpathDest: (lien: string) =>
				(options.fichiers ?? []).includes(lien) ? ({ path: lien } as TFile) : null,
		},
	} as unknown as App;
	return { app, plugin: {} as NotionFlowPlugin, sourcePath };
}

describe("resoudreImage — chaîne de secours banner → cover → image", () => {
	it("préfère l'image propre de la carte à tout le frontmatter", () => {
		expect(resoudreImage("propre.png", { banner: "b.png", cover: "c.png", image: "i.png" })).toBe("propre.png");
	});

	it("respecte la priorité banner > cover > image", () => {
		expect(resoudreImage(undefined, { banner: "b.png", cover: "c.png", image: "i.png" })).toBe("b.png");
		expect(resoudreImage(undefined, { cover: "c.png", image: "i.png" })).toBe("c.png");
		expect(resoudreImage(undefined, { image: "i.png" })).toBe("i.png");
	});

	it("renvoie null sans rien d'exploitable", () => {
		expect(resoudreImage(undefined, undefined)).toBeNull();
		expect(resoudreImage(undefined, {})).toBeNull();
		expect(resoudreImage("", { banner: "  ", cover: 12, image: null })).toBeNull();
	});

	it("saute une valeur vide ou non textuelle pour passer à la suivante", () => {
		expect(resoudreImage(undefined, { banner: "", cover: 3, image: "i.png" })).toBe("i.png");
	});

	it("ne lit pas les propriétés héritées du prototype", () => {
		expect(resoudreImage(undefined, Object.create({ banner: "hérité.png" }) as Record<string, unknown>)).toBeNull();
	});

	it("extrait la cible d'un wikilink, d'un embed et de leurs variantes", () => {
		expect(resoudreImage("[[img.png]]", undefined)).toBe("img.png");
		expect(resoudreImage("![[img.png]]", undefined)).toBe("img.png");
		expect(resoudreImage("[[dossier/img.png|légende]]", undefined)).toBe("dossier/img.png");
		expect(resoudreImage("![[img.png|200]]", undefined)).toBe("img.png");
		expect(resoudreImage(undefined, { banner: "[[b.png]]" })).toBe("b.png");
	});

	it("comprend un wikilink YAML non guillemeté (liste imbriquée)", () => {
		expect(resoudreImage(undefined, { banner: [["b.png"]] })).toBe("b.png");
	});

	it("accepte les URL http(s) telles quelles", () => {
		expect(resoudreImage("https://exemple.org/a.png", undefined)).toBe("https://exemple.org/a.png");
		expect(resoudreImage("HTTP://exemple.org/a.png", undefined)).toBe("HTTP://exemple.org/a.png");
	});

	it("refuse javascript: et les autres schémas dangereux, quelle que soit la casse ou l'espacement", () => {
		const dangereux = [
			"javascript:alert(1)",
			"JavaScript:alert(1)",
			" java\tscript:alert(1)",
			"jav\nascript:alert(1)",
			"data:text/html,<script>alert(1)</script>",
			"data:image/svg+xml,<svg onload=alert(1)>",
			"vbscript:msgbox(1)",
			"file:///etc/passwd",
			"ftp://exemple.org/a.png",
			"//exemple.org/a.png",
			"[[javascript:alert(1)]]",
			"app://local/secret.png",
		];
		for (const valeur of dangereux) {
			expect(resoudreImage(valeur, undefined), valeur).toBeNull();
			expect(resoudreImage(undefined, { banner: valeur }), valeur).toBeNull();
		}
	});

	it("passe à la valeur suivante quand la première est dangereuse", () => {
		expect(resoudreImage("javascript:alert(1)", { cover: "c.png" })).toBe("c.png");
	});

	it("garde un chemin avec deux-points s'il n'a pas la forme d'un schéma (lettre de lecteur, titre)", () => {
		expect(resoudreImage("C:\\images\\a.png", undefined)).toBe("C:\\images\\a.png");
		expect(resoudreImage("Notes/Titre: suite.png", undefined)).toBe("Notes/Titre: suite.png");
	});

	it("refuse par prudence un nom sans dossier qui a la forme d'un schéma (« Titre: suite.png »)", () => {
		// Limite connue et assumée : sans dossier, « Titre: » se lit comme un schéma d'URL.
		expect(resoudreImage("Titre: suite.png", undefined)).toBeNull();
		expect(resoudreImage(undefined, { banner: "Titre: suite.png", cover: "c.png" })).toBe("c.png");
	});
});

describe("urlImage — référence → URL affichable", () => {
	it("laisse passer une URL http(s)", () => {
		expect(urlImage("https://exemple.org/a.png", creerContexte())).toBe("https://exemple.org/a.png");
	});

	it("résout un fichier du coffre en URL de ressource", () => {
		const ctx = creerContexte({ fichiers: ["Pièces jointes/a b.png"] });
		expect(urlImage("Pièces jointes/a b.png", ctx)).toBe("app://local/Pi%C3%A8ces%20jointes/a%20b.png");
	});

	it("renvoie null pour un fichier introuvable", () => {
		expect(urlImage("absent.png", creerContexte())).toBeNull();
	});
});

describe("creerElementBloc — card", () => {
	it("rend un div.nf-card avec le titre", () => {
		const config: BlocConfig = { type: "card", titre: "Ma carte" };
		const el = creerElementBloc("card", config, creerContexte(), document);
		expect(el.tagName).toBe("DIV");
		expect(el.classList.contains("nf-card")).toBe(true);
		expect(el.querySelector(".nf-card__titre")?.textContent).toBe("Ma carte");
		expect(el.querySelector("img")).toBeNull();
	});

	it("affiche l'image propre de la carte", () => {
		const ctx = creerContexte({ fichiers: ["img.png"], frontmatter: { banner: "autre.png" } });
		const el = creerElementBloc("card", { type: "card", titre: "T", image: "[[img.png]]" }, ctx, document);
		const img = el.querySelector("img");
		expect(img?.getAttribute("src")).toBe("app://local/img.png");
		expect(img?.getAttribute("alt")).toBe("T");
	});

	it("retombe sur banner → cover → image du frontmatter de la note", () => {
		const ctx = creerContexte({
			fichiers: ["b.png", "c.png"],
			frontmatter: { banner: "b.png", cover: "c.png" },
		});
		const el = creerElementBloc("card", { type: "card", titre: "T" }, ctx, document);
		expect(el.querySelector("img")?.getAttribute("src")).toBe("app://local/b.png");
	});

	it("n'envoie pas de référent aux serveurs d'images distantes (referrerPolicy no-referrer)", () => {
		const distante = creerElementBloc("card", { type: "card", titre: "T", image: "https://exemple.org/a.png" }, creerContexte(), document);
		const img = distante.querySelector("img");
		expect(img?.getAttribute("src")).toBe("https://exemple.org/a.png");
		// Attribut, pas propriété : jsdom ne reflète pas `referrerPolicy`, les navigateurs lisent l'attribut.
		expect(img?.getAttribute("referrerpolicy")).toBe("no-referrer");
		// La politique doit être posée avant `src` : le chargement démarre dès que `src` est défini.
		const attributs = img?.getAttributeNames() ?? [];
		expect(attributs.indexOf("referrerpolicy")).toBeGreaterThanOrEqual(0);
		expect(attributs.indexOf("referrerpolicy")).toBeLessThan(attributs.indexOf("src"));
		// Une image locale ne quitte pas la machine : pas de réglage superflu.
		const locale = creerElementBloc("card", { type: "card", titre: "T", image: "a.png" }, creerContexte({ fichiers: ["a.png"] }), document);
		expect(locale.querySelector("img")?.getAttribute("referrerpolicy")).toBeNull();
	});

	it("n'affiche pas d'image si l'image est introuvable ou dangereuse", () => {
		const ctx = creerContexte({ frontmatter: { banner: "javascript:alert(1)", cover: "absent.png" } });
		const el = creerElementBloc("card", { type: "card", titre: "T" }, ctx, document);
		expect(el.querySelector("img")).toBeNull();
		expect(el.querySelector(".nf-erreur")).toBeNull();
	});

	it("se rend sans erreur quand la note source est introuvable", () => {
		const el = creerElementBloc("card", { type: "card", titre: "T" }, creerContexte({ sansFichierSource: true }), document);
		expect(el.classList.contains("nf-card")).toBe(true);
	});

	it("insère le titre comme texte, jamais comme HTML", () => {
		const piege = '<img src=x onerror="alert(1)"><b>gras</b>';
		const el = creerElementBloc("card", { type: "card", titre: piege }, creerContexte(), document);
		expect(el.querySelector(".nf-card__titre")?.textContent).toBe(piege);
		expect(el.querySelector("b")).toBeNull();
		expect(el.querySelector("img")).toBeNull();
	});
});

describe("creerElementBloc — label", () => {
	it("rend un span.nf-label.nf-label--{couleur}", () => {
		const el = creerElementBloc("label", { type: "label", texte: "Urgent", couleur: "red" }, creerContexte(), document);
		expect(el.tagName).toBe("SPAN");
		expect(el.classList.contains("nf-label")).toBe(true);
		expect(el.classList.contains("nf-label--red")).toBe(true);
		expect(el.textContent).toBe("Urgent");
	});

	it("n'ajoute pas de classe de couleur sans couleur", () => {
		const el = creerElementBloc("label", { type: "label", texte: "x" }, creerContexte(), document);
		expect([...el.classList]).toEqual(["nf-label"]);
	});

	it("ne laisse pas la couleur injecter de classes ni lever d'exception", () => {
		for (const couleur of ["red blue", "a\"b", "<script>", "  ", "Rouge vif", "é"]) {
			const el = creerElementBloc("label", { type: "label", texte: "x", couleur }, creerContexte(), document);
			expect(el.classList.contains("nf-label"), couleur).toBe(true);
			expect(el.classList.length, couleur).toBeLessThanOrEqual(2);
		}
	});

	it("normalise la casse de la couleur", () => {
		const el = creerElementBloc("label", { type: "label", texte: "x", couleur: "Blue" }, creerContexte(), document);
		expect(el.classList.contains("nf-label--blue")).toBe(true);
	});

	it("insère le texte comme texte", () => {
		const el = creerElementBloc("label", { type: "label", texte: "<b>x</b>" }, creerContexte(), document);
		expect(el.querySelector("b")).toBeNull();
		expect(el.textContent).toBe("<b>x</b>");
	});
});

describe("creerElementBloc — button", () => {
	it("rend un div.nf-button avec un button portant le label", () => {
		const config: BlocConfig = { type: "button", label: "Aller", actions: [{ type: "url", valeur: "https://exemple.org" }] };
		const el = creerElementBloc("button", config, creerContexte(), document);
		expect(el.classList.contains("nf-button")).toBe(true);
		const bouton = el.querySelector("button");
		expect(bouton?.textContent).toBe("Aller");
		expect(bouton?.getAttribute("type")).toBe("button");
	});

	it("insère le label comme texte", () => {
		const config: BlocConfig = { type: "button", label: "<i>x</i>", actions: [{ type: "open", valeur: "N" }] };
		const el = creerElementBloc("button", config, creerContexte(), document);
		expect(el.querySelector("i")).toBeNull();
	});
});

describe("creerElementBloc — progress", () => {
	const config: BlocConfig = { type: "progress", propriete: "avancement" };

	it("affiche la valeur lue dans le frontmatter", () => {
		const el = creerElementBloc("progress", config, creerContexte({ frontmatter: { avancement: 40 } }), document);
		expect(el.classList.contains("nf-progress")).toBe(true);
		const barre = el.querySelector<HTMLElement>(".nf-progress__remplissage");
		expect(barre?.style.width).toBe("40%");
		expect(el.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow")).toBe("40");
	});

	it("borne la valeur entre 0 et 100", () => {
		const trop = creerElementBloc("progress", config, creerContexte({ frontmatter: { avancement: 250 } }), document);
		expect(trop.querySelector<HTMLElement>(".nf-progress__remplissage")?.style.width).toBe("100%");
		const moins = creerElementBloc("progress", config, creerContexte({ frontmatter: { avancement: -5 } }), document);
		expect(moins.querySelector<HTMLElement>(".nf-progress__remplissage")?.style.width).toBe("0%");
	});

	it("rend un état vide sans erreur quand la valeur est absente ou invalide", () => {
		for (const frontmatter of [undefined, {}, { avancement: "beaucoup" }, { avancement: null }, { avancement: NaN }]) {
			const el = creerElementBloc("progress", config, creerContexte(frontmatter ? { frontmatter } : {}), document);
			expect(el.classList.contains("nf-progress"), JSON.stringify(frontmatter)).toBe(true);
			expect(el.classList.contains("nf-progress--vide")).toBe(true);
			expect(el.querySelector("[role=progressbar]")?.hasAttribute("aria-valuenow")).toBe(false);
			expect(el.querySelector("[role=progressbar]")?.getAttribute("aria-valuetext")).toBe(t("bloc.progress.vide"));
			expect(el.querySelector(".nf-erreur")).toBeNull();
		}
	});
});

describe("creerElementBloc — progress, pourcentage écrit", () => {
	it("accepte « 40% » (le % est retiré) pour une progression", () => {
		const el = creerElementBloc("progress", { type: "progress", propriete: "avancement" }, creerContexte({ frontmatter: { avancement: "40%" } }), document);
		expect(el.querySelector<HTMLElement>(".nf-progress__remplissage")?.style.width).toBe("40%");
		expect(el.classList.contains("nf-progress--vide")).toBe(false);
	});

	it("« 40% » n'est pas une note valide pour un rating", () => {
		const el = creerElementBloc("rating", { type: "rating", propriete: "note", max: 5 }, creerContexte({ frontmatter: { note: "4%" } }), document);
		expect(el.classList.contains("nf-rating--vide")).toBe(true);
	});
});

describe("creerElementBloc — rating", () => {
	const config: BlocConfig = { type: "rating", propriete: "note", max: 5 };

	it("rend max étoiles dont `valeur` pleines", () => {
		const el = creerElementBloc("rating", config, creerContexte({ frontmatter: { note: 3 } }), document);
		expect(el.classList.contains("nf-rating")).toBe(true);
		expect(el.querySelectorAll(".nf-rating__etoile")).toHaveLength(5);
		expect(el.querySelectorAll(".nf-rating__etoile--pleine")).toHaveLength(3);
	});

	it("borne la valeur par max et arrondit", () => {
		const trop = creerElementBloc("rating", config, creerContexte({ frontmatter: { note: 9 } }), document);
		expect(trop.querySelectorAll(".nf-rating__etoile--pleine")).toHaveLength(5);
		const decimale = creerElementBloc("rating", config, creerContexte({ frontmatter: { note: 2.6 } }), document);
		expect(decimale.querySelectorAll(".nf-rating__etoile--pleine")).toHaveLength(3);
		const negative = creerElementBloc("rating", config, creerContexte({ frontmatter: { note: -2 } }), document);
		expect(negative.querySelectorAll(".nf-rating__etoile--pleine")).toHaveLength(0);
	});

	it("respecte max", () => {
		const el = creerElementBloc("rating", { type: "rating", propriete: "note", max: 10 }, creerContexte({ frontmatter: { note: 7 } }), document);
		expect(el.querySelectorAll(".nf-rating__etoile")).toHaveLength(10);
		expect(el.querySelectorAll(".nf-rating__etoile--pleine")).toHaveLength(7);
	});

	it("rend un état vide sans erreur quand la valeur est absente", () => {
		for (const frontmatter of [undefined, {}, { note: "bien" }]) {
			const el = creerElementBloc("rating", config, creerContexte(frontmatter ? { frontmatter } : {}), document);
			expect(el.querySelectorAll(".nf-rating__etoile"), JSON.stringify(frontmatter)).toHaveLength(5);
			expect(el.querySelectorAll(".nf-rating__etoile--pleine")).toHaveLength(0);
			expect(el.querySelector(".nf-erreur")).toBeNull();
		}
	});
});

describe("rendu dans le document de l'élément reçu (fenêtres popout, élément détaché)", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("creerElementBloc crée les éléments dans le document qu'on lui donne, pas dans le document global", () => {
		const popout = document.implementation.createHTMLDocument("popout");
		const ctx = creerContexte({ fichiers: ["i.png"], frontmatter: { avancement: 10, note: 2 } });
		const elements = [
			creerElementBloc("button", { type: "button", label: "Go", actions: [{ type: "open", valeur: "N" }] }, ctx, popout),
			creerElementBloc("card", { type: "card", titre: "T", image: "[[i.png]]" }, ctx, popout),
			creerElementBloc("label", { type: "label", texte: "L", couleur: "red" }, ctx, popout),
			creerElementBloc("progress", { type: "progress", propriete: "avancement" }, ctx, popout),
			creerElementBloc("rating", { type: "rating", propriete: "note", max: 3 }, ctx, popout),
			creerElementBloc("toc", { type: "toc", profondeur: 3, numerotee: false }, ctx, popout),
			creerElementBloc("card", { type: "label", texte: "x" }, ctx, popout),
		];
		for (const el of elements) {
			expect(el.ownerDocument).toBe(popout);
			for (const descendant of el.querySelectorAll("*")) expect(descendant.ownerDocument).toBe(popout);
		}
		expect(creerElementErreur({ message: "m" }, popout).ownerDocument).toBe(popout);
	});

	it("rendreBloc crée ses éléments dans el.ownerDocument, même si activeDocument désigne une autre fenêtre", () => {
		// Le widget de live preview appelle le processeur avant d'insérer `el` : la fenêtre qui a le
		// focus à cet instant (`activeDocument`) n'est pas celle où le bloc s'affichera.
		const popout = document.implementation.createHTMLDocument("popout");
		vi.stubGlobal("activeDocument", document);
		const creations: Document[] = [];
		const original = Document.prototype.createElement as (this: Document, ...args: unknown[]) => HTMLElement;
		vi.spyOn(Document.prototype, "createElement").mockImplementation(function (this: Document, ...args: unknown[]) {
			creations.push(this);
			return original.apply(this, args);
		} as typeof Document.prototype.createElement);
		const ctx = creerContexte({ fichiers: ["i.png"], frontmatter: { avancement: 10, note: 2 } });
		const sources: Record<TypeBloc, string> = {
			button: "label: Go\nactions:\n  - type: open\n    valeur: N",
			card: "titre: T\nimage: '[[i.png]]'",
			label: "texte: L\ncouleur: red",
			progress: "propriete: avancement",
			rating: "propriete: note\nmax: 3",
			toc: "profondeur: 2",
		};
		for (const type of TYPES_BLOC) rendreBloc(type, sources[type], popout.createElement("div"), ctx);
		rendreBloc("label", "", popout.createElement("div"), ctx);
		expect(creations.length).toBeGreaterThan(0);
		// Hors les `div` conteneurs que le test crée lui-même dans `popout`, tout vient de `popout`.
		expect(creations.every((doc) => doc === popout)).toBe(true);
	});

	it("tous les rendus et la liaison fonctionnent sur un élément détaché : ni mesure, ni focus, ni lecture du DOM monté", async () => {
		const mesure = vi.spyOn(Element.prototype, "getBoundingClientRect");
		const focus = vi.spyOn(HTMLElement.prototype, "focus");
		const popout = document.implementation.createHTMLDocument("popout");
		const ctx = creerContexte({ frontmatter: { avancement: 10, note: 2 } });
		// La liaison écoute `changed` : le faux cache de `creerContexte` n'a pas d'émetteur.
		const evenements = new Events();
		(ctx.app.metadataCache as unknown as { on: Events["on"] }).on = evenements.on.bind(evenements);
		const cycle = creerCycle();
		const sources: Record<TypeBloc, string> = {
			button: "label: Go\nactions:\n  - type: open\n    valeur: N",
			card: "titre: T",
			label: "texte: L",
			progress: "propriete: avancement",
			rating: "propriete: note\nmax: 3",
			toc: "",
		};
		const conteneurs: HTMLElement[] = [];
		for (const type of TYPES_BLOC) {
			const el = popout.createElement("div");
			conteneurs.push(el);
			rendreBloc(type, sources[type], el, ctx, cycle);
			expect(el.querySelector(`.nf-${type}`), type).not.toBeNull();
			expect(el.isConnected).toBe(false);
		}
		const note = conteneurs[4]?.querySelector<HTMLElement>(".nf-rating");
		expect(note?.getAttribute("role")).toBe("radiogroup");
		expect(mesure).not.toHaveBeenCalled();
		expect(focus).not.toHaveBeenCalled();
		cycle.unload();
	});
});

describe("creerElementBloc — toc", () => {
	const TITRES = [
		{ level: 1, heading: "Intro" },
		{ level: 2, heading: "Première partie" },
		{ level: 2, heading: "Deuxième partie" },
		{ level: 3, heading: "Détail" },
	];

	function contexteToc(headings: { level: number; heading: string }[] | undefined): ContexteRendu {
		const ctx = creerContexte({ headings });
		// L’API réelle renvoie une Promise<void> : le mock la reflète (le rendu y appelle .catch).
		(ctx.app.workspace as { openLinkText: unknown }).openLinkText = vi.fn(async () => undefined);
		return ctx;
	}

	const config = (profondeur = 3, numerotee = false): BlocConfig => ({ type: "toc", profondeur, numerotee });

	it("rend un nav.nf-toc avec un lien cliquable par titre, dans l'ordre du document", () => {
		const el = creerElementBloc("toc", config(), contexteToc(TITRES), document);
		expect(el.tagName).toBe("NAV");
		expect(el.classList.contains("nf-toc")).toBe(true);
		const liens = [...el.querySelectorAll<HTMLAnchorElement>(".nf-toc__lien")];
		expect(liens.map((a) => a.textContent)).toEqual(["Intro", "Première partie", "Deuxième partie", "Détail"]);
		// Une vraie ancre (sémantique et lecture d'écran) ; la navigation passe par le workspace.
		expect(liens.map((a) => a.getAttribute("href"))).toEqual(["#Intro", "#Première partie", "#Deuxième partie", "#Détail"]);
	});

	it("l'indentation suit la hiérarchie (variable CSS --nf-toc-niveau posée sur chaque entrée)", () => {
		const el = creerElementBloc("toc", config(), contexteToc(TITRES), document);
		const entrees = [...el.querySelectorAll<HTMLElement>(".nf-toc__entree")];
		expect(entrees.map((e) => e.style.getPropertyValue("--nf-toc-niveau"))).toEqual(["1", "2", "2", "3"]);
	});

	it("applique la profondeur de la configuration", () => {
		const el = creerElementBloc("toc", config(2), contexteToc(TITRES), document);
		expect([...el.querySelectorAll(".nf-toc__lien")].map((a) => a.textContent)).toEqual(["Intro", "Première partie", "Deuxième partie"]);
	});

	it("affiche la numérotation quand la configuration la demande, hors du lien", () => {
		const el = creerElementBloc("toc", config(3, true), contexteToc(TITRES), document);
		const numeros = [...el.querySelectorAll(".nf-toc__numero")].map((n) => n.textContent);
		expect(numeros).toEqual(["1.", "1.1.", "1.2.", "1.2.1."]);
		// Le lien reste seul dans son entrée : son texte est exactement le titre (cible fidèle).
		const entrees = [...el.querySelectorAll(".nf-toc__entree")];
		for (const [i, entree] of entrees.entries()) {
			const lien = entree.querySelector(".nf-toc__lien");
			expect(entree.textContent, `entrée ${i}`).toContain(lien?.textContent ?? "");
		}
	});

	it("un clic ouvre la cible par l'API d'Obsidian (openLinkText, première occurrence) et n'active pas la navigation native", () => {
		const ctx = contexteToc(TITRES);
		const el = creerElementBloc("toc", config(), ctx, document);
		const lien = el.querySelector<HTMLAnchorElement>(".nf-toc__lien");
		if (!lien) throw new Error("lien absent");
		const evenement = new MouseEvent("click");
		const preventDefault = vi.spyOn(evenement, "preventDefault");
		lien.dispatchEvent(evenement);
		expect(preventDefault).toHaveBeenCalled();
		expect(ctx.app.workspace.openLinkText).toHaveBeenCalledWith("#Intro", "Notes/ma-note.md");
	});

	it("affiche un message discret sans titres (note vide ou cache pas encore prêt), sans erreur", () => {
		for (const headings of [[], undefined]) {
			const el = creerElementBloc("toc", config(), contexteToc(headings), document);
			expect(el.classList.contains("nf-toc")).toBe(true);
			expect(el.querySelector(".nf-toc__lien")).toBeNull();
			expect(el.querySelector(".nf-toc__vide")?.textContent).toBe(t("bloc.toc.vide"));
			expect(el.querySelector(".nf-erreur")).toBeNull();
		}
	});

	it("ne lève pas quand le cache de titres lève", () => {
		const ctx = creerContexte({ headings: TITRES });
		(ctx.app.metadataCache as unknown as { getFileCache: () => never }).getFileCache = () => {
			throw new Error("cache cassé");
		};
		const el = creerElementBloc("toc", config(), ctx, document);
		expect(el.classList.contains("nf-toc")).toBe(true);
		expect(el.querySelector(".nf-erreur")).toBeNull();
	});
});

describe("creerElementBloc — robustesse", () => {
	it("ne lève pas quand le coffre lève", () => {
		const ctx = creerContexte();
		(ctx.app.metadataCache as unknown as { getFileCache: () => never }).getFileCache = () => {
			throw new Error("cache cassé");
		};
		const el = creerElementBloc("progress", { type: "progress", propriete: "x" }, ctx, document);
		expect(el).toBeInstanceOf(HTMLElement);
	});

	it("affiche une erreur si le type annoncé ne correspond pas à la configuration", () => {
		const el = creerElementBloc("card", { type: "label", texte: "x" }, creerContexte(), document);
		expect(el.classList.contains("nf-erreur")).toBe(true);
	});
});

describe("rendreBloc — du texte du fence à l'élément", () => {
	function rendre(type: TypeBloc, source: string, ctx = creerContexte()): HTMLElement {
		const el = document.createElement("div");
		rendreBloc(type, source, el, ctx);
		return el;
	}

	it("rend un bloc valide dans l'élément fourni", () => {
		const el = rendre("label", "texte: Hello\ncouleur: green");
		expect(el.querySelector(".nf-label.nf-label--green")?.textContent).toBe("Hello");
		expect(el.querySelector(".nf-erreur")).toBeNull();
	});

	it("affiche div.nf-erreur avec le message pour un YAML invalide, sans exception", () => {
		const el = rendre("card", "titre: [pas fermé");
		const erreur = el.querySelector("div.nf-erreur");
		expect(erreur?.textContent).toBe(t("bloc.erreur.yamlInvalide", { type: "card" }));
	});

	it("affiche une erreur pour un champ manquant ou un bloc vide", () => {
		expect(rendre("button", "label: Seul").querySelector(".nf-erreur")?.textContent).toContain("actions");
		expect(rendre("label", "").querySelector(".nf-erreur")).not.toBeNull();
	});

	it("n'interprète jamais le YAML comme du HTML", () => {
		const el = rendre("card", 'titre: "<img src=x onerror=alert(1)>"');
		expect(el.querySelector("img")).toBeNull();
		expect(el.querySelector(".nf-card__titre")?.textContent).toBe("<img src=x onerror=alert(1)>");
	});

	it("n'interprète pas le message d'erreur comme du HTML", () => {
		// Le type vient du processeur, pas du YAML ; la valeur d'un champ cité dans un message vient du YAML.
		const el = rendre("button", 'label: x\nactions:\n  - type: "<img src=x onerror=alert(1)>"\n    valeur: y');
		expect(el.querySelector("img")).toBeNull();
		expect(el.querySelector(".nf-erreur")?.textContent).toContain("<img src=x");
	});

	it("rend les 6 types sans lever", () => {
		const sources: Record<TypeBloc, string> = {
			button: "label: Go\nactions:\n  - type: command\n    valeur: app:reload",
			card: "titre: T",
			label: "texte: L",
			progress: "propriete: p",
			rating: "propriete: r",
			toc: "",
		};
		for (const type of TYPES_BLOC) {
			const el = rendre(type, sources[type]);
			expect(el.querySelector(".nf-erreur"), type).toBeNull();
			expect(el.querySelector(`.nf-${type}`), type).not.toBeNull();
		}
	});

	it("vide l'élément avant de rendre (un second rendu ne s'empile pas)", () => {
		const el = document.createElement("div");
		el.textContent = "ancien";
		rendreBloc("label", "texte: Neuf", el, creerContexte());
		rendreBloc("label", "texte: Neuf", el, creerContexte());
		expect(el.querySelectorAll(".nf-label")).toHaveLength(1);
		expect(el.textContent).toBe("Neuf");
	});
});

/** Contexte de post-traitement minimal : chemin de la note et `addChild` (charge l'enfant, comme Obsidian). */
function contexteMarkdown(sourcePath: string): MarkdownPostProcessorContext {
	return { sourcePath, addChild: (enfant: Component) => enfant.load() } as unknown as MarkdownPostProcessorContext;
}

describe("processeurs de blocs enregistrés par le plugin", () => {
	const manifeste = { id: "obsidian-notion", name: "Notion Flow" } as PluginManifest;

	it("enregistre un processeur par type de bloc", async () => {
		const plugin = new NotionFlowPlugin(creerApp(), manifeste);
		await plugin.onload();
		const langages = enregistrementsDe(plugin).processeursBlocs.map((p) => p.langage).sort();
		expect(langages).toEqual([...TYPES_BLOC].sort());
	});

	it("rend la source du fence avec le chemin de la note, sans jamais lever", async () => {
		const app = creerContexte({ frontmatter: { note: 4 }, sourcePath: "Dossier/N.md" }).app;
		const plugin = new NotionFlowPlugin(app, manifeste);
		await plugin.onload();
		const traitements = enregistrementsDe(plugin).processeursBlocs;
		const rating = traitements.find((p) => p.langage === "rating");
		expect(rating).toBeDefined();
		const el = document.createElement("div");
		await rating?.gestionnaire("propriete: note\nmax: 5", el, contexteMarkdown("Dossier/N.md"));
		expect(el.querySelectorAll(".nf-rating__etoile--pleine")).toHaveLength(4);

		const carte = traitements.find((p) => p.langage === "card");
		expect(carte).toBeDefined();
		const el2 = document.createElement("div");
		await carte?.gestionnaire("titre: [cassé", el2, contexteMarkdown("Dossier/N.md"));
		expect(el2.querySelector(".nf-erreur")).not.toBeNull();
	});
});
