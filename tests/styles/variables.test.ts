// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLASSES_COULEURS, type CléCouleur } from "../../src/couleurs/marqueur";
import {
	STYLES_GLOBAUX_DEFAUT,
	appliquerStylesGlobaux,
	stylesCorrigees,
	versVariablesCss,
	type StylesGlobaux,
} from "../../src/styles/variables";

/*
 * Tâche 15 : les styles globaux des titres et blocs. `versVariablesCss` et `stylesCorrigees` sont
 * pures ; `appliquerStylesGlobaux` ne touche que `document.body` (jsdom). Les variables portent la
 * CLÉ de palette (`var(--nf-palette-green)`), jamais un hex : la palette par thème vit dans
 * styles.css (`:root` + `body.theme-dark`), un hex ici casserait le thème sombre.
 */

describe("versVariablesCss", () => {
	it("rend rien pour les défauts vides (héritage du thème)", () => {
		expect(versVariablesCss(STYLES_GLOBAUX_DEFAUT)).toEqual({});
	});

	it("produit la clé de palette et la graisse pour un titre complet", () => {
		const variables = versVariablesCss({ ...STYLES_GLOBAUX_DEFAUT, h1: { couleur: "green", gras: true } });
		expect(variables).toEqual({
			"--nf-h1-couleur": "var(--nf-palette-green)",
			"--nf-h1-gras": "800",
		});
	});

	it("produit une seule variable par champ défini : h2 sans gras, h3 couleur seule, bloc couleur", () => {
		const styles = {
			...STYLES_GLOBAUX_DEFAUT,
			h2: { couleur: "blue" },
			h3: { gras: true },
			bloc: { couleur: "red_background" },
		} satisfies StylesGlobaux;
		expect(versVariablesCss(styles)).toEqual({
			"--nf-h2-couleur": "var(--nf-palette-blue)",
			"--nf-h3-gras": "800",
			"--nf-bloc-couleur": "var(--nf-palette-red_background)",
		});
	});

	it("accepte chacune des 19 clés de la palette sur un niveau", () => {
		for (const cle of Object.keys(CLASSES_COULEURS)) {
			const variables = versVariablesCss({ ...STYLES_GLOBAUX_DEFAUT, h1: { couleur: cle as never } });
			expect(variables, cle).toEqual({ "--nf-h1-couleur": `var(--nf-palette-${cle})` });
		}
	});

	it("omet une couleur vide ou absente (héritage), et gras false", () => {
		expect(versVariablesCss({ ...STYLES_GLOBAUX_DEFAUT, h1: { couleur: "", gras: false } })).toEqual({});
		expect(versVariablesCss({ ...STYLES_GLOBAUX_DEFAUT, h2: { gras: undefined } })).toEqual({});
	});

	it("ignore une couleur inconnue avec un avertissement (data.json édité à la main)", () => {
		const avertir = vi.spyOn(console, "warn").mockImplementation(() => {});
		try {
			const variables = versVariablesCss({ ...STYLES_GLOBAUX_DEFAUT, h1: { couleur: "turquoise" as never } });
			expect(variables).toEqual({});
			expect(avertir).toHaveBeenCalledTimes(1);
			expect(String(avertir.mock.calls[0])).toContain("turquoise");
		} finally {
			avertir.mockRestore();
		}
	});
});

