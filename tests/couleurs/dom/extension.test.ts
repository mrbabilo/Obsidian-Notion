/**
 * Tests DOM de l'extension CM6 des couleurs de bloc (tâche 13).
 *
 * Un vrai `EditorView` (harnais `creerEditeur`, arbre Obsidian vivant) : le marqueur `%%couleur:
 * x%%` en fin de ligne est masqué par une `Decoration.mark` (`nf-marqueur-masque`, relecture n° 2
 * B1 : jamais une `LineDecoration` pour masquer) hors du curseur, visible quand la sélection le
 * touche (prédicat de 6b : `ranges.some(r => r.from <= à && r.to >= de)`) ; la classe `nf-c-*`
 * est posée sur **les lignes du bloc atomique porteur** (fidèle Notion : une couleur de bloc, pas
 * de ligne), en repli sur la seule ligne du marqueur.
 */
import { describe, expect, it } from "vitest";
import { creerExtensionCouleurs } from "../../../src/couleurs/extension";
import { creerEditeur } from "../../slash/dom/editeur";

describe("extension des couleurs — masquage du marqueur", () => {
	it("masque le marqueur hors du curseur et colore la ligne du bloc", () => {
		const vue = creerEditeur("Avant\nDu texte %%couleur: blue%%\nAprès", { extensions: creerExtensionCouleurs() });
		const marqueur = vue.dom.querySelector(".nf-marqueur-masque");
		expect(marqueur?.textContent).toBe("%%couleur: blue%%");
		expect(vue.dom.querySelectorAll(".nf-c-blue").length).toBe(1);
	});

	it("révèle le marqueur quand la sélection le touche (prédicat de 6b), la couleur reste posée", () => {
		const vue = creerEditeur("Du texte %%couleur: blue%%", { extensions: creerExtensionCouleurs() });
		// Le caret DANS le marqueur (entre « %%couleur: » et « blue ») : la plage est touchée.
		const deMarqueur = vue.state.doc.line(1).from + "Du texte ".length + "%%couleur: ".length;
		vue.dispatch({ selection: { anchor: deMarqueur + 1 } });
		expect(vue.dom.querySelector(".nf-marqueur-masque")).toBeNull();
		expect(vue.dom.querySelector(".nf-c-blue")).not.toBeNull();
	});

	it("ne colore pas une ligne de code ni une ligne sans marqueur", () => {
		const vue = creerEditeur("```js\nconst x = 1; %%couleur: red%%\n```\nTexte %%couleur: green%%", {
			extensions: creerExtensionCouleurs(),
		});
		expect(vue.dom.querySelector(".nf-c-red")).toBeNull();
		expect(vue.dom.querySelector(".nf-c-green")).not.toBeNull();
	});

	it("colore un paragraphe qui commence par du code en ligne (un jeton n'est pas un bloc de code)", () => {
		const vue = creerEditeur("`code` en ligne puis %%couleur: blue%%", {
			extensions: creerExtensionCouleurs(),
		});
		// Le caret du harnais finit sur le marqueur (révélé) : on le sort de la plage pour éprouver le masque.
		vue.dispatch({ selection: { anchor: 0 } });
		expect(vue.dom.querySelector(".nf-c-blue")).not.toBeNull();
		expect(vue.dom.querySelector(".nf-marqueur-masque")).not.toBeNull();
	});

	it("ne colore que la ligne du marqueur quand chaque ligne est un bloc (paragraphe = un bloc par ligne)", () => {
		const vue = creerEditeur("Première ligne\ndeuxième ligne %%couleur: yellow%%\ntroisième", {
			extensions: creerExtensionCouleurs(),
		});
		const colorees = vue.dom.querySelectorAll(".nf-c-yellow").length;
		expect(colorees).toBe(1);
		const texteLigneColorée = vue.dom.querySelector(".nf-c-yellow")?.textContent ?? "";
		expect(texteLigneColorée).toContain("deuxième ligne");
		expect(vue.dom.querySelector(".nf-marqueur-masque")).not.toBeNull();
	});

	it("colore tout l'item de liste (un item de deux lignes est un seul bloc)", () => {
		const vue = creerEditeur("- item première ligne\n  suite de l'item %%couleur: blue%%\n\nautre bloc", {
			extensions: creerExtensionCouleurs(),
		});
		expect(vue.dom.querySelectorAll(".nf-c-blue").length).toBe(2);
	});
});
