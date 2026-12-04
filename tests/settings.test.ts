import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, caractereMenuValide } from "../src/settings";

/*
 * Règle du réglage « caractère du menu », la même que promet sa description : un seul caractère,
 * ni lettre, ni chiffre, ni espace. Fonction pure de `src/settings.ts`.
 */

describe("caractereMenuValide", () => {
	it("accepte un caractère de ponctuation ou de symbole, seul", () => {
		for (const valeur of ["/", "!", ";", "→", "×", "~", "¿", "、", "·", "¡"]) {
			expect(caractereMenuValide(valeur), valeur).toBe(true);
		}
		expect(DEFAULT_SETTINGS.caractereMenu).toBe("/");
		expect(caractereMenuValide(DEFAULT_SETTINGS.caractereMenu)).toBe(true);
	});

	it("refuse une lettre ou un chiffre (lettre simple, accentuée, non latine, chiffre)", () => {
		for (const valeur of ["a", "Z", "é", "Ω", "日", "7", "٣", "½"]) {
			expect(caractereMenuValide(valeur), valeur).toBe(false);
		}
	});

	it("refuse un blanc : le menu s'ouvrirait à chaque mot", () => {
		for (const valeur of [" ", "\t", "\n", "\u00A0"]) {
			expect(caractereMenuValide(valeur), JSON.stringify(valeur)).toBe(false);
		}
	});

	it("refuse tout ce qui n'est pas un seul caractère : vide, plusieurs, ou une séquence de plusieurs points de code", () => {
		expect(caractereMenuValide("")).toBe(false);
		expect(caractereMenuValide("ab")).toBe(false);
		expect(caractereMenuValide("//")).toBe(false);
		expect(caractereMenuValide(" /")).toBe(false);
		// « un seul caractère » = un seul point de code : un emoji simple passe (c'est un symbole),
		// une séquence (teinte de peau, famille) n'en est pas un.
		expect(caractereMenuValide("😀")).toBe(true);
		expect(caractereMenuValide("👍🏽")).toBe(false);
	});

	it("refuse une valeur qui n'est pas une chaîne (data.json édité à la main)", () => {
		expect(caractereMenuValide(5 as unknown as string)).toBe(false);
		expect(caractereMenuValide(null as unknown as string)).toBe(false);
		expect(caractereMenuValide(undefined as unknown as string)).toBe(false);
	});
});
