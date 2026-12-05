import { describe, expect, it } from "vitest";
import { MARQUE_LIEN, planEnveloppement, planLien, type ContexteSelection } from "../../src/toolbar/mise-en-forme";

/*
 * Plans purs des boutons de la toolbar : envelopper ou déballer une sélection avec un marqueur
 * markdown (`**`, `*`, `==`, `` ` ``) ou en faire un lien (`[texte](https://)`). L'API publique
 * d'Obsidian (1.16.0) n'expose pas de `toggleBold`/`toggleItalic` : la toolbar applique donc
 * elle-même ces transactions, via ces plans purs et testés.
 */

/** Contexte typique : « abc » puis la sélection puis la suite. */
function contexte(texte: string, de: number, avant = "", après = ""): ContexteSelection {
	return { de, texte, avant, après };
}

describe("planEnveloppement — enrouler", () => {
	it("gras : la sélection est entourée de ** et la sélection résultante couvre le texte seul", () => {
		// `à` borne la plage remplacée dans l'ANCIEN document (ici, la sélection même de 3 caractères) ;
		// le texte inséré est plus long, et la sélection résultante vit dans le nouveau document.
		expect(planEnveloppement(contexte("mot", 4, "abc ", " fin"), "**")).toEqual({
			de: 4,
			à: 7,
			texte: "**mot**",
			caretDe: 6,
			caretÀ: 9,
		});
	});

	it("chaque marque enveloppe de la même façon : italique, surlignage, code", () => {
		const cas: readonly (readonly [string, string])[] = [
			["*", "*mot*"],
			["==", "==mot=="],
			["`", "`mot`"],
		];
		for (const [marque, attendu] of cas) {
			expect(planEnveloppement(contexte("mot", 0), marque), marque).toEqual({
				de: 0,
				à: 3,
				texte: attendu,
				caretDe: marque.length,
				caretÀ: marque.length + 3,
			});
		}
	});
});

describe("planEnveloppement — déballer (bascule)", () => {
	it("les marqueurs sélectionnés avec le texte sont retirés", () => {
		expect(planEnveloppement(contexte("**mot**", 4), "**")).toEqual({
			de: 4,
			à: 11,
			texte: "mot",
			caretDe: 4,
			caretÀ: 7,
		});
	});

	it("les marqueurs juste autour de la sélection sont retirés", () => {
		expect(planEnveloppement(contexte("mot", 4, "abc **", "** fin"), "**")).toEqual({
			de: 2,
			à: 9,
			texte: "mot",
			caretDe: 2,
			caretÀ: 5,
		});
	});

	it("une autre marque ne déballerait pas : enveloppement imbriqué", () => {
		expect(planEnveloppement(contexte("mot", 4, "** ", " **"), "*")?.texte).toBe("*mot*");
	});
});

describe("planEnveloppement — cas définis par le code, épinglés (décision v1.x)", () => {
	it("une sélection multi-lignes reçoit une seule paire de marqueurs", () => {
		expect(planEnveloppement(contexte("deux\nmots", 3), "**")).toEqual({
			de: 3,
			à: 12,
			texte: "**deux\nmots**",
			caretDe: 5,
			caretÀ: 14,
		});
	});

	it("les espaces aux bords ne sont pas tronqués (épinglé : `** mot **` ne rend pas gras en CommonMark/Obsidian — comportement observé, à trancher en v1.x)", () => {
		expect(planEnveloppement(contexte(" mot ", 4), "**")?.texte).toBe("** mot **");
	});

	it("le code multi-lignes est enveloppé de backticks simples, sans fence (épinglé : ne crée pas un bloc de code — à trancher en v1.x)", () => {
		expect(planEnveloppement(contexte("deux\nmots", 0), "`")?.texte).toBe("`deux\nmots`");
	});
});

describe("planEnveloppement — refus", () => {
	it("une sélection vide ne s'enveloppe pas : plan nul", () => {
		expect(planEnveloppement(contexte("", 0), "**")).toBeNull();
	});
});

describe("planLien", () => {
	it("la sélection devient le texte du lien, l'adresse provisoire est sélectionnée", () => {
		expect(planLien(contexte("Notion", 0))).toEqual({
			de: 0,
			à: 6,
			texte: "[Notion](https://)",
			caretDe: "[Notion](".length,
			caretÀ: "[Notion](https://".length,
		});
	});

	it("un lien existant est délié : le texte seul reste", () => {
		expect(planLien(contexte("Notion", 6, "voir [", "](https://exemple.fr) suite"))).toEqual({
			de: 5,
			à: 6 + 6 + "](https://exemple.fr)".length,
			texte: "Notion",
			caretDe: 5,
			caretÀ: 11,
		});
	});

	it("une sélection vide ne devient pas un lien : plan nul", () => {
		expect(planLien(contexte("", 0))).toBeNull();
	});

	it("la marque du lien est bien [texte](adresse)", () => {
		expect(MARQUE_LIEN).toEqual({ ouverture: "[", fermeture: "](https://)" });
	});
});
