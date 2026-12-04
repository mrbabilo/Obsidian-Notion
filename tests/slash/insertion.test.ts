import { describe, expect, it } from "vitest";
import { Text } from "@codemirror/state";
import { construireCatalogue } from "../../src/slash/catalogue";
import {
	decouperLigne,
	ligneTransformee,
	lireMenu,
	MARGE_POPOVER,
	planDExecution,
	positionPopover,
} from "../../src/slash/insertion";
import type { ItemCatalogue, TypeCourant } from "../../src/slash/types";

const catalogue = construireCatalogue();
const item = (id: string): ItemCatalogue => {
	const trouve = catalogue.find((i) => i.id === id);
	if (!trouve) throw new Error(`item absent : ${id}`);
	return trouve;
};

/** Menu ancré sur le `/` unique d'un document ; le caret est en fin de document sauf indication. */
function menuSur(doc: string, caret = doc.length): { menu: { declencheur: string; de: number }; doc: Text; caret: number } {
	const de = doc.indexOf("/");
	if (de === -1) throw new Error("pas de déclencheur dans le document de test");
	return { menu: { declencheur: "/", de }, doc: Text.of(doc.split("\n")), caret };
}

/** Ligne du déclencheur et ligne suivante d'un document (ce que l'extension passe au plan). */
function lignesAutour(doc: Text, de: number): { ligne: { from: number; text: string }; ligneSuivante: string | null } {
	const ligne = doc.lineAt(de);
	return { ligne, ligneSuivante: ligne.number < doc.lines ? doc.line(ligne.number + 1).text : null };
}

describe("decouperLigne — conteneurs · marqueur · reste", () => {
	const cas: readonly [string, string, string, string][] = [
		["Bonjour", "", "", "Bonjour"],
		["", "", "", ""],
		["  indenté", "  ", "", "indenté"],
		["## Mon titre", "", "## ", "Mon titre"],
		["###### Petit", "", "###### ", "Petit"],
		["- item", "", "- ", "item"],
		["* item", "", "* ", "item"],
		["1) item", "", "1) ", "item"],
		["- [ ] Lundi", "", "- [ ] ", "Lundi"],
		["- [x] fait", "", "- [x] ", "fait"],
		["> citation", "", "> ", "citation"],
		["> [!note] Titre", "", "> [!note] ", "Titre"],
		["> [!tip]- Replié", "", "> [!tip]- ", "Replié"],
		["> [!note] - un titre qui commence par un tiret", "", "> [!note] ", "- un titre qui commence par un tiret"],
		["  - item indenté", "  ", "- ", "item indenté"],
		["> - item dans une citation", "> ", "- ", "item dans une citation"],
		["> - [ ] tâche dans une citation", "> ", "- [ ] ", "tâche dans une citation"],
		["> ## Titre dans une citation", "> ", "## ", "Titre dans une citation"],
		["> > citation imbriquée", "> ", "> ", "citation imbriquée"],
		["> > [!note] imbriqué", "> ", "> [!note] ", "imbriqué"],
		["- [!note] dans une liste : pas un encadré", "", "- ", "[!note] dans une liste : pas un encadré"],
		["- ## Titre dans une liste", "- ", "## ", "Titre dans une liste"],
		["- > citation dans une liste", "- ", "> ", "citation dans une liste"],
		// Du texte qui ressemble à un marqueur sans en être un.
		["#tag", "", "", "#tag"],
		["-5 degrés", "", "", "-5 degrés"],
		["1.5 litre", "", "", "1.5 litre"],
		["2023. fut chaud", "", "2023. ", "fut chaud"],
	];

	it("chaque ligne se découpe comme attendu", () => {
		for (const [ligne, conteneurs, marqueur, reste] of cas) {
			expect(decouperLigne(ligne), ligne).toEqual({ conteneurs, marqueur, reste });
			expect(ligneTransformee(ligne, ""), ligne).toBe(conteneurs + reste);
		}
	});

	it("ne lève pas sur une ligne inhabituelle et reste linéaire (imbrications nombreuses)", () => {
		for (const ligne of ["😀\u0000 **#** ", ">", ">>", ">>>…", "> > > > > x", "    ", "\t\t- x", "[!note]"]) {
			expect(() => decouperLigne(ligne)).not.toThrow();
			const d = decouperLigne(ligne);
			expect(d.conteneurs + d.marqueur + d.reste).toBe(ligne);
		}
		const profonde = "> ".repeat(5000) + "x";
		const debut = Date.now();
		expect(decouperLigne(profonde).reste).toBe("x");
		expect(Date.now() - debut).toBeLessThan(1000);
		const espaces = " ".repeat(100_000) + "x";
		const debutEspaces = Date.now();
		expect(decouperLigne(espaces).reste).toBe("x");
		expect(Date.now() - debutEspaces).toBeLessThan(1000);
	});
});

