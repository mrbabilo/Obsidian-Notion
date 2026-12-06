/**
 * Tests du marqueur de couleur `%%couleur: <clé>%%` (tâche 13).
 *
 * Le marqueur vit **en fin de ligne** (fin du bloc, design § « pertes Notion ») ; la clé est une
 * des 19 de `CLASSES_COULEURS` (clés de l'API Notion, casse indifférente). Les fonctions sont
 * pures : une ligne entre, une information ou une ligne modifiée sort — aucun accès au document
 * ni au DOM (l'extension CM6 et le post-processeur de lecture les consomment).
 */
import { describe, expect, it } from "vitest";
import { t } from "../../src/i18n";
import {
	CLASSES_COULEURS,
	lireMarqueur,
	plageMarqueur,
	poserMarqueur,
} from "../../src/couleurs/marqueur";

describe("CLASSES_COULEURS", () => {
	it("compte exactement les 19 clés de la palette Notion (relecture m1)", () => {
		expect(Object.keys(CLASSES_COULEURS).length).toBe(19);
		expect([...Object.keys(CLASSES_COULEURS)].sort()).toEqual(
			[
				"default",
				"blue", "blue_background",
				"brown", "brown_background",
				"gray", "gray_background",
				"green", "green_background",
				"orange", "orange_background",
				"pink", "pink_background",
				"purple", "purple_background",
				"red", "red_background",
				"yellow", "yellow_background",
			].sort(),
		);
	});

	it("associe chaque clé à une classe nf-c-* (suffixe anglais pour les textes, français « fond- » pour les fonds)", () => {
		expect(CLASSES_COULEURS.default).toBe("nf-c-default");
		expect(CLASSES_COULEURS.blue).toBe("nf-c-blue");
		expect(CLASSES_COULEURS.blue_background).toBe("nf-c-fond-bleu");
		expect(CLASSES_COULEURS.green_background).toBe("nf-c-fond-vert");
		for (const classe of Object.values(CLASSES_COULEURS)) {
			expect(classe.startsWith("nf-c-"), classe).toBe(true);
		}
	});

	it("chaque clé a son libellé i18n (les 19 sous-items des menus sont en français)", () => {
		for (const cle of Object.keys(CLASSES_COULEURS)) {
			const libelle = t(`couleurs.${cle}`);
			expect(libelle, `couleurs.${cle}`).not.toBe(`couleurs.${cle}`);
			expect(libelle.length).toBeGreaterThan(0);
		}
	});
});

describe("lireMarqueur", () => {
	it("lit le marqueur en fin de ligne et rend la ligne nette", () => {
		expect(lireMarqueur("Du texte %%couleur: blue%%")).toEqual({ couleur: "blue", ligneNette: "Du texte" });
		expect(lireMarqueur("- une puce %%couleur: red_background%%")).toEqual({
			couleur: "red_background",
			ligneNette: "- une puce",
		});
	});

	it("ignore la casse de la balise et de la clé, et rend la clé canonique", () => {
		expect(lireMarqueur("Texte %%Couleur: BLUE%%")).toEqual({ couleur: "blue", ligneNette: "Texte" });
		expect(lireMarqueur("Texte %%COULEUR: BROWN%%")).toEqual({ couleur: "brown", ligneNette: "Texte" });
		expect(lireMarqueur("Texte %%couleur:  Green_Background %%")).toEqual({
			couleur: "green_background",
			ligneNette: "Texte",
		});
	});

	it("tolère des espaces après le marqueur (fins de ligne négligées)", () => {
		expect(lireMarqueur("Texte %%couleur: pink%%   ")).toEqual({ couleur: "pink", ligneNette: "Texte" });
	});

	it("rend null sans marqueur, pour une balise inconnue, ou pour une clé hors palette", () => {
		expect(lireMarqueur("Texte sans rien")).toEqual({ couleur: null, ligneNette: "Texte sans rien" });
		expect(lireMarqueur("Un commentaire %%à garder%%")).toEqual({
			couleur: null,
			ligneNette: "Un commentaire %%à garder%%",
		});
		expect(lireMarqueur("Texte %%couleur: chartreuse%%")).toEqual({
			couleur: null,
			ligneNette: "Texte %%couleur: chartreuse%%",
		});
	});

	it("ne confond pas un commentaire utilisateur avec le marqueur", () => {
		expect(lireMarqueur("Avant %%note%% après %%couleur: yellow%%")).toEqual({
			couleur: "yellow",
			ligneNette: "Avant %%note%% après",
		});
	});

	it("le marqueur doit être en fin de ligne : au milieu, ce n'en est pas un", () => {
		expect(lireMarqueur("Texte %%couleur: blue%% et la suite")).toEqual({
			couleur: null,
			ligneNette: "Texte %%couleur: blue%% et la suite",
		});
	});
});

describe("poserMarqueur", () => {
	it("ajoute le marqueur à la fin, séparé par une espace", () => {
		expect(poserMarqueur("Du texte", "blue")).toBe("Du texte %%couleur: blue%%");
		expect(poserMarqueur("- puce", "yellow_background")).toBe("- puce %%couleur: yellow_background%%");
	});

	it("remplace un marqueur existant (jamais deux marqueurs sur la ligne)", () => {
		expect(poserMarqueur("Du texte %%couleur: blue%%", "red")).toBe("Du texte %%couleur: red%%");
		expect(poserMarqueur("Du texte %%couleur: blue%%", "pink_background")).toBe(
			"Du texte %%couleur: pink_background%%",
		);
	});

	it("retire le marqueur pour la couleur par défaut (retour à l'héritage)", () => {
		expect(poserMarqueur("Du texte %%couleur: blue%%", "default")).toBe("Du texte");
		expect(poserMarqueur("Du texte", "default")).toBe("Du texte");
	});

	it("gère une ligne vide", () => {
		expect(poserMarqueur("", "gray")).toBe("%%couleur: gray%%");
		expect(poserMarqueur("%%couleur: gray%%", "default")).toBe("");
	});
});

describe("plageMarqueur", () => {
	it("rend la plage exacte du marqueur dans le document (bornes incluses, pour Decoration.mark)", () => {
		const ligne = "Du texte %%couleur: blue%%";
		const offset = 40;
		const plage = plageMarqueur(ligne, offset);
		const attendu = "%%couleur: blue%%";
		expect(plage).toEqual({ de: offset + ligne.indexOf(attendu), à: offset + ligne.indexOf(attendu) + attendu.length });
	});

	it("tolère les espaces en fin de ligne sans les compter dans la plage", () => {
		const plage = plageMarqueur("Texte %%couleur: green%%  ", 10);
		expect(plage).toEqual({ de: 16, à: 34 });
	});

	it("rend null sans marqueur", () => {
		expect(plageMarqueur("Rien ici", 0)).toBeNull();
		expect(plageMarqueur("Un commentaire %%à garder%%", 3)).toBeNull();
	});
});
