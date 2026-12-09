import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, dossierImportCorrige, jetonCorrige } from "../../src/settings";

/*
 * Les réglages de l'import Notion : un jeton qui supporte les espaces du copier-coller,
 * un dossier de base qui retombe sur son défaut quand il est invalide (jamais un import
 * dans un dossier vide ou mal formé).
 */

describe("jetonCorrige", () => {
	it("garde le jeton, débarrassé des espaces aux bords (copier-coller)", () => {
		expect(jetonCorrige("secret_abc123")).toBe("secret_abc123");
		expect(jetonCorrige("  secret_abc123 \n")).toBe("secret_abc123");
	});

	it("un vide ou une non-chaîne vaut « pas de jeton » (l'import est indisponible, rien ne casse)", () => {
		expect(jetonCorrige("")).toBe("");
		expect(jetonCorrige("   ")).toBe("");
		expect(jetonCorrige(undefined)).toBe("");
		expect(jetonCorrige(null)).toBe("");
		expect(jetonCorrige(42 as unknown as string)).toBe("");
	});
});

describe("dossierImportCorrige", () => {
	it("garde le dossier, slashes finaux et bords nettoyés", () => {
		expect(dossierImportCorrige("Import Notion")).toBe("Import Notion");
		expect(dossierImportCorrige("Import Notion/")).toBe("Import Notion");
		expect(dossierImportCorrige(" Import Notion ")).toBe("Import Notion");
	});

	it("un dossier vide ou invalide retombe sur le défaut (jamais un import à la racine)", () => {
		expect(dossierImportCorrige("")).toBe(DEFAULT_SETTINGS.dossierImportNotion);
		expect(dossierImportCorrige("///")).toBe(DEFAULT_SETTINGS.dossierImportNotion);
		expect(dossierImportCorrige(undefined)).toBe(DEFAULT_SETTINGS.dossierImportNotion);
		expect(dossierImportCorrige(7 as unknown as string)).toBe(DEFAULT_SETTINGS.dossierImportNotion);
		expect(DEFAULT_SETTINGS.dossierImportNotion).toBe("Import Notion");
	});
});