describe("ligneTransformee — « Transformer en »", () => {
	const t = (ligne: string, id: string): string => ligneTransformee(ligne, item(id).prefixeLigne ?? "");

	it("préfixe remplacé : titre → liste, liste → titre, citation → encadré, encadré → citation", () => {
		expect(t("## Mon titre", "puces")).toBe("- Mon titre");
		expect(t("- item", "h2")).toBe("## item");
		expect(t("* item", "h3")).toBe("### item");
		expect(t("1) item", "h1")).toBe("# item");
		expect(t("> citation", "callout")).toBe("> [!note] citation");
		expect(t("> [!note] Titre", "citation")).toBe("> Titre");
		expect(t("> [!note]- Replié", "callout")).toBe("> [!note] Replié");
		expect(t("> [!note] Titre", "toggle")).toBe("> [!note]- Titre");
		expect(t("- [ ] Lundi", "texte")).toBe("Lundi");
		expect(t("- [x] fait", "numerotee")).toBe("1. fait");
		expect(t("## Titre", "texte")).toBe("Titre");
	});

	it("ligne déjà transformée : le résultat est la ligne elle-même (même type, même niveau)", () => {
		expect(t("## Titre", "h2")).toBe("## Titre");
		expect(t("- item", "puces")).toBe("- item");
		expect(t("> [!note] Titre", "callout")).toBe("> [!note] Titre");
		expect(t("Bonjour", "texte")).toBe("Bonjour");
	});

	it("ligne vide : seulement le nouveau préfixe", () => {
		expect(t("", "h2")).toBe("## ");
		expect(t("", "todo")).toBe("- [ ] ");
		expect(t("", "texte")).toBe("");
	});

	it("garde l'indentation et les conteneurs : la ligne reste là où elle était", () => {
		expect(t("  - item indenté", "h2")).toBe("  ## item indenté");
		expect(t("> - item dans une citation", "h2")).toBe("> ## item dans une citation");
		// Le marqueur d'item remplacé, la citation reste autour.
		expect(t("> - item", "citation")).toBe("> item");
		expect(t("> - item", "callout")).toBe("> [!note] item");
		expect(t("> ## Titre", "puces")).toBe("> - Titre");
		// L'en-tête d'encadré emporte sa citation : le corps de l'encadré reste une citation à part.
		expect(t("> [!note] Titre", "puces")).toBe("- Titre");
		expect(t("> > [!note] imbriqué", "citation")).toBe("> > imbriqué");
		expect(t("- ## Titre dans une liste", "puces")).toBe("- Titre dans une liste");
	});

	it("un texte qui n'a pas de marqueur reçoit simplement le préfixe", () => {
		expect(t("#tag", "h2")).toBe("## #tag");
		expect(t("-5 degrés", "h1")).toBe("# -5 degrés");
	});
});

describe("lireMenu — plage à effacer et texte du filtre", () => {
	it("déclencheur en début de ligne, après du texte, éditeur vide", () => {
		expect(lireMenu({ declencheur: "/", de: 0 }, Text.of(["/xyz"]), 4)).toEqual({ saisie: "xyz", plage: { de: 0, à: 4 } });
		const doc = Text.of(["Bonjour ", "et /ti"]);
		expect(lireMenu({ declencheur: "/", de: 12 }, doc, 15)).toEqual({ saisie: "ti", plage: { de: 12, à: 15 } });
		expect(lireMenu({ declencheur: "/", de: 0 }, Text.of(["/"]), 1)).toEqual({ saisie: "", plage: { de: 0, à: 1 } });
		// Le déclencheur revu dans la saisie ne déplace pas l'ancre.
		expect(lireMenu({ declencheur: "/", de: 0 }, Text.of(["/a/b"]), 4)).toEqual({ saisie: "a/b", plage: { de: 0, à: 4 } });
	});

	it("ferme : caret sans curseur unique (sélection, plusieurs plages), caret avant le déclencheur, autre ligne, déclencheur disparu", () => {
		const doc = Text.of(["abc /xyz", "suite"]);
		const menu = { declencheur: "/", de: 4 };
		expect(lireMenu(menu, doc, null)).toBeNull();
		expect(lireMenu(menu, doc, 4)).toBeNull();
		expect(lireMenu(menu, doc, 3)).toBeNull();
		expect(lireMenu(menu, doc, 12)).toBeNull();
		// Le déclencheur a été remplacé par autre chose.
		expect(lireMenu(menu, Text.of(["abc Xxyz", "suite"]), 8)).toBeNull();
	});

	it("ne lève pas sur des positions hors document", () => {
		expect(() => lireMenu({ declencheur: "/", de: 0 }, Text.of(["/x"]), 99)).not.toThrow();
	});
});

