import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { adapterArbre } from "../../src/arbre/adaptateur";
import {
	blocAutorisé,
	positionAutorisee,
	positionDansFence,
	positionDansFrontmatter,
} from "../../src/slash/whitelist";
import { CLASSES, debutDeLigne, etatObsidian, ligne } from "../arbre/arbre-obsidian";
import { chaine, n } from "../arbre/noeuds";

describe("blocAutorisé — arbres fabriqués", () => {
	it("autorise un paragraphe", () => {
		expect(blocAutorisé(chaine("document", "paragraphe"))).toBe(true);
	});

	it("autorise un titre, une liste, une citation et un callout", () => {
		for (const bloc of ["titre", "liste", "citation", "callout"]) {
			expect(blocAutorisé(chaine("document", bloc)), bloc).toBe(true);
		}
	});

	it("autorise un jeton inline dans un paragraphe (gras, lien…)", () => {
		expect(blocAutorisé(chaine("document", "paragraphe", "inline"))).toBe(true);
	});

	it("refuse un descendant de code block (fence ou indenté : même nom abstrait)", () => {
		expect(blocAutorisé(chaine("document", "code"))).toBe(false);
		expect(blocAutorisé(chaine("document", "code", "inline"))).toBe(false);
		expect(blocAutorisé(chaine("document", "paragraphe", "code"))).toBe(false);
	});

	it("refuse un descendant de tableau", () => {
		expect(blocAutorisé(chaine("document", "tableau"))).toBe(false);
		expect(blocAutorisé(chaine("document", "tableau", "paragraphe", "inline"))).toBe(false);
	});

	it("refuse les formules math et le frontmatter", () => {
		expect(blocAutorisé(chaine("document", "math"))).toBe(false);
		expect(blocAutorisé(chaine("document", "frontmatter"))).toBe(false);
	});

	it("refuse un séparateur (---)", () => {
		expect(blocAutorisé(chaine("document", "separateur"))).toBe(false);
	});

	it("AUTORISE un descendant de callout (le callout est un conteneur de texte)", () => {
		expect(blocAutorisé(chaine("document", "callout", "paragraphe"))).toBe(true);
		expect(blocAutorisé(chaine("document", "callout", "paragraphe", "inline"))).toBe(true);
	});

	it("autorise un descendant de liste, et un callout dans une liste", () => {
		expect(blocAutorisé(chaine("document", "liste", "paragraphe"))).toBe(true);
		expect(blocAutorisé(chaine("document", "liste", "callout", "paragraphe"))).toBe(true);
	});

	it("refuse un code dans un callout, dans une liste ou dans une citation (récursif)", () => {
		expect(blocAutorisé(chaine("document", "callout", "code"))).toBe(false);
		expect(blocAutorisé(chaine("document", "liste", "callout", "code"))).toBe(false);
		expect(blocAutorisé(chaine("document", "citation", "code"))).toBe(false);
	});

	it("refuse un nœud inconnu, quelle qu'en soit la place", () => {
		expect(blocAutorisé(chaine("document", "inconnu"))).toBe(false);
		expect(blocAutorisé(chaine("document", "callout", "inconnu"))).toBe(false);
		expect(blocAutorisé(chaine("document", "paragraphe", "nom-jamais-vu"))).toBe(false);
		expect(blocAutorisé(chaine("nom-jamais-vu"))).toBe(false);
	});

	it("refuse une chaîne sans aucun bloc de texte reconnu (document seul)", () => {
		expect(blocAutorisé(chaine("document"))).toBe(false);
	});

	it("refuse dès qu'une branche de l'arbre est interdite (arbre non réduit à une chaîne)", () => {
		const arbre = n("document", n("paragraphe"), n("code"));
		expect(blocAutorisé(arbre)).toBe(false);
	});

	it("supporte une chaîne très profonde sans dépasser la pile", () => {
		let courant = n("paragraphe");
		for (let i = 0; i < 50_000; i++) courant = n("callout", courant);
		expect(blocAutorisé(n("document", courant))).toBe(true);
	});
});

