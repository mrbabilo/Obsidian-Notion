import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TYPES_BLOC } from "../src/blocs/types";

/*
 * Styles de coexistence avec le live preview d'Obsidian (`styles.css`, section « Coexistence »).
 * Pas de rendu ici (Obsidian n'est pas lançable en test) : on épingle la structure des règles, qui
 * dépend de classes internes d'Obsidian (non documentées) et doit dégrader sans erreur si elles changent.
 */

const css = readFileSync(join(import.meta.dirname, "../styles.css"), "utf8");
const MARQUE = "Coexistence avec le live preview";
/** Début de la section suivante : les règles de coexistence s'arrêtent là. */
const MARQUE_MENU_SLASH = "Menu slash (popover DOM custom";

/** Règles `sélecteurs { déclarations }` de la section de coexistence (les commentaires sont retirés). */
function reglesCoexistence(): { selecteurs: string[]; declarations: string }[] {
	const debut = css.indexOf(MARQUE);
	if (debut < 0) return [];
	// La marque est dans le commentaire d'en-tête de la section : on repart de la fin de ce commentaire,
	// et la section s'arrête à celle du menu slash (tâche 8b) qui la suit.
	const fin = css.indexOf(MARQUE_MENU_SLASH, debut);
	const reste = css.slice(css.indexOf("*/", debut) + 2, fin === -1 ? undefined : css.lastIndexOf("/*", fin)).replace(/\/\*[\s\S]*?\*\//g, "");
	const regles: { selecteurs: string[]; declarations: string }[] = [];
	for (const correspondance of reste.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		regles.push({
			selecteurs: (correspondance[1] ?? "").split(",").map((s) => s.trim()),
			declarations: (correspondance[2] ?? "").trim(),
		});
	}
	return regles;
}

/** Nombre de classes et pseudo-classes d'un sélecteur simple (suffisant ici : pas d'identifiant ni de :not). */
function specificite(selecteur: string): number {
	return (selecteur.match(/[.:][a-zA-Z]/g) ?? []).length;
}

describe("styles.css — coexistence avec le live preview", () => {
	const regles = reglesCoexistence();
	const survol = regles.filter((r) => r.selecteurs.every((s) => s.endsWith(":hover")));
	const base = regles.filter((r) => r.selecteurs.every((s) => !s.endsWith(":hover")));

	it("a une section de coexistence avec des règles de base et des règles de survol", () => {
		expect(regles.length).toBeGreaterThan(0);
		expect(survol.length).toBeGreaterThan(0);
		expect(base.length).toBeGreaterThan(0);
	});

	it("cible tous les langages sur le widget `.cm-preview-code-block`, en base et au survol", () => {
		for (const type of TYPES_BLOC) {
			const cible = `.cm-preview-code-block.cm-lang-${type}`;
			expect(base.some((r) => r.selecteurs.some((s) => s.includes(cible))), `base ${type}`).toBe(true);
			expect(survol.some((r) => r.selecteurs.some((s) => s.includes(cible))), `survol ${type}`).toBe(true);
		}
	});

	it("reste dans le live preview : jamais un sélecteur sans `.markdown-source-view.mod-cm6`", () => {
		for (const { selecteurs } of regles) {
			for (const s of selecteurs) expect(s.startsWith(".markdown-source-view.mod-cm6 "), s).toBe(true);
		}
	});

	it("au survol, égale ou dépasse la spécificité de la règle d'Obsidian (cinq classes ou pseudo-classes)", () => {
		// `.markdown-source-view.mod-cm6 .cm-embed-block:not(.cm-table-widget, .cm-lang-base):hover` en compte 5.
		for (const { selecteurs } of survol) {
			for (const s of selecteurs) expect(specificite(s), s).toBeGreaterThanOrEqual(6);
		}
	});

	it("annule le rognage du focus et le curseur « texte » au survol", () => {
		const declarations = survol.map((r) => r.declarations).join(";");
		expect(declarations).toMatch(/overflow:\s*visible/);
		expect(declarations).toMatch(/cursor:\s*var\(--cursor/);
	});

	it("garde une marge intérieure d'au moins 2 px et réserve la place du bouton natif d'édition", () => {
		const declarations = base.map((r) => r.declarations).join(";");
		expect(declarations).toMatch(/padding:\s*var\(--size-2-1\)/);
		expect(declarations).toMatch(/padding-inline-end:\s*var\(--size-4-9\)/);
	});

	it("n'emploie que des variables d'Obsidian : aucune longueur ni couleur en dur, aucun !important", () => {
		for (const { declarations } of regles) {
			expect(declarations).not.toContain("!important");
			expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
			// Une longueur non nulle doit venir d'une variable (`var(--size-…)`).
			const sansVariables = declarations.replace(/var\([^)]*\)/g, "");
			expect(sansVariables, declarations).not.toMatch(/\b[1-9]\d*(\.\d+)?(px|em|rem)\b/);
		}
	});

	it("est un CSS bien formé (accolades équilibrées)", () => {
		expect(css.split("{").length).toBe(css.split("}").length);
	});
});

describe("styles.css — poignées de blocs (tâche 9)", () => {
	/** Règles de la section des poignées, de sa marque à la section suivante (drag, tâche 10). */
	function reglesPoignees(): { selecteurs: string[]; declarations: string }[] {
		const debut = css.indexOf("Poignées de blocs");
		expect(debut, "la section des poignées a disparu").toBeGreaterThan(-1);
		const fin = css.indexOf("Drag de blocs", debut);
		const reste = css.slice(css.indexOf("*/", debut) + 2, fin === -1 ? undefined : css.lastIndexOf("/*", fin)).replace(/\/\*[\s\S]*?\*\//g, "");
		const regles: { selecteurs: string[]; declarations: string }[] = [];
		for (const correspondance of reste.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			regles.push({
				selecteurs: (correspondance[1] ?? "").split(",").map((s) => s.trim()),
				declarations: (correspondance[2] ?? "").trim(),
			});
		}
		return regles;
	}

	const regles = reglesPoignees();
	const declarationDe = (classe: string): string =>
		regles.find((r) => r.selecteurs.some((s) => s === classe || s.startsWith(`${classe}:`)))?.declarations ?? "";

	it("style le conteneur, ses deux boutons et leurs états (boutons préfixés du conteneur : le style système de l'hôte `button:not(.clickable-icon)` est plus spécifique qu'une classe seule)", () => {
		for (const classe of [".nf-poignees", ".nf-poignees .nf-poignees__bouton", ".nf-poignees__plus", ".nf-poignees__actions"]) {
			expect(declarationDe(classe), classe).not.toBe("");
		}
		expect(regles.some((r) => r.selecteurs.includes(".nf-poignees .nf-poignees__bouton:hover"))).toBe(true);
		expect(regles.some((r) => r.selecteurs.includes(".nf-poignees .nf-poignees__bouton:focus-visible"))).toBe(true);
	});

	it("la boîte du conteneur couvre ses deux boutons (rognage `contain: paint` de l'hôte), décalée dans la marge par un `left` relatif (l'hôte annule les marges des enfants de `.cm-content`), boutons absolus dedans", () => {
		expect(declarationDe(".nf-poignees")).toMatch(/display:\s*block/);
		expect(declarationDe(".nf-poignees")).toMatch(/height:\s*var\(--size-4-5\)/);
		expect(declarationDe(".nf-poignees")).toMatch(/left:\s*calc\(-1 \* var\(--size-4-8\) - var\(--size-4-1\)\)/);
		expect(declarationDe(".nf-poignees")).toMatch(/position:\s*relative/);
		expect(declarationDe(".nf-poignees .nf-poignees__bouton")).toMatch(/position:\s*absolute/);
		expect(declarationDe(".nf-poignees__plus")).toMatch(/left:\s*0/);
		expect(declarationDe(".nf-poignees__actions")).toMatch(/left:\s*var\(--size-4-5\)/);
	});

	it("reprend la main sur la bordure système des boutons (la règle de l'hôte à trois `:not` vaut 0,3,1 : la classe du bouton est triplée, 0,4,0)", () => {
		const groupe = regles.find((r) =>
			r.selecteurs.some((s) => s === ".nf-poignees .nf-poignees__bouton.nf-poignees__bouton.nf-poignees__bouton"),
		);
		if (!groupe) throw new Error("la règle de bordure triplée a disparu");
		const selecteurs = groupe.selecteurs.join(", ");
		expect(selecteurs).toContain(".nf-toolbar .nf-toolbar__bouton.nf-toolbar__bouton.nf-toolbar__bouton");
		expect(selecteurs).toContain(".nf-toolbar .nf-toolbar__couleur-item.nf-toolbar__couleur-item.nf-toolbar__couleur-item");
		expect(selecteurs).toContain(".nf-slash .nf-slash__fermer.nf-slash__fermer.nf-slash__fermer");
		expect(groupe.declarations).toMatch(/border:\s*none/);
		expect(groupe.declarations).toMatch(/box-shadow:\s*none/);
	});

	it("n'emploie que des variables d'Obsidian : aucune couleur ni longueur en dur, aucun !important", () => {
		for (const { declarations } of regles) {
			expect(declarations).not.toContain("!important");
			expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
			const sansVariables = declarations.replace(/var\([^)]*\)/g, "");
			expect(sansVariables).not.toMatch(/\b[1-9]\d*(\.\d+)?(px|em|rem)\b/);
		}
	});
});

describe("styles.css — menu slash (popover DOM custom, tâche 8b)", () => {
	/** Règles de la section du menu slash, de sa marque à la fin du fichier. */
	function reglesMenuSlash(): { selecteurs: string[]; declarations: string }[] {
		const debut = css.indexOf(MARQUE_MENU_SLASH);
		expect(debut, "la section du menu slash a disparu").toBeGreaterThan(-1);
		// La section suivante (poignées, tâche 9) borne la lecture.
		const fin = css.indexOf("Poignées de blocs", debut);
		const reste = css.slice(css.indexOf("*/", debut) + 2, fin === -1 ? undefined : css.lastIndexOf("/*", fin)).replace(/\/\*[\s\S]*?\*\//g, "");
		const regles: { selecteurs: string[]; declarations: string }[] = [];
		for (const correspondance of reste.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			regles.push({
				selecteurs: (correspondance[1] ?? "").split(",").map((s) => s.trim()),
				declarations: (correspondance[2] ?? "").trim(),
			});
		}
		return regles;
	}

	const regles = reglesMenuSlash();
	const declarationDe = (classe: string): string =>
		regles.find((r) => r.selecteurs.some((s) => s === classe || s.startsWith(`${classe}:`) || s.startsWith(`${classe}.`)))?.declarations ?? "";

	it("style chaque bloc du composant : popover, liste, groupes, items, pied, annonce, indication", () => {
		for (const classe of [
			".nf-slash",
			".nf-slash--invisible",
			".nf-slash__liste",
			".nf-slash__groupe",
			".nf-slash__entete",
			".nf-slash__item",
			".nf-slash__item--selectionne",
			".nf-slash__coche",
			".nf-slash__texte",
			".nf-slash__libelle",
			".nf-slash__sous-libelle",
			".nf-slash__raccourci",
			".nf-slash__vide",
			".nf-slash__pied",
			".nf-slash .nf-slash__fermer",
			".nf-slash__annonce",
			".nf-slash__placeholder",
		]) {
			expect(declarationDe(classe), classe).not.toBe("");
		}
	});

	it("l'état invisible reste mesurable (l'extension lit offsetWidth avant le placement)", () => {
		const declarations = declarationDe(".nf-slash--invisible");
		expect(declarations).not.toMatch(/display:\s*none/);
		expect(declarations).toMatch(/visibility:\s*hidden/);
	});

	it("positionnée en coordonnées du viewport (l'extension écrit left/top en style en ligne)", () => {
		expect(declarationDe(".nf-slash")).toMatch(/position:\s*fixed/);
		expect(declarationDe(".nf-slash")).toMatch(/z-index:\s*var\(--layer-/);
	});

	it("n'emploie que des variables d'Obsidian pour les couleurs, jamais !important", () => {
		for (const { declarations } of regles) {
			expect(declarations).not.toContain("!important");
			expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
		}
		// Les longueurs hors gabarit viennent des variables d'Obsidian (les bornes de gabarit
		// `min(21rem, 90vw)` de la popover sont volontairement exemptées : elles bornent la
		// fenêtre, elles ne l'habillent pas).
		const sansBornes = regles
			.map((r) => r.declarations)
			.join(";")
			.replace(/min\([^)]*rem[^)]*vw\)|max-height:\s*min\([^)]*rem[^)]*vh\)/g, "");
		const sansVariables = sansBornes.replace(/var\([^)]*\)/g, "");
		expect(sansVariables).not.toMatch(/\b[1-9]\d*(\.\d+)?(px|rem)\b/);
	});
});

