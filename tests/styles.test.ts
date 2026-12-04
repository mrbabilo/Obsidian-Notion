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

/** Règles `sélecteurs { déclarations }` de la section de coexistence (les commentaires sont retirés). */
function reglesCoexistence(): { selecteurs: string[]; declarations: string }[] {
	const debut = css.indexOf(MARQUE);
	if (debut < 0) return [];
	// La marque est dans le commentaire d'en-tête de la section : on repart de la fin de ce commentaire.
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

	it("cible les cinq langages sur le widget `.cm-preview-code-block`, en base et au survol", () => {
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
