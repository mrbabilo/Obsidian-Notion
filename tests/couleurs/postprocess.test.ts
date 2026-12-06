/**
 * Tests du post-processeur de lecture des couleurs (tâche 13).
 *
 * En lecture, Obsidian masque nativement les commentaires `%%…%%` : le marqueur n'existe pas dans
 * le HTML rendu. La seule source de vérité est le **texte brut de la section**
 * (`ctx.getSectionInfo(el).text` — relecture I3) : `appliquerCouleurLecture` lit le marqueur en
 * fin de section et pose la classe `nf-c-*` sur l'élément rendu. Le post-processeur ne fait que
 * brancher cette fonction pure sur l'API d'Obsidian.
 */
import { describe, expect, it } from "vitest";
import { appliquerCouleurLecture, creerPostProcesseurCouleurs } from "../../src/couleurs/postprocess";

describe("appliquerCouleurLecture", () => {
	it("pose la classe nf-c-* lue sur la dernière ligne de la section", () => {
		const el = document.createElement("p");
		el.textContent = "Du texte coloré";
		const resultat = appliquerCouleurLecture(el, "Du texte coloré %%couleur: blue%%");
		expect(resultat).toBe(el);
		expect(el.classList.contains("nf-c-blue")).toBe(true);
	});

	it("remplace une classe de couleur précédente (re-rendu, idempotence)", () => {
		const el = document.createElement("p");
		el.classList.add("nf-c-blue", "autre-classe");
		appliquerCouleurLecture(el, "Du texte %%couleur: green%%");
		expect(el.classList.contains("nf-c-blue")).toBe(false);
		expect(el.classList.contains("nf-c-green")).toBe(true);
		expect(el.classList.contains("autre-classe")).toBe(true);
	});

	it("la couleur par défaut pose nf-c-default (le CSS n'y met rien : héritage)", () => {
		const el = document.createElement("p");
		appliquerCouleurLecture(el, "Du texte %%couleur: default%%");
		expect(el.classList.contains("nf-c-default")).toBe(true);
	});

	it("sans marqueur : aucun changement (ni classe, ni modification)", () => {
		const el = document.createElement("p");
		el.textContent = "Texte simple";
		const avant = el.className;
		expect(appliquerCouleurLecture(el, "Texte simple")).toBe(el);
		expect(el.className).toBe(avant);
	});

	it("la classe se pose sur l'élément de section RENDU : un paragraphe dur multi-lignes est coloré en entier (divergence v1 avec le live preview, cf. Limites du rapport)", () => {
		const el = document.createElement("div");
		appliquerCouleurLecture(el, "Première ligne\nDeuxième ligne %%couleur: purple%%");
		expect(el.classList.contains("nf-c-purple")).toBe(true);
	});

	it("une section vide ou sans dernière ligne utile ne change rien", () => {
		const el = document.createElement("div");
		expect(appliquerCouleurLecture(el, "").classList.length).toBe(0);
		expect(appliquerCouleurLecture(el, "\n  \n").classList.length).toBe(0);
	});
});

describe("creerPostProcesseurCouleurs", () => {
	it("branche appliquerCouleurLecture sur ctx.getSectionInfo", () => {
		const postTraiter = creerPostProcesseurCouleurs();
		const el = document.createElement("p");
		postTraiter(el, { getSectionInfo: () => ({ text: "Le bloc %%couleur: red%%" }) });
		expect(el.classList.contains("nf-c-red")).toBe(true);
	});

	it("getSectionInfo sans information (aperçu, transclusion) : rien, jamais d'exception", () => {
		const postTraiter = creerPostProcesseurCouleurs();
		const el = document.createElement("p");
		expect(() => postTraiter(el, { getSectionInfo: () => null })).not.toThrow();
		expect(el.classList.length).toBe(0);
	});

	it("getSectionInfo peut rendre une section sans texte (SectionCache sans text) : rien, jamais d'exception", () => {
		const postTraiter = creerPostProcesseurCouleurs();
		const el = document.createElement("p");
		expect(() => postTraiter(el, { getSectionInfo: () => ({}) })).not.toThrow();
		expect(el.classList.length).toBe(0);
	});

	it("ne descend pas dans les enfants : la classe va à l'élément de section reçu", () => {
		const postTraiter = creerPostProcesseurCouleurs();
		const el = document.createElement("div");
		const enfant = document.createElement("p");
		el.appendChild(enfant);
		postTraiter(el, { getSectionInfo: () => ({ text: "Texte %%couleur: orange%%" }) });
		expect(el.classList.contains("nf-c-orange")).toBe(true);
		expect(enfant.classList.length).toBe(0);
	});
});