describe("planDExecution — ce qu'Entrée écrit dans le document", () => {
	it("type courant : no-op — seul le déclencheur et la saisie sont effacés", () => {
		const { menu, doc, caret } = menuSur("## Bonjour /h2");
		const { ligne, ligneSuivante } = lignesAutour(doc, menu.de);
		expect(planDExecution(item("h2"), "titre2", menu, caret, ligne, ligneSuivante)).toEqual({ de: 11, à: 14, texte: "", caret: 11 });
		// Idem pour un paragraphe sur « Texte ».
		const vide = menuSur("/");
		const autour = lignesAutour(vide.doc, vide.menu.de);
		expect(planDExecution(item("texte"), "paragraphe", vide.menu, vide.caret, autour.ligne, autour.ligneSuivante)).toEqual({ de: 0, à: 1, texte: "", caret: 0 });
	});

	it("item d'insertion : le modèle remplace le déclencheur et la saisie, caret sur `$0`", () => {
		const { menu, doc, caret } = menuSur("/ima");
		const { ligne, ligneSuivante } = lignesAutour(doc, menu.de);
		expect(planDExecution(item("image"), "paragraphe", menu, caret, ligne, ligneSuivante)).toEqual({ de: 0, à: 4, texte: "![[]]", caret: 3 });
		// En milieu de ligne, modèle de bloc : le texte d'avant et d'après restent.
		const milieu = menuSur("Bonjour /carte et suite", "Bonjour /carte".length);
		const autour = lignesAutour(milieu.doc, milieu.menu.de);
		const plan = planDExecution(item("card"), "paragraphe", milieu.menu, milieu.caret, autour.ligne, autour.ligneSuivante);
		expect(plan.de).toBe(8);
		expect(plan.à).toBe("Bonjour /carte".length);
		expect(plan.texte).toBe("\n```card\ntitre: Titre de la carte\n```\n");
		expect(plan.caret).toBe(8 + "\n```card\ntitre: Titre de la carte".length);
	});

	it("item de transformation : la ligne entière est réécrite, le caret suit le texte", () => {
		const { menu, doc, caret } = menuSur("## Bonjour /pu");
		const { ligne, ligneSuivante } = lignesAutour(doc, menu.de);
		expect(planDExecution(item("puces"), "titre2", menu, caret, ligne, ligneSuivante)).toEqual({ de: 0, à: 14, texte: "- Bonjour ", caret: 10 });
		const tache = menuSur("- [ ] Lundi /num");
		const autour = lignesAutour(tache.doc, tache.menu.de);
		expect(planDExecution(item("numerotee"), "todo", tache.menu, tache.caret, autour.ligne, autour.ligneSuivante)).toEqual({
			de: 0,
			à: 16,
			texte: "1. Lundi ",
			caret: 9,
		});
	});

	it("un bloc sans type reconnu (null) se transforme aussi", () => {
		const { menu, doc, caret } = menuSur("Bonjour /h2");
		const { ligne, ligneSuivante } = lignesAutour(doc, menu.de);
		expect(planDExecution(item("h2"), null, menu, caret, ligne, ligneSuivante)).toEqual({ de: 0, à: 11, texte: "## Bonjour ", caret: 11 });
	});

	it("protection setext : transformer en texte nu une ligne suivie de `---` ou `===` ajoute une ligne vide", () => {
		for (const soulignement of ["---", "===", "-- ", "   ----"]) {
			const { menu, doc, caret } = menuSur(`## Titre /t\n${soulignement}`, "## Titre /t".length);
			const { ligne, ligneSuivante } = lignesAutour(doc, menu.de);
			expect(planDExecution(item("texte"), "titre1", menu, caret, ligne, ligneSuivante).texte, soulignement).toBe("Titre \n");
		}
		// Pas de ligne suivante, ou une ligne ordinaire : rien à ajouter.
		const seule = menuSur("## Titre /t");
		const autour = lignesAutour(seule.doc, seule.menu.de);
		expect(planDExecution(item("texte"), "titre1", seule.menu, seule.caret, autour.ligne, autour.ligneSuivante).texte).toBe("Titre ");
		const ordinaire = menuSur("## Titre /t\nsuite");
		const autourOrdinaire = lignesAutour(ordinaire.doc, ordinaire.menu.de);
		expect(planDExecution(item("texte"), "titre1", ordinaire.menu, ordinaire.caret, autourOrdinaire.ligne, autourOrdinaire.ligneSuivante).texte).toBe("Titre ");
	});

	it("les autres cibles sont structurelles : pas de ligne vide ajoutée avant un `---`", () => {
		const { menu, doc, caret } = menuSur("## Titre /pu\n---", "## Titre /pu".length);
		const { ligne, ligneSuivante } = lignesAutour(doc, menu.de);
		for (const id of ["puces", "citation", "callout", "toggle", "todo"]) {
			expect(planDExecution(item(id), "titre2" as TypeCourant, menu, caret, ligne, ligneSuivante).texte, id).not.toContain("\n\n");
		}
		// « Texte » sur un item dans une citation garde la citation : pas de texte nu, pas de ligne vide.
		const itemQuoté = menuSur("> - item /t\n---", "> - item /t".length);
		const autourQuoté = lignesAutour(itemQuoté.doc, itemQuoté.menu.de);
		expect(planDExecution(item("texte"), "puces", itemQuoté.menu, itemQuoté.caret, autourQuoté.ligne, autourQuoté.ligneSuivante).texte).toBe("> item ");
	});

	it("une citation devient du texte nu : même protection setext", () => {
		const quote = menuSur("> Titre /t\n---", "> Titre /t".length);
		const autour = lignesAutour(quote.doc, quote.menu.de);
		expect(planDExecution(item("texte"), "citation", quote.menu, quote.caret, autour.ligne, autour.ligneSuivante).texte).toBe("Titre \n");
	});

	it("une ligne vide ne reçoit que le préfixe, caret en fin de ligne", () => {
		const { menu, doc, caret } = menuSur("/h2");
		const { ligne, ligneSuivante } = lignesAutour(doc, menu.de);
		expect(planDExecution(item("h2"), "paragraphe", menu, caret, ligne, ligneSuivante)).toEqual({ de: 0, à: 3, texte: "## ", caret: 3 });
	});
});