describe("contrat CSS de styles.css (la cascade ne se teste pas en jsdom, elle se pince en texte)", () => {
	const css = readFileSync("styles.css", "utf8");

	it("vise les mêmes sélecteurs de titres qu'Obsidian avec repli sur SES variables (égalité → l'ordre des feuilles donne le plugin)", () => {
		// L'app.css d'Obsidian règle h1/.markdown-rendered h1/.HyperMD-header-1 et les titres
		// dans les listes ; une règle plus spécifique ou plus faible perd la cascade.
		expect(css).toContain(".HyperMD-list-line .cm-header-1");
		for (const [niveau, variable, defaut] of [
			["h1", "--nf-h1-couleur", "--h1-color"],
			["h2", "--nf-h2-couleur", "--h2-color"],
			["h3", "--nf-h3-couleur", "--h3-color"],
		] as const) {
			expect(css, niveau).toContain(`var(${variable}, var(${defaut}))`);
			expect(css, `${niveau} gras`).toContain(`var(--nf-${niveau}-gras, var(--h${niveau[1]}-weight))`);
		}
		// L'ancienne règle en :where() perdait contre l'app.css (spécificité 0,0,1) : ne plus la laisser.
		expect(css).not.toContain(":where(h1");
		expect(css).not.toContain(":where(h2");
		expect(css).not.toContain(":where(h3");
	});

	it("double les classes de marqueurs de couleur : elles doivent battre les règles de titres du plugin ET de l'app.css", () => {
		// Un titre global réglé (règle .HyperMD-header-1 du plugin, même spécificité que la classe
		// posée après elle dans le fichier) écraserait le marqueur sans ce doublement.
		expect(css).toContain(".nf-c-gray.nf-c-gray");
		expect(css).toContain(".nf-c-fond-gris.nf-c-fond-gris");
	});

	it("n'utilise pas inherit en repli de titre (il retirerait la graisse du thème quand le style est vide)", () => {
		expect(css).not.toContain("var(--nf-h1-gras, inherit)");
	});
});

describe("stylesCorrigees", () => {
	it("rend les défauts pour toute valeur qui n'est pas l'objet attendu", () => {
		for (const valeur of [null, 5, "x", [], true]) {
			expect(stylesCorrigees(valeur), String(valeur)).toEqual(STYLES_GLOBAUX_DEFAUT);
		}
	});

	it("complète un objet partiel avec des niveaux vides", () => {
		expect(stylesCorrigees({ h1: { couleur: "blue" } })).toEqual({
			...STYLES_GLOBAUX_DEFAUT,
			h1: { couleur: "blue" },
		});
	});

	it("efface une couleur inconnue (au lieu de casser l'onglet) et garde une couleur connue", () => {
		const styles = stylesCorrigees({
			h1: { couleur: "pasune", gras: "oui" },
			h2: { couleur: "pink", gras: true },
		});
		// Une inconnue est jetée : absent = héritage (l'avertissement vit dans versVariablesCss).
		expect(styles.h1).toEqual({});
		expect(styles.h2).toEqual({ couleur: "pink", gras: true });
	});

	it("ignore les clés étrangères et les niveaux inconnus", () => {
		expect(stylesCorrigees({ h4: { couleur: "red" }, coucou: 1 })).toEqual(STYLES_GLOBAUX_DEFAUT);
	});

	it("ne garde qu'une couleur pour le bloc : pas de gras parasite sur StyleBloc", () => {
		expect(stylesCorrigees({ bloc: { couleur: "blue", gras: true } })).toEqual({
			...STYLES_GLOBAUX_DEFAUT,
			bloc: { couleur: "blue" },
		});
	});
});

describe("appliquerStylesGlobaux", () => {
	beforeEach(() => {
		document.body.removeAttribute("style");
	});

	afterEach(() => {
		document.body.removeAttribute("style");
	});

	function styles(couleur: string, gras = false): StylesGlobaux {
		return { ...STYLES_GLOBAUX_DEFAUT, h1: { couleur: couleur as CléCouleur | "", gras } };
	}

	it("pose les variables sur body", () => {
		appliquerStylesGlobaux(styles("green", true));
		expect(document.body.style.getPropertyValue("--nf-h1-couleur")).toBe("var(--nf-palette-green)");
		expect(document.body.style.getPropertyValue("--nf-h1-gras")).toBe("800");
	});

	it("ne pose rien pour les défauts vides", () => {
		appliquerStylesGlobaux(STYLES_GLOBAUX_DEFAUT);
		expect(document.body.getAttribute("style")).toBeNull();
	});

	it("retire les variables qui ne s'appliquent plus quand les réglages reviennent à l'héritage", () => {
		appliquerStylesGlobaux(styles("green"));
		appliquerStylesGlobaux({ ...STYLES_GLOBAUX_DEFAUT, h1: { couleur: "" } });
		expect(document.body.style.getPropertyValue("--nf-h1-couleur")).toBe("");
		expect(document.body.style.getPropertyValue("--nf-h1-gras")).toBe("");
	});
});
