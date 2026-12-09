import { describe, expect, it } from "vitest";
import { compterTexte, formaterHorodatage, textePied } from "../../src/menu-page/metadonnees";

describe("comptage du texte (pied du menu de page)", () => {
	it("compte les mots sur tous les blancs, et les caractères hors blancs", () => {
		expect(compterTexte("un deux  trois\nquatre")).toEqual({ mots: 4, caracteres: 17 });
		expect(compterTexte("été à côté")).toEqual({ mots: 3, caracteres: 8 });
	});

	it("texte vide ou blancs seuls : zéro partout", () => {
		expect(compterTexte("")).toEqual({ mots: 0, caracteres: 0 });
		expect(compterTexte("  \n\t ")).toEqual({ mots: 0, caracteres: 0 });
	});
});

describe("horodatage lisible (pied du menu de page)", () => {
	it("date et heure à la française, fuseau épinglé pour le test", () => {
		// 2026-12-09 14:03 UTC
		expect(formaterHorodatage(Date.UTC(2026, 11, 9, 14, 3), "UTC")).toBe("09/12/2026 14:03");
		expect(formaterHorodatage(Date.UTC(1970, 0, 1, 0, 0), "UTC")).toBe("01/01/1970 00:00");
	});
});

describe("ligne du pied (métadonnées vivantes, comme le menu de page de Notion)", () => {
	it("date seule sans comptage, date · mots · caractères avec", () => {
		expect(textePied("09/12/2026 14:03", null)).toBe("Modifiée le 09/12/2026 14:03");
		expect(textePied("09/12/2026 14:03", { mots: 3, caracteres: 12 })).toBe(
			"Modifiée le 09/12/2026 14:03 · 3 mots · 12 caractères",
		);
	});

	it("singulier pour un mot et un caractère", () => {
		expect(textePied("09/12/2026 14:03", { mots: 1, caracteres: 1 })).toBe(
			"Modifiée le 09/12/2026 14:03 · 1 mot · 1 caractère",
		);
	});
});
