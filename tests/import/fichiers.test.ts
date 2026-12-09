import { describe, expect, it } from "vitest";
import { TITRE_DEFAUT, cheminUnique, nomFichier } from "../../src/import/fichiers";

/*
 * Noms de fichiers de l'import : une page Notion porte un titre libre, le système de
 * fichiers non. Fonctions pures de `src/import/fichiers.ts`, à la manière de
 * `caractereMenuCorrige` (settings) : tout réduit, jamais d'exception.
 */

describe("nomFichier", () => {
	it("garde un titre simple tel quel (accents compris)", () => {
		expect(nomFichier("MATHS • Fiches")).toBe("MATHS • Fiches");
		expect(nomFichier("Éléments de géométrie")).toBe("Éléments de géométrie");
	});

	it("retire les caractères interdits par le système de fichiers (espaces réduites ensuite)", () => {
		expect(nomFichier("Tâches / urgentes")).toBe("Tâches urgentes");
		expect(nomFichier('A: "b" <c> | d?')).toBe("A b c d");
		expect(nomFichier("a\\b*c")).toBe("a b c");
	});

	it("réduit les espaces multiples et coupe aux bords", () => {
		expect(nomFichier("  Titre   espacé  ")).toBe("Titre espacé");
	});

	it("coupe un titre trop long (plafond de sécurité du système de fichiers)", () => {
		const long = "a".repeat(300);
		expect(nomFichier(long).length).toBeLessThanOrEqual(100);
	});

	it("retombe sur un titre par défaut si tout est interdit ou vide", () => {
		expect(nomFichier("")).toBe(TITRE_DEFAUT);
		expect(nomFichier("   ")).toBe(TITRE_DEFAUT);
		expect(nomFichier("???")).toBe(TITRE_DEFAUT);
	});

	it("retire les points finaux (interdits par Windows, inutiles ailleurs)", () => {
		expect(nomFichier("Ma note.")).toBe("Ma note");
	});
});

describe("cheminUnique", () => {
	it("rend le nom tel quel s'il est libre", () => {
		expect(cheminUnique("Note", new Set())).toBe("Note");
	});

	it("suffixe « (2) », « (3) »… tant que le nom est pris", () => {
		expect(cheminUnique("Note", new Set(["Note"]))).toBe("Note (2)");
		expect(cheminUnique("Note", new Set(["Note", "Note (2)"]))).toBe("Note (3)");
	});

	it("reprend au premier suffixe libre même si un trou existe", () => {
		expect(cheminUnique("Note", new Set(["Note", "Note (3)"]))).toBe("Note (2)");
	});
});