describe("styles.css — drag de blocs (tâche 10)", () => {
	/** Règles de la section du drag, de sa marque à la section suivante (toolbar, tâche 11). */
	function reglesDrag(): { selecteurs: string[]; declarations: string }[] {
		const debut = css.indexOf("Drag de blocs");
		expect(debut, "la section du drag a disparu").toBeGreaterThan(-1);
		const fin = css.indexOf("Toolbar de sélection", debut);
		const reste = css.slice(css.indexOf("*/", debut) + 2, fin === -1 ? undefined : css.lastIndexOf("/*", fin)).replace(/\/\*[\s\S]*?\*\//g, "");
		const regles: { selecteurs: string[]; declarations: string }[] = [];
		for (const correspondance of reste.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			regles.push({
				selecteurs: (correspondance[1] ?? "").split(",").map((s) => s.trim()),
				declarations: (correspondance[2] ?? "").trim(),
			});
		}
		return regles;
	}

	const regles = reglesDrag();
	const declarationDe = (classe: string): string =>
		regles.find((r) => r.selecteurs.some((s) => s === classe || s.startsWith(`${classe}:`)))?.declarations ?? "";

	it("style le curseur, le bloc suivi et l'indicateur de dépôt (le trait est la boîte de l'indicateur)", () => {
		for (const classe of [".nf-drag--enCours", ".nf-drag__suivi", ".nf-drag__ligne"]) {
			expect(declarationDe(classe), classe).not.toBe("");
		}
	});

	it("le curseur devient grabbing pendant le drag", () => {
		expect(declarationDe(".nf-drag--enCours")).toMatch(/cursor:\s*grabbing/);
	});

	it("le bloc suivi est semi-transparent (opacité strictement inférieure à 1)", () => {
		const opacité = declarationDe(".nf-drag__suivi").match(/opacity:\s*([\d.]+)/)?.[1];
		expect(opacité).toBeDefined();
		expect(Number(opacité)).toBeLessThan(1);
	});

	it("l'indicateur a une boîte réelle (le trait dedans : le rognage `contain: paint` de l'hôte), aux couleurs d'Obsidian", () => {
		expect(declarationDe(".nf-drag__ligne")).toMatch(/height:\s*var\(--border-width\)/);
		expect(declarationDe(".nf-drag__ligne")).toMatch(/background-color:\s*var\(--interactive-accent\)/);
		expect(declarationDe(".nf-drag__ligne::after")).toBe("");
	});

	it("n'emploie que des variables d'Obsidian : aucune couleur ni longueur en dur, aucun !important", () => {
		for (const { declarations } of regles) {
			expect(declarations).not.toContain("!important");
			expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
			const sansVariables = declarations.replace(/var\([^)]*\)/g, "");
			expect(sansVariables, declarations).not.toMatch(/\b[1-9]\d*(\.\d+)?(px|em|rem)\b/);
		}
	});
});

