/**
 * Critère de fluidité mesurable (tâche 18, relecture I5) — une note de **10 000 lignes avec 50 blocs
 * stylés** (des fences du plugin) ne doit pas faire travailler les décorations au-delà de la fenêtre
 * visible, et une frappe ne doit ni dégrader ni déplacer le caret.
 *
 * Le harnais (`tests/slash/dom/editeur.ts`) monte un vrai `EditorView` sous jsdom. `visibleRanges`
 * est remplacé sur l'instance : jsdom n'a pas de mise en page, or c'est exactement la donnée que les
 * extensions lisent. Le critère se **compte** (lignes lues par les extensions via les compteurs des
 * marqueurs) : un parcours des 10 000 lignes au lieu de la fenêtre visible le fait exploser, alors
 * qu'une mesure de durée serait noyée par le bruit de la machine.
 */
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * Les compteurs comptent les lignes **lues** par les extensions : le critère de fluidité n'est pas
 * ce qui s'affiche (jsdom ne rend que la fenêtre de toute façon) mais le travail engagé. Un parcours
 * du document entier au lieu de la fenêtre visible se voit dans ces compteurs.
 */
const compteurs = vi.hoisted(() => ({ couleurs: 0, listes: 0 }));
vi.mock("../../../src/couleurs/marqueur", async (importOriginal) => {
	const reel = await importOriginal<typeof import("../../../src/couleurs/marqueur")>();
	return {
		...reel,
		lireMarqueur: (texte: string) => {
			compteurs.couleurs++;
			return reel.lireMarqueur(texte);
		},
	};
});
vi.mock("../../../src/listes/marqueur", async (importOriginal) => {
	const reel = await importOriginal<typeof import("../../../src/listes/marqueur")>();
	return {
		...reel,
		lireStyleListe: (texte: string) => {
			compteurs.listes++;
			return reel.lireStyleListe(texte);
		},
	};
});

import { creerExtensionCouleurs } from "../../../src/couleurs/extension";
import { creerExtensionListes } from "../../../src/listes/extension";
import { MONTRER_POIGNEES, creerExtensionPoignees } from "../../../src/poignees/extension";
import type { BlocAtomique } from "../../../src/poignees/bloc-atomique";
import { creerEditeur, taper } from "../../slash/dom/editeur";

const LIGNES = 10_000;
const BLOCS_STYLÉS = 50;

/** Document de 10 000 lignes : 50 fences du plugin, une ligne marquée au début et une à la fin. */
function documentFluide(marqueurDebut: string, marqueurFin: string): string {
	const lignes = [marqueurDebut];
	for (let i = 0; i < BLOCS_STYLÉS; i++) lignes.push("```button", "label: Go", "```");
	while (lignes.length < LIGNES - 1) lignes.push("Une ligne ordinaire de ce très long document.");
	lignes.push(marqueurFin);
	return lignes.join("\n");
}

/** Force la fenêtre visible de l'éditeur (jsdom n'a pas de mise en page) puis reconstruit les décorations. */
function fenêtrer(vue: EditorView, fin: number): void {
	Object.defineProperty(vue, "visibleRanges", { configurable: true, value: [{ from: 0, to: fin }] });
	vue.dispatch({ selection: { anchor: 0 } });
}

const éditeurs: EditorView[] = [];
afterEach(() => {
	for (const vue of éditeurs.splice(0)) vue.destroy();
});

