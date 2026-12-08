/**
 * Contrat CSS des listes à puces personnalisées (tâche 16).
 *
 * jsdom ne calcule pas la cascade : le contrat est **épinglé en texte** sur `styles.css` (leçon de
 * la tâche 15 — le sélecteur doit être celui de l'hôte, ici vérifié dans l'app.css installé : la
 * puce du live preview est le `::after` du span `.list-bullet` injecté dans la ligne CM). Le test
 * verrouille ce qui, s'il manquait, rendrait la fonctionnalité muette à l'écran.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRESETS_PUCES } from "../../src/listes/marqueur";

const CSS = readFileSync("styles.css", "utf8");

describe("contrat CSS des puces personnalisées", () => {
	it("chaque preset définit sa variable --nf-puce (le caractère, quoté, avec son espace)", () => {
		for (const [cle, caractere] of Object.entries(PRESETS_PUCES)) {
			expect(CSS, `nf-liste--${cle}`).toContain(`.nf-liste--${cle} { --nf-puce: "${caractere} "; }`);
		}
	});

	it("la règle list-style-type couvre ul et ol pour chaque preset et pour le perso", () => {
		const balises = ["ul", "ol"];
		const cles = [...Object.keys(PRESETS_PUCES), "perso"];
		for (const balise of balises) {
			for (const cle of cles) {
				expect(CSS, `${balise}.nf-liste--${cle}`).toContain(`${balise}.nf-liste--${cle}`);
			}
		}
		expect(CSS).toContain("list-style-type: var(--nf-puce)");
	});

	it("en lecture, la puce passe par le span .list-bullet posé par l'hôte (has-list-bullet rend list-style-type muet)", () => {
		// L'hôte pose `has-list-bullet` (list-style-type: "\200b") sur CHAQUE ul rendu et dessine la puce
		// par le ::after du span .list-bullet (app.css installé) : sans cette règle, la lecture reste au
		// point du thème, quel que soit le marqueur (relecture T16, I1). Spécificité (0,3,1) > (0,1,1).
		expect(CSS).toContain('.markdown-rendered [class*="nf-liste--"] .list-bullet:after');
	});

	it("les sous-listes reçoivent le style parent (déclaration directe de l'hôte battue par une règle descendante)", () => {
		// La classe ne se pose que sur le ul/ol de tête ; l'hôte déclare `ul ul{list-style-type:disc}`
		// en direct sur les sous-listes, qui bat toute valeur héritée (relecture T16, I2).
		for (const parent of ["ul", "ol"]) {
			for (const enfant of ["ul", "ol"]) {
				expect(CSS, `${parent} classé → ${enfant}`).toContain(`${parent}[class*="nf-liste--"] ${enfant}`);
			}
		}
	});

	it("la puce du live preview passe par le ::after de .list-bullet, sélecteur de l'app.css d'Obsidian (leçon T15)", () => {
		// Le span .list-bullet est injecté dans la ligne CM ; sans cette règle, la puce reste le point du thème.
		expect(CSS).toContain('.markdown-source-view.mod-cm6 .cm-line[class*="nf-liste--"] .list-bullet:after');
		expect(CSS).toContain("content: var(--nf-puce)");
	});

	it("la couleur de puce suit la variable de thème --list-marker-color (les deux routes)", () => {
		expect(CSS).toContain("color: var(--list-marker-color)");
	});
});
