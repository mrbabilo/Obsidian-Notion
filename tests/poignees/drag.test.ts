import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { calculerCible, deplacerBloc, planDeplacement, type BlocMesuré } from "../../src/poignees/drag";
import type { BlocAtomique } from "../../src/poignees/bloc-atomique";

/*
 * Le déplacement pur d'un bloc atomique : aucun DOM, aucun CodeMirror — le document est un `Text`
 * (il expose exactement ce que `DocumentLignes` demande), le bloc est sa plage de lignes. Les tests
 * vérifient le texte résultat (jamais seulement les offsets) : le déplacement ne perd rien — pas de
 * saut de ligne dupliqué, la ligne vide associée accompagne le bloc, les voisins restent intacts.
 */

/** Document `Text` de CodeMirror, comme celui d'un vrai éditeur. */
function doc(texte: string): Text {
	return Text.of(texte.split("\n"));
}

/** Bloc de premier niveau couvrant les lignes `debut` à `fin` (1-based, incluses). */
function bloc(document: Text, debut: number, fin = debut): BlocAtomique {
	return { de: document.line(debut).from, à: document.line(fin).to, ligneDebut: debut, ligneFin: fin };
}

describe("deplacerBloc — fence multi-lignes déplacée entière", () => {
	it("la fence va au-dessus du premier bloc, ses trois lignes la suivent, les voisins restent intacts", () => {
		const document = doc("Avant\n\n```js\nx\n```\n\nAprès");
		expect(deplacerBloc(document, bloc(document, 3, 5), 1)).toBe("```js\nx\n```\n\nAvant\n\nAprès");
	});

	it("la fence va en fin de document, sans blanc final superflu", () => {
		const document = doc("Avant\n\n```js\nx\n```\n\nAprès");
		expect(deplacerBloc(document, bloc(document, 3, 5), 8)).toBe("Avant\n\nAprès\n\n```js\nx\n```");
	});
});

describe("deplacerBloc — tableau déplacé entier", () => {
	it("les trois lignes du tableau vont en fin de document", () => {
		const document = doc("Avant\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nAprès");
		expect(deplacerBloc(document, bloc(document, 3, 5), 8)).toBe("Avant\n\nAprès\n\n| a | b |\n|---|---|\n| 1 | 2 |");
	});
});

describe("deplacerBloc — bloc rendu par un widget (plage = lignes de la fence)", () => {
	it("la fence ```button est déplacée entière, aucune ligne intérieure ne reste derrière", () => {
		const document = doc("```button\nlabel: Go\n```\nAprès");
		expect(deplacerBloc(document, bloc(document, 1, 3), 5)).toBe("Après\n```button\nlabel: Go\n```");
	});
});

describe("deplacerBloc — vers sa place", () => {
	it("déposer un bloc avant lui-même laisse le document identique et évite la transaction", () => {
		const document = doc("A\n\nB\n\nC");
		expect(deplacerBloc(document, bloc(document, 3), 3)).toBe("A\n\nB\n\nC");
		expect(planDeplacement(document, bloc(document, 3), 3)).toBeNull();
	});

	it("déposer dans la moitié basse de sa propre plage (sa ligne vide suivie) est aussi un no-op", () => {
		const document = doc("A\n\nB\n\nC");
		expect(deplacerBloc(document, bloc(document, 3), 4)).toBe("A\n\nB\n\nC");
		expect(planDeplacement(document, bloc(document, 3), 4)).toBeNull();
	});

	it("déposer après le dernier bloc, quand on est le dernier, ne change rien", () => {
		const document = doc("A\n\nB\n\nC");
		expect(planDeplacement(document, bloc(document, 5), 6)).toBeNull();
	});

	it("un document d'un seul bloc ne peut pas se déplacer", () => {
		const document = doc("Solo");
		expect(planDeplacement(document, bloc(document, 1), 1)).toBeNull();
		expect(planDeplacement(document, bloc(document, 1), 2)).toBeNull();
	});
});

describe("deplacerBloc — au-dessus et en-dessous d'un titre", () => {
	const document = doc("Para\n\n# Titre\n\nSuite");

	it("le paragraphe passe sous le titre, la séparation suit", () => {
		expect(deplacerBloc(document, bloc(document, 1), 4)).toBe("# Titre\n\nPara\n\nSuite");
	});

	it("le paragraphe passe sous le titre et au-dessus de la suite", () => {
		expect(deplacerBloc(document, bloc(document, 1), 5)).toBe("# Titre\n\nPara\n\nSuite");
	});
});