describe("fluidité — 10 000 lignes, 50 blocs stylés", () => {
	it("ne lit que les lignes de la fenêtre visible (couleurs) : le marqueur lointain n'est pas lu", () => {
		const doc = documentFluide("Début %%couleur: blue%%", "Fin %%couleur: green%%");
		const vue = creerEditeur(doc, { extensions: creerExtensionCouleurs() });
		éditeurs.push(vue);
		compteurs.couleurs = 0;
		fenêtrer(vue, doc.indexOf("\n"));
		// Une poignée de lignes (la fenêtre), pas les 10 000 du document.
		expect(compteurs.couleurs).toBeLessThan(100);
		expect(vue.dom.querySelector(".nf-c-blue")).not.toBeNull();
		expect(vue.dom.querySelector(".nf-c-green")).toBeNull();
	});

	it("ne lit que les lignes de la fenêtre visible (puces) : la liste lointaine n'est pas lue", () => {
		const doc = documentFluide("- premier %%puces: ✦%%", "- dernier %%puces: ✦%%");
		const vue = creerEditeur(doc, { extensions: creerExtensionListes() });
		éditeurs.push(vue);
		compteurs.listes = 0;
		fenêtrer(vue, doc.indexOf("\n"));
		expect(compteurs.listes).toBeLessThan(100);
		expect(vue.dom.querySelector(".nf-liste--etoile")).not.toBeNull();
		expect(vue.dom.querySelectorAll(".nf-liste--etoile").length).toBe(1);
	});

	it("dix frappes en fin de document ne relisent que la fenêtre visible (le coût ne suit pas les 10 000 lignes)", () => {
		const doc = documentFluide("Début %%couleur: blue%%", "Fin %%couleur: green%%");
		const vue = creerEditeur(doc, { extensions: creerExtensionCouleurs() });
		éditeurs.push(vue);
		// La fenêtre de jsdom n'est pas fiable : on fixe la dernière ligne, celle où l'on frappe.
		const dernière = vue.state.doc.line(LIGNES);
		Object.defineProperty(vue, "visibleRanges", { configurable: true, value: [{ from: dernière.from, to: dernière.to }] });
		vue.dispatch({ selection: { anchor: dernière.to } });
		compteurs.couleurs = 0;
		taper(vue, "0123456789");
		expect(vue.state.doc.lines).toBe(LIGNES);
		// Dix reconstructions de la fenêtre (une par frappe), pas dix parcours des 10 000 lignes.
		expect(compteurs.couleurs).toBeLessThan(1000);
	});

	it("le caret survit à l'apparition des poignées : le widget ne remplace aucun texte", () => {
		const vue = creerEditeur("Un paragraphe\nUn autre paragraphe", { extensions: creerExtensionPoignees({ activees: true }) });
		éditeurs.push(vue);
		const avant = vue.state.selection.main.head;
		const longueur = vue.state.doc.length;
		const ligne = vue.state.doc.line(1);
		vue.dispatch({ effects: MONTRER_POIGNEES.of({ de: ligne.from, à: ligne.to, ligneDebut: 1, ligneFin: 1 }) });
		expect(vue.dom.querySelector(".nf-poignees")).not.toBeNull();
		expect(vue.state.selection.main.head).toBe(avant);
		expect(vue.state.doc.length).toBe(longueur);
	});
});

describe("widgets de poignées — eq() (relecture I5)", () => {
	/** Document à deux lignes ; le bloc servi couvre les deux. */
	function blocDe(vue: EditorView, de: number, à: number): BlocAtomique {
		return { de, à, ligneDebut: 1, ligneFin: 2 };
	}

	it("un nouveau bloc aux mêmes bornes réutilise le nœud DOM (pas de clignotement)", () => {
		const vue = creerEditeur("Un paragraphe\nUn autre paragraphe", { extensions: creerExtensionPoignees({ activees: true }) });
		éditeurs.push(vue);
		const bloc = blocDe(vue, 0, vue.state.doc.length);
		vue.dispatch({ effects: MONTRER_POIGNEES.of(bloc) });
		const premier = vue.dom.querySelector(".nf-poignees");
		expect(premier).not.toBeNull();
		vue.dispatch({ effects: MONTRER_POIGNEES.of({ ...bloc }) });
		expect(vue.dom.querySelector(".nf-poignees")).toBe(premier);
	});

	it("des bornes différentes remplacent le nœud DOM", () => {
		const vue = creerEditeur("Un paragraphe\nUn autre paragraphe", { extensions: creerExtensionPoignees({ activees: true }) });
		éditeurs.push(vue);
		const bloc = blocDe(vue, 0, vue.state.doc.length);
		vue.dispatch({ effects: MONTRER_POIGNEES.of(bloc) });
		const premier = vue.dom.querySelector(".nf-poignees");
		vue.dispatch({ effects: MONTRER_POIGNEES.of({ ...bloc, de: 1 }) });
		const second = vue.dom.querySelector(".nf-poignees");
		expect(second).not.toBeNull();
		expect(second).not.toBe(premier);
	});
});