describe("styles.css — toolbar de sélection (tâche 11)", () => {
	/** Règles de la section de la toolbar, de sa marque à la section suivante (bibliothèque, tâche 17). */
	function reglesToolbar(): { selecteurs: string[]; declarations: string }[] {
		const debut = css.indexOf("Toolbar de sélection");
		expect(debut, "la section de la toolbar a disparu").toBeGreaterThan(-1);
		const fin = css.indexOf("Bibliothèque d'images", debut);
		const reste = css.slice(css.indexOf("*/", debut) + 2, fin === -1 ? undefined : css.lastIndexOf("/*", fin)).replace(/\/\*[\s\S]*?\*\//g, "");
		const regles: { selecteurs: string[]; declarations: string }[] = [];
		for (const correspondance of reste.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			regles.push({
				selecteurs: (correspondance[1] ?? "").split(",").map((s) => s.trim()),
				declarations: (correspondance[2] ?? "").trim(),
			});
		}
		return regles;
	}

	const regles = reglesToolbar();
	const declarationDe = (classe: string): string =>
		regles.find((r) => r.selecteurs.some((s) => s === classe || s.startsWith(`${classe}:`)))?.declarations ?? "";

	it("style la barre, ses boutons et leurs états, et taille l'icône du thème (boutons préfixés de la barre : le style système de l'hôte `button:not(.clickable-icon)` est plus spécifique qu'une classe seule)", () => {
		for (const classe of [
			".nf-toolbar",
			".nf-toolbar .nf-toolbar__bouton",
			".nf-toolbar__bouton .svg-icon",
			".nf-toolbar .nf-toolbar__couleur-item",
		]) {
			expect(declarationDe(classe), classe).not.toBe("");
		}
		expect(regles.some((r) => r.selecteurs.includes(".nf-toolbar .nf-toolbar__bouton:hover"))).toBe(true);
		expect(regles.some((r) => r.selecteurs.includes(".nf-toolbar .nf-toolbar__bouton:focus-visible"))).toBe(true);
		expect(regles.some((r) => r.selecteurs.includes(".nf-toolbar .nf-toolbar__couleur-item:hover"))).toBe(true);
	});

	it("flotte au-dessus du texte : position fixe au niveau des popovers (l'extension écrit left/top en style en ligne)", () => {
		const declarations = declarationDe(".nf-toolbar");
		expect(declarations).toMatch(/position:\s*fixed/);
		expect(declarations).toMatch(/z-index:\s*var\(--layer-/);
		expect(declarations).toMatch(/background-color:\s*var\(--background-primary\)/);
		expect(declarations).toMatch(/box-shadow:\s*var\(--shadow-/);
	});

	it("n'emploie que des variables d'Obsidian : aucune couleur ni longueur en dur, aucun !important", () => {
		for (const { declarations } of regles) {
			expect(declarations).not.toContain("!important");
			expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
			const sansVariables = declarations.replace(/var\([^)]*\)/g, "");
			expect(sansVariables, declarations).not.toMatch(/\b[1-9]\d*(\.\d+)?(px|em|rem)\b/);
		}
	});
});

describe("styles.css — bibliothèque d'images (tâche 17)", () => {
	/** Règles de la section de la bibliothèque, bornée à la section suivante (propriétés, tâche 18). */
	function reglesBibliotheque(): { selecteurs: string[]; declarations: string }[] {
		const debut = css.indexOf("Bibliothèque d'images");
		expect(debut, "la section de la bibliothèque a disparu").toBeGreaterThan(-1);
		const fin = css.indexOf("Panneau des propriétés replié", debut);
		const reste = css.slice(css.indexOf("*/", debut) + 2, fin === -1 ? undefined : css.lastIndexOf("/*", fin)).replace(/\/\*[\s\S]*?\*\//g, "");
		const regles: { selecteurs: string[]; declarations: string }[] = [];
		for (const correspondance of reste.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			regles.push({
				selecteurs: (correspondance[1] ?? "").split(",").map((s) => s.trim()),
				declarations: (correspondance[2] ?? "").trim(),
			});
		}
		return regles;
	}

	const regles = reglesBibliotheque();
	const declarationDe = (classe: string): string =>
		regles.find((r) => r.selecteurs.some((s) => s === classe || s.startsWith(`${classe}:`)))?.declarations ?? "";

	it("style la modal, la recherche, le statut, la grille, les options, vignettes, nom, taille et état vide", () => {
		for (const classe of [
			".nf-bibliotheque .nf-biblio-recherche",
			".nf-bibliotheque .nf-biblio-statut",
			".nf-bibliotheque .nf-biblio-grille",
			".nf-bibliotheque .nf-biblio-option",
			".nf-bibliotheque .nf-biblio-vignette",
			".nf-bibliotheque .nf-biblio-nom",
			".nf-bibliotheque .nf-biblio-taille",
			".nf-bibliotheque .nf-biblio-vide",
		]) {
			expect(declarationDe(classe), classe).not.toBe("");
		}
		expect(regles.some((r) => r.selecteurs.includes(".nf-bibliotheque .nf-biblio-option:hover"))).toBe(true);
		expect(regles.some((r) => r.selecteurs.includes(".nf-bibliotheque .nf-biblio-option:focus-visible"))).toBe(true);
	});

	it("la grille est en colonnes égales (compte fixe, précédent du projet), sans longueur en dur", () => {
		expect(declarationDe(".nf-bibliotheque .nf-biblio-grille")).toMatch(/repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
	});

	it("n'emploie que des variables d'Obsidian : aucune couleur ni longueur en dur, aucun !important", () => {
		for (const { declarations } of regles) {
			expect(declarations).not.toContain("!important");
			expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
			const sansVariables = declarations.replace(/var\([^)]*\)/g, "");
			expect(sansVariables, declarations).not.toMatch(/\b[1-9]\d*(\.\d+)?(px|em|rem)\b/);
		}
	});
});

describe("styles.css — panneau des propriétés replié (tâche 18)", () => {
	/** Règles de la section, dernière du fichier : elle court jusqu'à la fin. */
	function reglesPanneau(): { selecteurs: string[]; declarations: string }[] {
		const debut = css.indexOf("Panneau des propriétés replié");
		expect(debut, "la section du panneau des propriétés a disparu").toBeGreaterThan(-1);
		const reste = css.slice(css.indexOf("*/", debut) + 2).replace(/\/\*[\s\S]*?\*\//g, "");
		const regles: { selecteurs: string[]; declarations: string }[] = [];
		for (const correspondance of reste.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			regles.push({
				selecteurs: (correspondance[1] ?? "").split(",").map((s) => s.trim()),
				declarations: (correspondance[2] ?? "").trim(),
			});
		}
		return regles;
	}

	const regles = reglesPanneau();

	it("ramène la variable d'Obsidian de l'édition à `none` sous la classe du réglage", () => {
		const regle = regles.find((r) => r.selecteurs.includes(`.${"nf-proprietes-repliees"}`));
		expect(regle, "la règle du panneau replié a disparu").toBeDefined();
		expect(regle!.declarations).toMatch(/--metadata-display-editing:\s*none/);
	});

	it("ne touche pas l'affichage en lecture (variable distincte d'Obsidian)", () => {
		const declarations = regles.map((r) => r.declarations).join(";");
		expect(declarations).not.toMatch(/--metadata-display-reading/);
	});

	it("n'emploie que des variables d'Obsidian : aucune couleur ni longueur en dur, aucun !important", () => {
		for (const { declarations } of regles) {
			expect(declarations).not.toContain("!important");
			expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
			const sansVariables = declarations.replace(/var\([^)]*\)/g, "");
			expect(sansVariables, declarations).not.toMatch(/\b[1-9]\d*(\.\d+)?(px|em|rem)\b/);
		}
	});
});