describe("positionPopover — ancrée au caret, dans la fenêtre", () => {
	const ancre = { left: 100, right: 110, top: 200, bottom: 220 };
	const taille = { largeur: 300, hauteur: 200 };
	const fenetre = { largeur: 800, hauteur: 600 };

	it("s'ouvre sous la ligne du caret, alignée à gauche du caret", () => {
		expect(positionPopover(ancre, taille, fenetre)).toEqual({ gauche: 100, haut: 224 });
	});

	it("au-dessus quand il n'y a pas la place dessous", () => {
		const bas = { left: 100, right: 110, top: 400, bottom: 420 };
		expect(positionPopover(bas, taille, fenetre)).toEqual({ gauche: 100, haut: 196 });
	});

	it("ne sort jamais de la fenêtre : coin bas droit, bords, popover plus large ou plus haute que la fenêtre", () => {
		const coin = { left: 790, right: 799, top: 590, bottom: 599 };
		const p = positionPopover(coin, taille, fenetre);
		expect(p).toEqual({ gauche: 800 - 300 - MARGE_POPOVER, haut: 590 - 200 - 4 });
		expect(positionPopover({ left: -50, right: -40, top: 0, bottom: 2 }, taille, fenetre).gauche).toBe(MARGE_POPOVER);
		// Ni dessous ni dessus : le côté qui a le plus de place, borné au bord.
		const serre = positionPopover({ left: 100, right: 110, top: 250, bottom: 270 }, { largeur: 300, hauteur: 400 }, fenetre);
		expect(serre.haut).toBe(600 - 400 - MARGE_POPOVER);
		const geant = positionPopover(ancre, { largeur: 1000, hauteur: 1000 }, fenetre);
		expect(geant).toEqual({ gauche: MARGE_POPOVER, haut: MARGE_POPOVER });
	});

	it("en RTL, le bord droit de la popover suit le bord droit du caret", () => {
		const p = positionPopover({ left: 700, right: 710, top: 200, bottom: 220 }, taille, fenetre, true);
		expect(p.gauche).toBe(710 - 300);
		expect(positionPopover(ancre, taille, fenetre, false).gauche).toBe(100);
	});
});
