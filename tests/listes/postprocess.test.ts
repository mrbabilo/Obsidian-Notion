/**
 * Tests du post-processeur de lecture des puces personnalisées (tâche 16).
 *
 * En lecture, Obsidian masque nativement les commentaires `%%…%%` : le marqueur n'existe pas dans
 * le HTML rendu. La seule source de vérité est le **texte brut de la section**
 * (`ctx.getSectionInfo(el).text` — même contrat que les couleurs, tâche 13) : la classe
 * `nf-liste--{preset}` se pose sur l'élément `ul`/`ol` de la liste, quand le marqueur vit sur la
 * **première ligne** de la section (la première ligne d'une section de liste est la première ligne
 * de la liste) — un marqueur plus bas est ignoré, comme en live preview.
 */
import { describe, expect, it } from "vitest";
import { appliquerPucesLecture, creerPostProcesseurPuces } from "../../src/listes/postprocess";

describe("appliquerPucesLecture", () => {
	it("pose la classe du preset lue sur la première ligne de la section", () => {
		const el = document.createElement("ul");
		el.appendChild(document.createElement("li")).textContent = "Une puce";
		const resultat = appliquerPucesLecture(el, "- une puce %%puces: ✦%%\n- deuxième");
		expect(resultat).toBe(el);
		expect(el.classList.contains("nf-liste--etoile")).toBe(true);
	});

	it("résout un preset nommé (casse indifférente) en sa classe", () => {
		const el = document.createElement("ul");
		appliquerPucesLecture(el, "- une puce %%PUces: Fleche%%");
		expect(el.classList.contains("nf-liste--fleche")).toBe(true);
	});

	it("un caractère direct pose nf-liste--perso et la variable CSS --nf-puce (quotée)", () => {
		const el = document.createElement("ul");
		appliquerPucesLecture(el, "- une puce %%puces: 🌟%%");
		expect(el.classList.contains("nf-liste--perso")).toBe(true);
		expect(el.style.getPropertyValue("--nf-puce")).toBe('"🌟 "');
	});

	it("s'applique aussi aux listes numérotées (ol)", () => {
		const el = document.createElement("ol");
		appliquerPucesLecture(el, "1. un %%puces: cercle%%\n2. deux");
		expect(el.classList.contains("nf-liste--cercle")).toBe(true);
	});

	it("remplace une classe de liste précédente (re-rendu, idempotence) et garde les autres classes", () => {
		const el = document.createElement("ul");
		el.classList.add("nf-liste--etoile", "autre-classe");
		appliquerPucesLecture(el, "- une puce %%puces: carre%%");
		expect(el.classList.contains("nf-liste--etoile")).toBe(false);
		expect(el.classList.contains("nf-liste--carre")).toBe(true);
		expect(el.classList.contains("autre-classe")).toBe(true);
	});

	it("un retour de perso vers un preset retire la variable CSS inline", () => {
		const el = document.createElement("ul");
		el.classList.add("nf-liste--perso");
		el.style.setProperty("--nf-puce", '"🌟 "');
		appliquerPucesLecture(el, "- une puce %%puces: chevron%%");
		expect(el.classList.contains("nf-liste--perso")).toBe(false);
		expect(el.style.getPropertyValue("--nf-puce")).toBe("");
	});

	it("un marqueur sur une ligne non première de la section est ignoré", () => {
		const el = document.createElement("ul");
		const avant = el.className;
		appliquerPucesLecture(el, "- première\n- deuxième %%puces: ✦%%");
		expect(el.className).toBe(avant);
	});

	it("une valeur refusée ou une section sans marqueur ne change rien", () => {
		const el = document.createElement("ul");
		const avant = el.className;
		expect(appliquerPucesLecture(el, "- une puce %%puces: bonjour%%").className).toBe(avant);
		expect(appliquerPucesLecture(el, "- sans marqueur").className).toBe(avant);
		expect(appliquerPucesLecture(el, "").className).toBe(avant);
	});

	it("un élément hors liste (p, div) reste inchangé : la classe vit sur ul/ol seulement", () => {
		const p = document.createElement("p");
		expect(appliquerPucesLecture(p, "- une puce %%puces: ✦%%").classList.length).toBe(0);
		const div = document.createElement("div");
		expect(appliquerPucesLecture(div, "- une puce %%puces: ✦%%").classList.length).toBe(0);
	});
});

describe("creerPostProcesseurPuces", () => {
	it("branche appliquerPucesLecture sur ctx.getSectionInfo", () => {
		const postTraiter = creerPostProcesseurPuces();
		const el = document.createElement("ul");
		postTraiter(el, { getSectionInfo: () => ({ text: "- une puce %%puces: ✦%%" }) });
		expect(el.classList.contains("nf-liste--etoile")).toBe(true);
	});

	it("getSectionInfo sans information (aperçu, transclusion) : rien, jamais d'exception", () => {
		const postTraiter = creerPostProcesseurPuces();
		const el = document.createElement("ul");
		expect(() => postTraiter(el, { getSectionInfo: () => null })).not.toThrow();
		expect(el.classList.length).toBe(0);
	});

	it("getSectionInfo peut rendre une section sans texte (SectionCache sans text) : rien, jamais d'exception", () => {
		const postTraiter = creerPostProcesseurPuces();
		const el = document.createElement("ul");
		expect(() => postTraiter(el, { getSectionInfo: () => ({}) })).not.toThrow();
		expect(el.classList.length).toBe(0);
	});
});
