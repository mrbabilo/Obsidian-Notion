import { Compartment, EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { construireCatalogue } from "../../src/slash/catalogue";
import { CHAMP_MENU, creerExtensionMenuSlash, FERMER_MENU, SELECTIONNER_ITEM } from "../../src/slash/extension";
import { filtrerItems } from "../../src/slash/filtre";
import { CLASSES, etatObsidian, ligne, type LigneSpec } from "../arbre/arbre-obsidian";
import { etatAvecMenu, menu, placerCaret, retaper, retourArriere, selectionner, taper } from "./outils-menu";

/*
 * État du menu slash dans un `EditorState` réel (sans vue ni DOM) : ouverture, refus, filtrage,
 * fermetures, sélection. Les classes d'arbre exactes viennent de `etatObsidian` ; les scénarios où l'on
 * tape utilisent l'arbre « vivant » (classé depuis le texte à chaque analyse).
 */

const catalogue = construireCatalogue();
const ids = (filtre: string): string[] => filtrerItems(catalogue, filtre).visibles.map((item) => item.id);
const cochés = (etat: EditorState): string[] | undefined => menu(etat)?.items.filter((item) => item.coche).map((item) => item.id);

/** État sur un document (arbre vivant), le caret en fin de document. */
const sur = (doc: string): EditorState => placerCaret(etatAvecMenu(doc), doc.length);

/** État aux classes épinglées, le déclencheur « retapé » à la ligne et la colonne données (1-based pour la ligne). */
function retaperDans(lignes: readonly LigneSpec[], numero: number, colonne: number): EditorState {
	const etat = etatAvecMenu(lignes);
	return retaper(etat, etat.doc.line(numero).from + colonne);
}

/** Attributs ARIA que l'extension pose sur l'élément d'édition (le langage fournit la seule autre source, `data-language`). */
function attributions(etat: EditorState): Readonly<Record<string, string>> {
	const fixes = etat
		.facet(EditorView.contentAttributes)
		.filter((source): source is Readonly<Record<string, string>> => typeof source === "object" && !("data-language" in source));
	expect(fixes).toHaveLength(1);
	return fixes[0]!;
}

describe("ouverture — le déclencheur saisi dans un bloc de texte", () => {
	it("dans un paragraphe, après du texte : menu ancré sur le déclencheur, tout le catalogue, premier item sélectionné", () => {
		const etat = taper(sur("Bonjour "), "/");
		expect(menu(etat)).toMatchObject({ declencheur: "/", de: 8, saisie: "", selection: 0, courant: "paragraphe" });
		expect(menu(etat)?.items.map((item) => item.id)).toEqual(catalogue.map((item) => item.id));
		expect(cochés(etat)).toEqual(["texte"]);
		expect(menu(etat)?.id).toMatch(/^nf-slash-\d+$/);
	});

	it("éditeur vide, ligne vide d'une note, début d'une ligne", () => {
		expect(menu(taper(etatAvecMenu(""), "/"))).toMatchObject({ de: 0, saisie: "", courant: "paragraphe" });
		const vide = "Titre\n\nSuite\n\n";
		expect(menu(taper(sur(vide), "/"))).toMatchObject({ de: vide.length, courant: "paragraphe" });
		expect(menu(taper(placerCaret(etatAvecMenu("abc"), 0), "/"))).toMatchObject({ de: 0, courant: "paragraphe" });
	});

	it("coche le type courant de la ligne : titre, liste, tâche, numérotée, citation, encadré, menu dépliant", () => {
		const cas: readonly [string, string][] = [
			["## Titre ", "h2"],
			["- puce ", "puces"],
			["- [ ] tâche ", "todo"],
			["1. rang ", "numerotee"],
			["> citation ", "citation"],
			["> [!note] Titre ", "callout"],
			["> [!tip]- Replié ", "toggle"],
		];
		for (const [texte, id] of cas) {
			const etat = taper(sur(texte), "/");
			expect(cochés(etat), texte).toEqual([id]);
			expect(menu(etat)?.courant, texte).toBe(catalogue.find((item) => item.id === id)?.type);
		}
	});

	it("dans un callout (en-tête ou corps) : le bloc courant est l'encadré ; une ligne de continuation de liste n'a pas de type", () => {
		expect(cochés(taper(sur("> [!note] Titre\n> corps "), "/"))).toEqual(["callout"]);
		const liste = menu(taper(sur("- item\n  suite d'item "), "/"));
		expect(liste).not.toBeNull();
		expect(liste?.courant).toBeNull();
		expect(liste?.items.some((item) => item.coche)).toBe(false);
	});

	it("un titre de niveau 4 ouvre le menu sans cocher rien", () => {
		const etat = taper(sur("#### Petit "), "/");
		expect(menu(etat)).not.toBeNull();
		expect(menu(etat)?.courant).toBeNull();
		expect(menu(etat)?.items.some((item) => item.coche)).toBe(false);
	});

	it("deux menus ne partagent pas leur identifiant", () => {
		expect(menu(taper(sur("a "), "/"))?.id).not.toBe(menu(taper(sur("b "), "/"))?.id);
	});

	it("rien ne s'ouvre sans frappe du déclencheur : chargement, déplacement du caret, autre saisie", () => {
		expect(menu(etatAvecMenu("abc/def"))).toBeNull();
		expect(menu(placerCaret(etatAvecMenu("abc/def"), 4))).toBeNull();
		expect(menu(taper(sur("abc "), "x"))).toBeNull();
	});
});

describe("ouverture — whitelist : refusée hors des blocs de texte", () => {
	it("fence (ouverture, contenu, vide, dans un callout), bloc stylé, tableau, formule, séparateur, frontmatter, code indenté, classe inconnue, code en ligne", () => {
		const refus: readonly (readonly [string, readonly LigneSpec[], number, number])[] = [
			["fence, ligne d'ouverture", [ligne("```js/", CLASSES.fenceOuverture)], 1, 5],
			["fence, contenu", [ligne("```js", CLASSES.fenceOuverture), ligne("let a;/", CLASSES.fenceContenu)], 2, 7],
			["fence non fermée, sur sa ligne vide", [ligne("```", CLASSES.fenceOuverture), ligne("/", CLASSES.fenceContenu)], 2, 1],
			["fence dans un callout", [ligne("> [!note]", CLASSES.callout), ligne("> ```/", [...CLASSES.citation, ...CLASSES.fenceOuverture])], 2, 5],
			["bloc stylé ```button", [ligne("```button", CLASSES.fenceOuverture), ligne("label: Go/", CLASSES.fenceContenu)], 2, 10],
			["tableau", [ligne("| a | b |/|", CLASSES.tableau)], 1, 10],
			["formule", [ligne("$$/", CLASSES.math)], 1, 3],
			["séparateur", [ligne("---/", CLASSES.separateur)], 1, 4],
			["frontmatter", [ligne("---"), ligne("titre: x/"), ligne("---"), ligne("corps")], 2, 9],
			["code indenté (jeton seul)", [ligne("    let x = 1/", undefined, [{ de: 4, a: 13, classes: ["hmd-indented-code"] }])], 1, 14],
			["classe de ligne inconnue", [ligne("texte/", ["HyperMD-nouveau-venu"])], 1, 6],
			["code en ligne collé juste après le curseur", [ligne("abc /def", undefined, [{ de: 5, a: 8, classes: ["inline-code"] }])], 1, 5],
		];
		for (const [nom, lignes, numero, colonne] of refus) {
			expect(menu(retaperDans(lignes, numero, colonne)), nom).toBeNull();
		}
	});

	it("défense en profondeur : si l'arbre ne signale rien, une fence reste refusée par le texte", () => {
		const etat = etatAvecMenu([ligne("```js"), ligne("x/")]);
		expect(menu(retaper(etat, etat.doc.line(2).to))).toBeNull();
	});

	it("accepté sur arbre épinglé : paragraphe, corps de callout, item, citation, titre, ligne vide", () => {
		const acceptes: readonly (readonly [string, readonly LigneSpec[], number, number, string | null])[] = [
			["paragraphe", [ligne("Bonjour /")], 1, 8, "paragraphe"],
			["corps de callout", [ligne("> [!note] T", CLASSES.callout), ligne("> corps /", CLASSES.citation)], 2, 8, "callout"],
			["item de liste", [ligne("- item /", CLASSES.puce)], 1, 7, "puces"],
			["citation", [ligne("> texte /", CLASSES.citation)], 1, 8, "citation"],
			["titre", [ligne("## T /", CLASSES.titre(2))], 1, 5, "titre2"],
			["ligne vide", [ligne("abc"), ligne("/"), ligne("def")], 2, 1, "paragraphe"],
		];
		for (const [nom, lignes, numero, colonne, courant] of acceptes) {
			expect(menu(retaperDans(lignes, numero, colonne)), nom).toMatchObject({ saisie: "", courant });
		}
	});
});

describe("ouverture — frappes qui n'en sont pas une", () => {
	it("annuler ou rétablir (undo, redo) qui ramène le déclencheur ne rouvre pas le menu", () => {
		for (const evenement of ["undo", "redo"]) {
			const etat = sur("abc ").update({ changes: { from: 4, insert: "/" }, selection: { anchor: 5 }, userEvent: evenement }).state;
			expect(menu(etat), evenement).toBeNull();
		}
	});

	it("le déclencheur inséré ailleurs qu'avant le caret, ou une suppression qui le laisse avant le caret", () => {
		// Inséré en début de document pendant que le caret est ailleurs.
		expect(menu(sur("abc ").update({ changes: { from: 0, insert: "/" } }).state)).toBeNull();
		// « a/bc| » : effacer « c » laisse le « / » juste avant le caret, sans l'avoir tapé.
		expect(menu(sur("a/bc").update({ changes: { from: 2, to: 3 }, userEvent: "input.delete" }).state)).toBeNull();
	});

	it("le déclencheur inséré par un collage, un dépôt ou une complétion ne rouvre pas le menu : seule une frappe ouvre", () => {
		// Le « / » collé tel quel juste avant le caret ressemble à une frappe (même position, même caret) :
		// seule la nature de l'événement les distingue. Règle : `input.type` (la frappe, y compris IME), rien d'autre.
		const insere = (texte: string, evenement: string): EditorState =>
			sur("abc ").update({ changes: { from: 4, insert: texte }, selection: { anchor: 4 + texte.length }, userEvent: evenement }).state;
		for (const evenement of ["input.paste", "input.drop", "input.complete", "input.replace", "delete.backward"]) {
			expect(menu(insere("/", evenement)), evenement).toBeNull();
		}
		// Collé avec du texte autour : encore moins une frappe du déclencheur seul.
		expect(menu(insere("/x", "input.paste"))).toBeNull();
		expect(menu(insere("a/", "input.paste"))).toBeNull();
		// Et une frappe reste une frappe : même position, même caret, le menu s'ouvre.
		expect(menu(insere("/", "input.type"))).toMatchObject({ de: 4 });
	});

	it("plusieurs curseurs, ou une sélection qui reste vide de caret : pas d'ouverture", () => {
		const plusieursCurseurs = EditorState.allowMultipleSelections.of(true);
		const deux = etatAvecMenu("ab\ncd", {}, plusieursCurseurs).update({
			changes: [{ from: 2, insert: "/" }, { from: 5, insert: "/" }],
			selection: EditorSelection.create([EditorSelection.cursor(3), EditorSelection.cursor(7)], 1),
			userEvent: "input.type",
		}).state;
		expect(deux.selection.ranges).toHaveLength(2);
		expect(menu(deux)).toBeNull();
		// Frappe qui remplace une sélection mais laisse une sélection non vide.
		const selection = etatAvecMenu("abcd").update({ changes: { from: 2, to: 4, insert: "/" }, selection: { anchor: 0, head: 3 }, userEvent: "input.type" }).state;
		expect(selection.selection.main.empty).toBe(false);
		expect(menu(selection)).toBeNull();
	});

	it("une frappe qui écrase une sélection ouvre le menu (le caret est bien après le déclencheur)", () => {
		const etat = etatAvecMenu("abcd").update({ changes: { from: 2, to: 4, insert: "/" }, selection: { anchor: 3 }, userEvent: "input.type" }).state;
		expect(menu(etat)).toMatchObject({ de: 2 });
	});

	it("le déclencheur est celui du réglage", () => {
		const etat = placerCaret(etatAvecMenu("abc ", { declencheur: "!" }), 4);
		expect(menu(taper(etat, "/"))).toBeNull();
		expect(menu(taper(etat, "!"))).toMatchObject({ declencheur: "!", de: 4, saisie: "" });
		expect(menu(taper(etat, "!h2"))).toMatchObject({ saisie: "h2" });
	});
});

describe("filtrage — à chaque frappe", () => {
	it("« eti » → étiquette ; « titre » → les trois titres, par score ; la sélection revient au premier", () => {
		const eti = menu(taper(sur("Bonjour "), "/eti"));
		expect(eti).toMatchObject({ saisie: "eti", selection: 0 });
		// L'étiquette d'abord (début du libellé), devant « petit titre ».
		expect(eti?.items.map((item) => item.id)).toEqual(ids("eti"));
		expect(eti?.items[0]?.id).toBe("label");
		const titre = menu(taper(sur("Bonjour "), "/titre"));
		expect(titre?.items.map((item) => item.id)).toEqual(["h1", "h2", "h3"]);
	});

	it("retour arrière dans la saisie raffine en arrière ; effacer toute la saisie rend tout le catalogue", () => {
		const etat = retourArriere(taper(sur("Bonjour "), "/etiq"), 2);
		expect(menu(etat)).toMatchObject({ saisie: "et" });
		const tout = retourArriere(etat, 2);
		expect(menu(tout)).toMatchObject({ saisie: "", selection: 0 });
		expect(menu(tout)?.items).toHaveLength(catalogue.length);
	});

	it("la coche et les sous-libellés suivent la ligne, même filtrés", () => {
		const etat = taper(sur("## Titre "), "/t");
		expect(cochés(etat)).toEqual(["h2"]);
		const items = menu(etat)?.items ?? [];
		expect(items.length).toBeGreaterThan(0);
		for (const item of items) expect(item.sousLibelle, item.id).toBe(item.categorieTransformer ?? item.groupe);
	});

	it("tolérance : deux frappes sans résultat laissent le menu ouvert (sans sélection), la troisième le ferme", () => {
		expect(ids("zz")).toEqual([]);
		const deux = menu(taper(sur("abc "), "/zz"));
		expect(deux).toMatchObject({ saisie: "zz", items: [], selection: -1 });
		expect(menu(taper(sur("abc "), "/zzz"))).toBeNull();
		expect(menu(taper(sur("abc "), "/q"))).not.toBeNull();
		expect(menu(taper(sur("abc "), "/qz"))).not.toBeNull();
		expect(menu(taper(sur("abc "), "/qzx"))).not.toBeNull();
		expect(menu(taper(sur("abc "), "/qzxw"))).toBeNull();
	});

	it("une transaction sans changement de saisie ne consomme pas la tolérance", () => {
		const etat = taper(sur("abc "), "/zz");
		expect(menu(etat.update({ effects: SELECTIONNER_ITEM.of(0) }).state)).not.toBeNull();
		expect(menu(etat.update({ selection: { anchor: etat.selection.main.head }, scrollIntoView: true }).state)).not.toBeNull();
	});

	it("un résultat remet la tolérance à zéro", () => {
		let etat = taper(sur("abc "), "/qz");
		etat = taper(etat, "x");
		expect(menu(etat)).not.toBeNull();
		expect(menu(taper(etat, "w"))).toBeNull();
	});
});

describe("fermetures — le menu reste ouvert tant que le caret écrit la saisie", () => {
	const ouvert = (): EditorState => taper(sur("abc "), "/xy");

	it("retour arrière jusqu'au déclencheur : ouvert sans saisie ; déclencheur effacé : fermé", () => {
		expect(menu(retourArriere(ouvert(), 2))).toMatchObject({ saisie: "", selection: 0 });
		expect(menu(retourArriere(ouvert(), 3))).toBeNull();
	});

	it("caret avant le déclencheur, sur une autre ligne, ou après un saut de ligne : fermé", () => {
		expect(menu(placerCaret(ouvert(), 4))).toBeNull();
		// « abc / » ouvert (caret en 5), le caret passe à la ligne suivante.
		expect(menu(placerCaret(sur("abc /\ndef"), 8))).toBeNull();
		expect(menu(sur("abc /\ndef").update({ changes: { from: 5, insert: "\n" }, selection: { anchor: 6 }, userEvent: "input.type" }).state)).toBeNull();
	});

	it("sélection non vide ou plusieurs curseurs : fermé", () => {
		expect(menu(selectionner(ouvert(), 0, 6))).toBeNull();
		const base = placerCaret(etatAvecMenu("abc ", {}, EditorState.allowMultipleSelections.of(true)), 4);
		const plusieurs = taper(base, "/x").update({ selection: EditorSelection.create([EditorSelection.cursor(6), EditorSelection.cursor(0)]) }).state;
		expect(plusieurs.selection.ranges).toHaveLength(2);
		expect(menu(plusieurs)).toBeNull();
	});

	it("déclencheur remplacé : fermé ; texte inséré avant lui sur la ligne : l'ancre suit", () => {
		const etat = ouvert();
		expect(menu(etat.update({ changes: { from: 4, to: 5, insert: "x" }, selection: { anchor: 6 } }).state)).toBeNull();
		expect(menu(etat.update({ changes: { from: 0, insert: "Z" } }).state)).toMatchObject({ de: 5, saisie: "xy" });
	});
});

describe("sélection — effets", () => {
	const ouvert = (): EditorState => taper(sur("abc "), "/");

	it("selectionner déplace la sélection, bornée aux items visibles", () => {
		const etat = ouvert();
		expect(menu(etat.update({ effects: SELECTIONNER_ITEM.of(3) }).state)?.selection).toBe(3);
		expect(menu(etat.update({ effects: SELECTIONNER_ITEM.of(99) }).state)?.selection).toBe(catalogue.length - 1);
		expect(menu(etat.update({ effects: SELECTIONNER_ITEM.of(-2) }).state)?.selection).toBe(0);
	});

	it("l'effet est ignoré menu fermé, et sans item visible la sélection reste à −1", () => {
		const ferme = etatAvecMenu("abc ").update({ effects: SELECTIONNER_ITEM.of(2) }).state;
		expect(menu(ferme)).toBeNull();
		const vide = taper(sur("abc "), "/zz");
		expect(menu(vide.update({ effects: SELECTIONNER_ITEM.of(2) }).state)).toMatchObject({ selection: -1, items: [] });
	});

	it("fermer referme le menu ; rouvrir après fermeture repart d'un menu neuf", () => {
		const ferme = ouvert().update({ effects: FERMER_MENU.of(null) }).state;
		expect(menu(ferme)).toBeNull();
		expect(attributions(ferme)).toEqual({});
		expect(menu(taper(ferme, "x"))).toBeNull();
		// Le déclencheur tapé à nouveau (sur la même ligne) rouvre.
		expect(menu(taper(ferme, "/"))).toMatchObject({ de: 5, saisie: "", selection: 0 });
	});
});

describe("attributs ARIA du champ (combobox)", () => {
	it("menu ouvert : role combobox, étendu, contrôlant la liste, descendant actif = item sélectionné", () => {
		const etat = sur("abc ").update({ changes: { from: 4, insert: "/" }, selection: { anchor: 5 }, userEvent: "input.type" }).state;
		const id = menu(etat)?.id ?? "";
		expect(attributions(etat)).toEqual({
			role: "combobox",
			"aria-expanded": "true",
			"aria-controls": id,
			"aria-activedescendant": `${id}-o0`,
			"aria-autocomplete": "list",
		});
		expect(attributions(etat.update({ effects: SELECTIONNER_ITEM.of(2) }).state)["aria-activedescendant"]).toBe(`${id}-o2`);
		// Sans item visible : plus de descendant actif.
		const vide = attributions(taper(sur("abc "), "/zz"));
		expect(vide["aria-activedescendant"]).toBeUndefined();
		expect(vide["aria-expanded"]).toBe("true");
	});

	it("menu fermé : aucun attribut (l'éditeur reprend son rôle de champ de texte)", () => {
		expect(attributions(etatAvecMenu("abc /def"))).toEqual({});
	});
});

describe("réglages", () => {
	// Comme Obsidian (`workspace.updateOptions`) : l'extension est reconfigurée à travers un compartiment.
	const avecPoint = { declencheur: ".", placeholder: false };

	it("reconfigurer le déclencheur change celui qui ouvre ; un menu ouvert garde le sien", () => {
		const compartiment = new Compartment();
		const etat = placerCaret(etatAvecMenu("abc ", {}, compartiment.of(creerExtensionMenuSlash({ declencheur: "/", placeholder: true }))), 4);
		const reconfigure = etat.update({ effects: compartiment.reconfigure(creerExtensionMenuSlash(avecPoint)) }).state;
		expect(menu(taper(reconfigure, "/"))).toBeNull();
		expect(menu(taper(reconfigure, "."))).toMatchObject({ declencheur: ".", de: 4, saisie: "" });

		const ouvert = taper(etat, "/x");
		const ouvertReconfigure = ouvert.update({ effects: compartiment.reconfigure(creerExtensionMenuSlash(avecPoint)) }).state;
		expect(menu(ouvertReconfigure)).toMatchObject({ declencheur: "/", saisie: "x" });
	});
});
