/**
 * Tests des listes à puces personnalisées (tâche 16) — modules **purs**.
 *
 * Le marqueur `%%puces: <valeur>%%` vit en **fin de première ligne de la liste** (même convention
 * que `%%couleur: x%%` en fin de bloc, tâche 13) ; la valeur est un **preset nommé** ou un
 * **caractère direct** (emoji, glyphe). La plage de la liste est pure, sur le modèle de
 * `blocAtomique` (tâche 9) : chaîne de la ligne marquée, numéro de la ligne, document et lecteur
 * d'arbre — les mêmes entrées que l'extension CM6 lui donne.
 */
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { adapterArbre, adapterArbreEnSerie } from "../../src/arbre/adaptateur";
import { etatObsidianVivant } from "../arbre/arbre-obsidian";
import {
	classeListe,
	lireStyleListe,
	plageListe,
	plageMarqueurListe,
	PRESETS_PUCES,
} from "../../src/listes/marqueur";

describe("PRESETS_PUCES", () => {
	it("contient exactement les 5 presets du design (étoile, flèche, chevron, carré, cercle)", () => {
		expect(Object.keys(PRESETS_PUCES).length).toBe(5);
		expect(PRESETS_PUCES).toEqual({
			etoile: "✦",
			fleche: "▸",
			chevron: "›",
			carre: "▪",
			cercle: "○",
		});
	});

	it("chaque valeur de preset est un caractère valide pour un marqueur direct", () => {
		for (const [cle, caractere] of Object.entries(PRESETS_PUCES)) {
			// Un preset se lit par son nom ET par son caractère : les deux chemins convergent.
			expect(lireStyleListe(`T %%puces: ${cle}%%`).style, cle).toBe(caractere);
			expect(lireStyleListe(`T %%puces: ${caractere}%%`).style, cle).toBe(caractere);
		}
	});
});

describe("lireStyleListe", () => {
	it("lit un caractère direct (emoji ou glyphe) et rend la ligne nette", () => {
		expect(lireStyleListe("Une liste %%puces: ✦%%")).toEqual({ style: "✦", ligneNette: "Une liste" });
		expect(lireStyleListe("- une puce %%puces: 🌟%%")).toEqual({ style: "🌟", ligneNette: "- une puce" });
	});

	it("lit un preset nommé et rend le caractère, casse indifférente", () => {
		expect(lireStyleListe("Du texte %%puces: etoile%%")).toEqual({ style: "✦", ligneNette: "Du texte" });
		expect(lireStyleListe("Du texte %%PUces: FLECHE%%")).toEqual({ style: "▸", ligneNette: "Du texte" });
		expect(lireStyleListe("Du texte %%puces:  Chevron %%")).toEqual({ style: "›", ligneNette: "Du texte" });
	});

	it("tolère des espaces après le marqueur (fins de ligne négligées)", () => {
		expect(lireStyleListe("Texte %%puces: carre%%   ")).toEqual({ style: "▪", ligneNette: "Texte" });
	});

	it("rend null sans marqueur, pour une balise inconnue, ou pour une valeur refusée (ligne intacte)", () => {
		expect(lireStyleListe("Texte sans rien")).toEqual({ style: null, ligneNette: "Texte sans rien" });
		expect(lireStyleListe("Un commentaire %%à garder%%")).toEqual({
			style: null,
			ligneNette: "Un commentaire %%à garder%%",
		});
		// Refus par défaut (SavoirIA : entrées non fiables) — un nom inconnu reste un commentaire.
		expect(lireStyleListe("Texte %%puces: bonjour%%")).toEqual({
			style: null,
			ligneNette: "Texte %%puces: bonjour%%",
		});
		expect(lireStyleListe("Texte %%puces: 12%%")).toEqual({ style: null, ligneNette: "Texte %%puces: 12%%" });
		expect(lireStyleListe("Texte %%puces: %%")).toEqual({ style: null, ligneNette: "Texte %%puces: %%" });
		expect(lireStyleListe("Texte %%puces:%%")).toEqual({ style: null, ligneNette: "Texte %%puces:%%" });
	});

	it("refuse un caractère trop long (plus de 8 points de code)", () => {
		const long = "🌟".repeat(9);
		expect(lireStyleListe(`Texte %%puces: ${long}%%`)).toEqual({
			style: null,
			ligneNette: `Texte %%puces: ${long}%%`,
		});
	});

	it("accepte un emoji à séquence ZWJ (moins de 8 points de code, sans lettre ni blanc)", () => {
		// 👨‍👩‍👧‍👦 = 7 points de code (3 emojis + 2 U+200D + sélecteurs) : la garde le laisse passer.
		const famille = "👨‍👩‍👧‍👦";
		expect([...famille].length).toBe(7);
		expect(lireStyleListe(`Une liste %%puces: ${famille}%%`)).toEqual({ style: famille, ligneNette: "Une liste" });
	});

	it("le marqueur doit être en fin de ligne : au milieu, ce n'en est pas un", () => {
		expect(lireStyleListe("Texte %%puces: ✦%% et la suite")).toEqual({
			style: null,
			ligneNette: "Texte %%puces: ✦%% et la suite",
		});
	});

	it("ne confond pas un commentaire utilisateur avec le marqueur", () => {
		expect(lireStyleListe("Avant %%note%% après %%puces: cercle%%")).toEqual({
			style: "○",
			ligneNette: "Avant %%note%% après",
		});
	});
});

