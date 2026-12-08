/**
 * Tests DOM de l'extension CM6 des listes à puces personnalisées (tâche 16).
 *
 * Un vrai `EditorView` (harnais `creerEditeur`, arbre Obsidian vivant) : la classe `nf-liste--{preset}`
 * est posée sur **toutes les lignes de la liste** (l'item marqué, ses sous-items, ses frères — la
 * plage de `plageListe`, modèle `blocAtomique` T9) ; un caractère hors preset pose `nf-liste--perso`
 * avec le caractère en variable CSS `--nf-puce` (jamais interpolé dans une règle) ; le marqueur est
 * masqué par `Decoration.mark` (`nf-marqueur-masque`, même discipline que les couleurs en T13) hors
 * du curseur, visible quand la sélection le touche. Un marqueur hors première ligne de liste, hors
 * liste, ou refusé, ne décore rien.
 */
import { describe, expect, it } from "vitest";
import { creerExtensionListes } from "../../../src/listes/extension";
import { creerEditeur } from "../../slash/dom/editeur";

describe("extension des listes — classe sur la plage", () => {
	it("pose la classe du preset sur toutes les lignes de la liste et masque le marqueur", () => {
		const vue = creerEditeur("- a %%puces: ✦%%\n- b\n- c\n\nPara", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelectorAll(".nf-liste--etoile").length).toBe(3);
		const marqueur = vue.dom.querySelector(".nf-marqueur-masque");
		expect(marqueur?.textContent).toBe("%%puces: ✦%%");
	});

	it("les sous-listes et les continuations portent le même style que la liste", () => {
		const vue = creerEditeur("- a %%puces: ✦%%\n  - b\n    - c\n  suite de a", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelectorAll(".nf-liste--etoile").length).toBe(4);
	});

	it("deux listes de la même note prennent deux styles : preset et caractère direct", () => {
		const vue = creerEditeur("- a %%puces: ✦%%\n- b\n\n- c %%puces: 🌟%%\n- d", {
			extensions: creerExtensionListes(),
		});
		expect(vue.dom.querySelectorAll(".nf-liste--etoile").length).toBe(2);
		expect(vue.dom.querySelectorAll(".nf-liste--perso").length).toBe(2);
	});

	it("un caractère direct voyage en variable CSS --nf-puce sur la ligne (jamais interpolé dans une règle)", () => {
		const vue = creerEditeur("- a %%puces: 🌟%%\n- b", { extensions: creerExtensionListes() });
		const ligne = vue.dom.querySelector(".nf-liste--perso");
		// jsdom normalise l'attribut style (sérialisation CSSOM, « ; » final) : l'invariant est la
		// déclaration quotée portée par la ligne, jamais la chaîne brute.
		expect(ligne?.getAttribute("style")).toContain('--nf-puce: "🌟 "');
	});

	it("les listes numérotées prennent le style aussi (ul/ol traitées pareillement)", () => {
		const vue = creerEditeur("1. un %%puces: fleche%%\n2. deux", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelectorAll(".nf-liste--fleche").length).toBe(2);
	});
});

describe("extension des listes — refus par défaut", () => {
	it("un marqueur sur une ligne de liste non première est ignoré", () => {
		const vue = creerEditeur("- a\n- b\n- c %%puces: ✦%%", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelector(".nf-liste--etoile")).toBeNull();
		expect(vue.dom.querySelector(".nf-marqueur-masque")).toBeNull();
	});

	it("un marqueur hors liste (paragraphe) est ignoré", () => {
		const vue = creerEditeur("Texte %%puces: ✦%%", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelector(".nf-liste--etoile")).toBeNull();
	});

	it("une valeur refusée (mot inconnu, nombre) reste un commentaire, rien ne se décore", () => {
		const vue = creerEditeur("- a %%puces: bonjour%%\n- b", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelector(".nf-liste--etoile")).toBeNull();
		expect(vue.dom.querySelector(".nf-marqueur-masque")).toBeNull();
	});

	it("une liste dans une citation colore le bloc citation entier en live preview (divergence assumée avec la lecture)", () => {
		// blocAtomique (T9) rend le bloc citation de premier niveau entier : la classe couvre toutes les
		// lignes du quote. En lecture, l'élément de section est le blockquote (hors ul/ol) : rien —
		// même divergence que les couleurs de bloc (T13), documentée dans l'en-tête de marqueur.ts.
		const vue = creerEditeur("> - a %%puces: ✦%%\n> - b\n\nPara", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelectorAll(".nf-liste--etoile").length).toBe(2);
	});

	it("une liste sans marqueur n'est pas décorée", () => {
		const vue = creerEditeur("- a\n- b", { extensions: creerExtensionListes() });
		expect(vue.dom.querySelectorAll("[class*='nf-liste--']").length).toBe(0);
	});
});

describe("extension des listes — masquage du marqueur", () => {
	it("révèle le marqueur quand la sélection le touche (prédicat de 6b), le style reste posé", () => {
		const vue = creerEditeur("- a %%puces: ✦%%\n- b", { extensions: creerExtensionListes() });
		const deMarqueur = vue.state.doc.line(1).from + "- a ".length + "%%puces: ".length;
		vue.dispatch({ selection: { anchor: deMarqueur + 1 } });
		expect(vue.dom.querySelector(".nf-marqueur-masque")).toBeNull();
		expect(vue.dom.querySelectorAll(".nf-liste--etoile").length).toBe(2);
	});
});