describe("positionDansFence — contrôle textuel indépendant de l'arbre", () => {
	const doc = "avant\n\n```js\nconst a = 1;\n\nsuite\n```\n\naprès\n";
	const au = (sous: string, decalage = 0): number => doc.indexOf(sous) + decalage;

	it("vrai à l'intérieur d'une fence (ouverture, contenu, ligne vide, fermeture)", () => {
		expect(positionDansFence(doc, au("```js", 2))).toBe(true);
		expect(positionDansFence(doc, au("const", 3))).toBe(true);
		expect(positionDansFence(doc, au("const a = 1;\n") + "const a = 1;\n".length)).toBe(true); // ligne vide
		expect(positionDansFence(doc, au("suite", 2))).toBe(true);
		expect(positionDansFence(doc, doc.lastIndexOf("```") + 3)).toBe(true);
	});

	it("faux avant et après la fence", () => {
		expect(positionDansFence(doc, 2)).toBe(false);
		expect(positionDansFence(doc, au("après", 2))).toBe(false);
	});

	it("couvre les fences sans langage, en ~~~, dans un callout et non fermées", () => {
		expect(positionDansFence("```\nx\n```", 5)).toBe(true);
		expect(positionDansFence("~~~\nx\n~~~", 5)).toBe(true);
		const callout = "> [!note]\n> ```py\n> x = 1\n> ```\n";
		expect(positionDansFence(callout, callout.indexOf("x = 1") + 2)).toBe(true);
		const ouverte = "texte\n\n```\nnon fermée\n/";
		expect(positionDansFence(ouverte, ouverte.length)).toBe(true);
	});

	it("couvre aussi les blocs stylés (```button) : leur source n'est pas du texte libre", () => {
		const bouton = "```button\nlabel: Go\n```";
		expect(positionDansFence(bouton, 14)).toBe(true);
	});

	it("faux dans un document sans fence, vide, ou pour une position invalide", () => {
		expect(positionDansFence("simple texte", 3)).toBe(false);
		expect(positionDansFence("", 0)).toBe(false);
		expect(positionDansFence(doc, Number.NaN)).toBe(false);
	});
});

describe("positionDansFrontmatter", () => {
	const doc = "---\ntitre: x\ntags: [a]\n---\ncorps\n";

	it("vrai dans le frontmatter fermé (bornes comprises), faux après", () => {
		expect(positionDansFrontmatter(doc, 0)).toBe(true);
		expect(positionDansFrontmatter(doc, 8)).toBe(true);
		expect(positionDansFrontmatter(doc, doc.indexOf("\n---\n") + 4)).toBe(true);
		expect(positionDansFrontmatter(doc, doc.indexOf("corps") + 2)).toBe(false);
	});

	it("gère CRLF", () => {
		const crlf = "---\r\ntitre: x\r\n---\r\ncorps";
		expect(positionDansFrontmatter(crlf, 7)).toBe(true);
		expect(positionDansFrontmatter(crlf, crlf.indexOf("corps") + 1)).toBe(false);
	});

	it("faux sans frontmatter, ou si le frontmatter n'est pas fermé, ou s'il ne commence pas en ligne 1", () => {
		expect(positionDansFrontmatter("corps\n---\nx\n---\n", 8)).toBe(false);
		expect(positionDansFrontmatter("---\ntitre: x\ncorps", 6)).toBe(false);
		expect(positionDansFrontmatter("", 0)).toBe(false);
		expect(positionDansFrontmatter("\n---\na: 1\n---\n", 7)).toBe(false);
	});
});