describe("deplacerBloc — document sans saut de ligne final", () => {
	it("déplacer le premier bloc en fin de document n'ajoute pas de saut final", () => {
		const document = doc("A\nB");
		expect(deplacerBloc(document, bloc(document, 1), 3)).toBe("B\nA");
	});

	it("la ligne vide associée est restituée à la destination, sans la doubler", () => {
		const document = doc("A\n\nB");
		expect(deplacerBloc(document, bloc(document, 1), 4)).toBe("B\n\nA");
	});

	it("déplacer un bloc au-dessus d'un autre sans ligne vide n'en invente pas", () => {
		const document = doc("A\nB");
		expect(deplacerBloc(document, bloc(document, 2), 1)).toBe("B\nA");
	});
});

describe("deplacerBloc — la ligne vide associée accompagne le bloc", () => {
	it("bloc suivi d'une ligne vide : elle part avec lui et le sépare à la destination", () => {
		const document = doc("A\n\nB\n\nC");
		expect(deplacerBloc(document, bloc(document, 3), 1)).toBe("B\n\nA\n\nC");
	});

	it("bloc précédé d'une ligne vide (dernier bloc) : elle part avec lui", () => {
		const document = doc("A\n\nB\n\nC");
		expect(deplacerBloc(document, bloc(document, 5), 3)).toBe("A\n\nC\n\nB");
	});

	it("un document terminé par un saut garde sa structure de lignes", () => {
		const document = doc("A\n\nB\n");
		expect(deplacerBloc(document, bloc(document, 1), 4)).toBe("B\n\nA\n");
	});

	it("deux blocs consécutifs échangés restent consécutifs", () => {
		const document = doc("A\nB");
		expect(deplacerBloc(document, bloc(document, 1), 3)).toBe("B\nA");
	});
});

describe("deplacerBloc — bords du document", () => {
	it("premier bloc vers la fin", () => {
		const document = doc("A\n\nB\n\nC");
		expect(deplacerBloc(document, bloc(document, 1), 6)).toBe("B\n\nC\n\nA");
	});

	it("dernier bloc vers le début", () => {
		const document = doc("A\n\nB\n\nC");
		expect(deplacerBloc(document, bloc(document, 5), 1)).toBe("C\n\nA\n\nB");
	});

	it("le caret atterrit au début du bloc déplacé dans le document résultat", () => {
		const document = doc("A\n\nB\n\nC");
		const plan = planDeplacement(document, bloc(document, 3), 6);
		expect(plan).not.toBeNull();
		// « A\n\nC\n\nB » : B commence à la position 6.
		expect(plan!.caret).toBe(6);
		const plan2 = planDeplacement(document, bloc(document, 3), 1);
		expect(plan2!.caret).toBe(0);
	});

	it("une cible hors du document est un no-op", () => {
		const document = doc("A\n\nB");
		expect(planDeplacement(document, bloc(document, 1), 0)).toBeNull();
		expect(planDeplacement(document, bloc(document, 1), -3)).toBeNull();
		expect(planDeplacement(document, bloc(document, 1), 5)).toBeNull();
	});

	it("un bloc hors du document est un no-op", () => {
		const document = doc("A");
		const horsDuDocument: BlocAtomique = { de: 0, à: 5, ligneDebut: 1, ligneFin: 9 };
		expect(planDeplacement(document, horsDuDocument, 1)).toBeNull();
	});
});

describe("deplacerBloc — le saut final du document survit à tout déplacement", () => {
	it("déposer le dernier bloc dans la moitié basse de sa propre plage est un no-op (saut final intact)", () => {
		// « A\n\nB\n » : la ligne vide terminale est le saut final du document, pas un blanc
		// disponible — le retirer pour l'accompagner puis ne pas le restituer rognait le texte.
		const document = doc("A\n\nB\n");
		expect(deplacerBloc(document, bloc(document, 3), 4)).toBe("A\n\nB\n");
		expect(planDeplacement(document, bloc(document, 3), 4)).toBeNull();
	});

	it("déposer le dernier bloc après tout (fin du document) est aussi un no-op", () => {
		const document = doc("A\n\nB\n");
		expect(planDeplacement(document, bloc(document, 3), 5)).toBeNull();
	});

	it("déplacer vraiment le dernier bloc vers le haut garde le saut final", () => {
		const document = doc("A\n\nB\n\nC\n");
		expect(deplacerBloc(document, bloc(document, 5), 1)).toBe("C\n\nA\n\nB\n");
	});

	it("déplacer un bloc du milieu en fin de document garde le saut final", () => {
		const document = doc("A\n\nB\n\nC\n");
		expect(deplacerBloc(document, bloc(document, 3), 7)).toBe("A\n\nC\n\nB\n");
	});

	it("déplacer le premier bloc en fin de document (après le saut) garde le saut final", () => {
		const document = doc("A\n\nB\n");
		expect(deplacerBloc(document, bloc(document, 1), 5)).toBe("B\n\nA\n");
	});

	it("un document sans saut final garde son comportement : pas de saut inventé, no-op intact", () => {
		const document = doc("A\n\nB");
		expect(planDeplacement(document, bloc(document, 3), 4)).toBeNull();
		expect(deplacerBloc(document, bloc(document, 3), 4)).toBe("A\n\nB");
	});
});

