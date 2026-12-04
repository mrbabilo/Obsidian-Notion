import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { planDuplication, planInsertionParagraphe, planSuppression } from "../../src/poignees/actions";
import type { BlocAtomique } from "../../src/poignees/bloc-atomique";

/*
 * Plans purs des actions du menu « … » et du bouton « + ». Aucun DOM, aucun CodeMirror : le document
 * est un `Text` (il expose exactement ce que `DocumentLignes` demande), le bloc est sa plage de lignes.
 * Les tests appliquent le plan au texte et vérifient le résultat, pas seulement les offsets.
 */

/** Document `Text` de CodeMirror, comme celui d'un vrai éditeur. */
function doc(texte: string): Text {
	return Text.of(texte.split("\n"));
}

/** Bloc de premier niveau couvrant les lignes `debut` à `fin` (1-based, incluses). */
function bloc(document: Text, debut: number, fin = debut): BlocAtomique {
	return { de: document.line(debut).from, à: document.line(fin).to, ligneDebut: debut, ligneFin: fin };
}

/** Applique un plan : le texte inséré remplace `[de, à[`. */
function appliquer(document: Text, plan: { de: number; à: number; texte: string }): string {
	return document.sliceString(0, plan.de) + plan.texte + document.sliceString(plan.à);
}

/** Le texte autour du caret, pour vérifier où il atterrit. */
function autourDuCaret(texte: string, caret: number): { avant: string; après: string } {
	return { avant: texte.slice(0, caret), après: texte.slice(caret) };
}

describe("planInsertionParagraphe — « + » insère un paragraphe et ouvre le slash", () => {
	it("sous le bloc : une ligne vide avec le déclencheur, caret juste après lui", () => {
		const document = doc("A\nB");
		const plan = planInsertionParagraphe(document, bloc(document, 1), { dessus: false, declencheur: "/" });
		expect(appliquer(document, plan)).toBe("A\n/\nB");
		expect(autourDuCaret(appliquer(document, plan), plan.caret)).toEqual({ avant: "A\n/", après: "\nB" });
	});

	it("au-dessus (Alt) : la ligne du déclencheur précède le bloc", () => {
		const document = doc("A\nB");
		const plan = planInsertionParagraphe(document, bloc(document, 2), { dessus: true, declencheur: "/" });
		expect(appliquer(document, plan)).toBe("A\n/\nB");
		expect(autourDuCaret(appliquer(document, plan), plan.caret)).toEqual({ avant: "A\n/", après: "\nB" });
	});

	it("dernier bloc sans saut de ligne final : la ligne vide est bien créée", () => {
		const document = doc("A");
		const plan = planInsertionParagraphe(document, bloc(document, 1), { dessus: false, declencheur: "/" });
		expect(appliquer(document, plan)).toBe("A\n/");
		expect(plan.caret).toBe(3);
	});

	it("premier bloc au-dessus : le déclencheur ouvre le document", () => {
		const document = doc("A");
		const plan = planInsertionParagraphe(document, bloc(document, 1), { dessus: true, declencheur: "/" });
		expect(appliquer(document, plan)).toBe("/\nA");
		expect(plan.caret).toBe(1);
	});

	it("un déclencheur d'un autre caractère est respecté", () => {
		const document = doc("A");
		const plan = planInsertionParagraphe(document, bloc(document, 1), { dessus: false, declencheur: "!" });
		expect(appliquer(document, plan)).toBe("A\n!");
		expect(plan.caret).toBe(3);
	});
});

describe("planDuplication — « Dupliquer » copie le bloc sous lui", () => {
	it("un paragraphe : le texte est dupliqué juste dessous, une ligne vide le sépare du suivant", () => {
		const document = doc("A\nB");
		const plan = planDuplication(document, bloc(document, 1));
		expect(appliquer(document, plan)).toBe("A\nA\n\nB");
		expect(plan.caret).toBe(3);
	});

	it("un bloc multi-lignes (fence) est dupliqué entier", () => {
		const document = doc("```js\nx\n```\nAprès");
		const plan = planDuplication(document, bloc(document, 1, 3));
		expect(appliquer(document, plan)).toBe("```js\nx\n```\n```js\nx\n```\n\nAprès");
	});

	it("une ligne vide suit déjà : elle suffit à séparer, on n'en ajoute pas une seconde", () => {
		const document = doc("A\n\nB");
		expect(appliquer(document, planDuplication(document, bloc(document, 1)))).toBe("A\nA\n\nB");
	});

	it("dernier bloc sans saut de ligne final : pas de ligne vide finale inutile", () => {
		const document = doc("A");
		const plan = planDuplication(document, bloc(document, 1));
		expect(appliquer(document, plan)).toBe("A\nA");
		expect(plan.caret).toBe(3);
	});

	it("le caret suit la fin du bloc dupliqué", () => {
		const document = doc("A\nB");
		const plan = planDuplication(document, bloc(document, 1));
		const texte = appliquer(document, plan);
		expect(autourDuCaret(texte, plan.caret)).toEqual({ avant: "A\nA", après: "\n\nB" });
	});
});

describe("planSuppression — « Supprimer » retire le bloc et une ligne vide associée", () => {
	it("sans ligne vide voisine : le bloc et son saut de ligne partent, le suivant remonte", () => {
		expect(appliquer(doc("A\nB"), planSuppression(doc("A\nB"), bloc(doc("A\nB"), 1)))).toBe("B");
		expect(appliquer(doc("A\nB"), planSuppression(doc("A\nB"), bloc(doc("A\nB"), 2)))).toBe("A");
	});

	it("une ligne vide après le bloc : elle part avec lui", () => {
		const document = doc("A\n\nB");
		expect(appliquer(document, planSuppression(document, bloc(document, 1)))).toBe("B");
	});

	it("une ligne vide avant le bloc : elle part avec lui", () => {
		const document = doc("A\n\nB");
		expect(appliquer(document, planSuppression(document, bloc(document, 3)))).toBe("A");
	});

	it("une ligne vide de chaque côté : celle du dessous part, celle du dessus reste", () => {
		const document = doc("A\n\nB\n\nC");
		expect(appliquer(document, planSuppression(document, bloc(document, 3)))).toBe("A\n\nC");
	});

	it("bloc au milieu d'un document, ligne vide au-dessus : les voisins ne sont pas avalés", () => {
		const document = doc("A\n\nB\nC");
		expect(appliquer(document, planSuppression(document, bloc(document, 3)))).toBe("A\nC");
	});

	it("bloc en tête après une ligne vide de tête : la ligne vide de tête part avec lui", () => {
		const document = doc("\nB\nC");
		expect(appliquer(document, planSuppression(document, bloc(document, 2)))).toBe("C");
	});

	it("dernier bloc terminé par un saut de ligne : le saut du bloc part, celui de A reste", () => {
		const document = doc("A\nB\n");
		// « A\n » est un document d'une ligne avec saut final : aucune ligne vide ne subsiste.
		expect(appliquer(document, planSuppression(document, bloc(document, 2)))).toBe("A\n");
	});

	it("un document d'un seul bloc devient vide", () => {
		const document = doc("A");
		const plan = planSuppression(document, bloc(document, 1));
		expect(appliquer(document, plan)).toBe("");
		expect(plan.caret).toBe(0);
	});
});