describe("chaîne complète : adaptateur + whitelist + contrôle textuel (arbre fabriqué à la Obsidian)", () => {
	it("paragraphe ✓ ; ligne de fence ✗ ; ligne vide d'une fence ✗ ; callout ✓ ; callout contenant du code ✗", () => {
		const etat = etatObsidian([
			ligne("Un paragraphe"),
			ligne("```js", CLASSES.fenceOuverture),
			ligne("let a;", CLASSES.fenceContenu),
			ligne("", CLASSES.fenceContenu),
			ligne("```", CLASSES.fenceFermeture),
			ligne("> [!note] T", CLASSES.callout),
			ligne("> corps", CLASSES.citation),
			ligne("> ```js", [...CLASSES.citation, ...CLASSES.fenceOuverture]),
			ligne("> x", [...CLASSES.citation, ...CLASSES.fenceContenu]),
			ligne("> ```", [...CLASSES.citation, ...CLASSES.fenceFermeture]),
		]);
		const arbre = adapterArbre(etat);
		const doc = etat.doc.toString();
		const autorise = (n: number, dec: number): boolean => {
			const pos = debutDeLigne(etat, n) + dec;
			return positionAutorisee(arbre(pos), doc, pos);
		};
		expect(autorise(0, 4)).toBe(true);
		expect(autorise(1, 3)).toBe(false);
		expect(autorise(2, 3)).toBe(false);
		expect(autorise(3, 0)).toBe(false);
		expect(autorise(4, 3)).toBe(false);
		expect(autorise(5, 4)).toBe(true);
		expect(autorise(6, 4)).toBe(true);
		expect(autorise(8, 3)).toBe(false);
	});

	it("défense en profondeur : si les noms de l'arbre dérivent, un code block reste refusé (texte)", () => {
		// L'arbre ne signale rien (aucun nœud de ligne) : l'adaptateur répond « paragraphe » …
		const etat = etatObsidian([ligne("```js"), ligne("let a;"), ligne("```")]);
		const pos = debutDeLigne(etat, 1) + 3;
		const noeud = adapterArbre(etat)(pos);
		expect(blocAutorisé(noeud)).toBe(true);
		// … mais le contrôle textuel refuse quand même.
		expect(positionAutorisee(noeud, etat.doc.toString(), pos)).toBe(false);
	});

	it("défense en profondeur : classes de ligne inconnues ou arbre indisponible → refus", () => {
		const derive = etatObsidian([ligne("texte", ["HyperMD-nouveau-venu"])]);
		expect(blocAutorisé(adapterArbre(derive)(2))).toBe(false);
		// Aucun langage fourni : l'arbre n'est jamais analysé.
		const sansArbre = EditorState.create({ doc: "du texte" });
		expect(blocAutorisé(adapterArbre(sansArbre)(3))).toBe(false);
	});

	it("frontmatter : refusé par le texte même si l'arbre ne le signale pas", () => {
		const etat = etatObsidian([ligne("---"), ligne("a: 1"), ligne("---"), ligne("corps")]);
		const doc = etat.doc.toString();
		const pos = debutDeLigne(etat, 1) + 2;
		expect(positionAutorisee(adapterArbre(etat)(pos), doc, pos)).toBe(false);
		const corps = debutDeLigne(etat, 3) + 2;
		expect(positionAutorisee(adapterArbre(etat)(corps), doc, corps)).toBe(true);
	});
});

describe("positionAutorisee — décision finale", () => {
	it("refuse par défaut une position invalide (non entière, négative, hors du document)", () => {
		const paragraphe = chaine("document", "paragraphe");
		for (const pos of [Number.NaN, Number.POSITIVE_INFINITY, -1, 9, 3.5]) {
			expect(positionAutorisee(paragraphe, "du texte", pos), String(pos)).toBe(false);
		}
		// Les bornes du document (0 et longueur) sont des positions valides.
		expect(positionAutorisee(paragraphe, "du texte", 0)).toBe(true);
		expect(positionAutorisee(paragraphe, "du texte", 8)).toBe(true);
	});

	it("un seul refus suffit : la chaîne d'ancêtres, la fence ou le frontmatter", () => {
		expect(positionAutorisee(chaine("document", "code"), "du texte", 2)).toBe(false);
		expect(positionAutorisee(chaine("document", "inconnu"), "du texte", 2)).toBe(false);
		expect(positionAutorisee(chaine("document", "paragraphe"), "```\nx\n```", 4)).toBe(false);
		expect(positionAutorisee(chaine("document", "paragraphe"), "---\na: 1\n---\n", 5)).toBe(false);
	});
});