describe("deplacerBloc — table des déplacements courants", () => {
	const CAS: readonly { nom: string; texte: string; debut: number; fin: number; cible: number; attendu: string }[] = [
		{ nom: "paragraphe du milieu vers le haut", texte: "A\n\nB\n\nC", debut: 3, fin: 3, cible: 1, attendu: "B\n\nA\n\nC" },
		{ nom: "paragraphe du milieu vers le bas", texte: "A\n\nB\n\nC", debut: 3, fin: 3, cible: 6, attendu: "A\n\nC\n\nB" },
		{ nom: "callout vers le haut", texte: "Avant\n\n> [!note] Titre\n> corps\n\nAprès", debut: 3, fin: 4, cible: 1, attendu: "> [!note] Titre\n> corps\n\nAvant\n\nAprès" },
		{ nom: "callout vers le bas", texte: "Avant\n\n> [!note] Titre\n> corps\n\nAprès", debut: 3, fin: 4, cible: 7, attendu: "Avant\n\nAprès\n\n> [!note] Titre\n> corps" },
		{ nom: "liste entière vers le haut", texte: "Avant\n\n- un\n- deux\n\nAprès", debut: 3, fin: 4, cible: 1, attendu: "- un\n- deux\n\nAvant\n\nAprès" },
		{ nom: "titre vers la fin", texte: "# Titre\n\nCorps", debut: 1, fin: 1, cible: 4, attendu: "Corps\n\n# Titre" },
	];

	for (const cas of CAS) {
		it(`table — ${cas.nom}`, () => {
			const document = doc(cas.texte);
			expect(deplacerBloc(document, bloc(document, cas.debut, cas.fin), cas.cible), cas.nom).toBe(cas.attendu);
		});
	}
});

describe("calculerCible — l'insertion se lit sur les plages de lignes des blocs", () => {
	// Trois blocs pavés de haut en bas : A (lignes 1), B (lignes 3-5, multi-lignes), C (ligne 7).
	const BLOCS: readonly BlocMesuré[] = [
		{ ligneDebut: 1, ligneFin: 1, haut: 0, bas: 100 },
		{ ligneDebut: 3, ligneFin: 5, haut: 100, bas: 200 },
		{ ligneDebut: 7, ligneFin: 7, haut: 200, bas: 300 },
	];

	it.each([
		["au-dessus de tout : avant le premier bloc", -20, 1],
		["bord haut du premier bloc : avant lui", 0, 1],
		["moitié haute du premier bloc : avant lui", 49, 1],
		["moitié exacte : après lui", 50, 2],
		["moitié basse du premier bloc : après lui", 80, 2],
		["moitié haute du bloc multi-lignes : avant lui, bloc entier", 120, 3],
		["moitié basse du bloc multi-lignes : après lui, bloc entier", 160, 6],
		["moitié exacte du dernier bloc : après lui (fin)", 250, 8],
		["au-dessous de tout : fin du document", 400, 8],
		["dans la plage du dernier bloc : avant lui", 205, 7],
	])("table — %s", (_nom, y, attendu) => {
		expect(calculerCible(y, BLOCS)).toBe(attendu);
	});

	it("des mesures en désordre sont triées par bord supérieur", () => {
		const enDésordre: readonly BlocMesuré[] = [BLOCS[2]!, BLOCS[0]!, BLOCS[1]!];
		expect(calculerCible(120, enDésordre)).toBe(3);
	});

	it("aucun bloc mesuré : pas de cible", () => {
		expect(calculerCible(50, [])).toBeNull();
	});
});