describe("plageMarqueurListe", () => {
	it("rend la plage exacte du marqueur dans le document (bornes incluses, pour Decoration.mark)", () => {
		const ligne = "Une liste %%puces: ✦%%";
		const offset = 40;
		const plage = plageMarqueurListe(ligne, offset);
		const attendu = "%%puces: ✦%%";
		expect(plage).toEqual({ de: offset + ligne.indexOf(attendu), à: offset + ligne.indexOf(attendu) + attendu.length });
	});

	it("tolère les espaces en fin de ligne sans les compter dans la plage", () => {
		expect(plageMarqueurListe("Texte %%puces: fleche%%  ", 10)).toEqual({ de: 16, à: 33 });
	});

	it("rend null sans marqueur ou avec une valeur refusée", () => {
		expect(plageMarqueurListe("Rien ici", 0)).toBeNull();
		expect(plageMarqueurListe("Texte %%puces: bonjour%%", 3)).toBeNull();
	});
});

describe("classeListe", () => {
	it("un preset rend sa classe nf-liste--{cle}", () => {
		expect(classeListe("✦")).toBe("nf-liste--etoile");
		expect(classeListe("▸")).toBe("nf-liste--fleche");
		expect(classeListe("›")).toBe("nf-liste--chevron");
		expect(classeListe("▪")).toBe("nf-liste--carre");
		expect(classeListe("○")).toBe("nf-liste--cercle");
	});

	it("un caractère hors presets rend la classe perso (le caractère voyage en variable CSS)", () => {
		expect(classeListe("🌟")).toBe("nf-liste--perso");
	});
});

describe("plageListe — la liste entière (modèle blocAtomique, T9)", () => {
	/** Plage de liste depuis la ligne marquée `marquee` (1-based) d'un document à l'arbre vivant. */
	function plageDuTexte(doc: string, marquee: number) {
		const etat: EditorState = etatObsidianVivant(doc);
		const arbre = adapterArbreEnSerie(etat);
		return plageListe(arbre(etat.doc.line(marquee).from), marquee, etat.doc, arbre);
	}

	function plageDeChaine(doc: string, marquee: number) {
		// Comme l'extension la lise : l'adaptateur simple (une lecture à la position de la ligne).
		const etat: EditorState = etatObsidianVivant(doc);
		const arbre = adapterArbre(etat);
		return plageListe(arbre(etat.doc.line(marquee).from), marquee, etat.doc, arbre);
	}

	it("une liste simple est entière : le marqueur en première ligne colore toute la liste", () => {
		const doc = "- a %%puces: ✦%%\n- b\n- c";
		const attendu = { de: 0, à: doc.length, ligneDebut: 1, ligneFin: 3 };
		expect(plageDuTexte(doc, 1)).toEqual(attendu);
		expect(plageDeChaine(doc, 1)).toEqual(attendu);
	});

	it("les sous-listes et les continuations sont incluses dans la plage", () => {
		const doc = "- a %%puces: ✦%%\n  - b\n    - c\n  suite de a\n- d";
		expect(plageDuTexte(doc, 1)).toEqual({ de: 0, à: doc.length, ligneDebut: 1, ligneFin: 5 });
	});

	it("un marqueur sur une ligne de liste non première est ignoré (null)", () => {
		const doc = "- a\n- b\n- c %%puces: ✦%%";
		expect(plageDuTexte(doc, 3)).toBeNull();
	});

	it("arrêt au paragraphe : une liste suivante sans ligne vide n'est pas héritée", () => {
		const doc = "- a\n\npara\n\n- b %%puces: ✦%%\n- c";
		expect(plageDuTexte(doc, 5)).toEqual({ de: 11, à: doc.length, ligneDebut: 5, ligneFin: 6 });
		// Variante sans ligne vide entre les blocs.
		const serrée = "- a\npara\n- b %%puces: ✦%%\n- c";
		expect(plageDuTexte(serrée, 3)).toEqual({ de: 9, à: serrée.length, ligneDebut: 3, ligneFin: 4 });
	});

	it("une liste en fin de document sans saut de ligne final", () => {
		const doc = "- a %%puces: ✦%%\n- b";
		expect(plageDuTexte(doc, 1)).toEqual({ de: 0, à: doc.length, ligneDebut: 1, ligneFin: 2 });
	});

	it("un marqueur hors liste (paragraphe, fence) est ignoré (null)", () => {
		expect(plageDuTexte("Texte %%puces: ✦%%", 1)).toBeNull();
		expect(plageDuTexte("```js\nconst x = 1; %%puces: ✦%%\n```", 2)).toBeNull();
	});

	it("une ligne vide ou sans marqueur : null", () => {
		expect(plageDuTexte("- a\n- b", 1)).toBeNull();
	});
});
