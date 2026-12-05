import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { creerExtensionPoignees } from "../../../src/poignees/extension";
import { menus, viderMenus } from "../../mocks/obsidian";
import { creerEditeur } from "../../slash/dom/editeur";

/*
 * Le drag dans un vrai `EditorView` (jsdom). Le harnais n'a ni mise en page ni `PointerEvent` :
 *  - les événements pointeur sont des `MouseEvent` typés « pointer » (le code n'y lit que
 *    `clientX`/`clientY`/`key`) ;
 *  - la géométrie est remplacée sur l'instance, comme `posAtCoords` l'est dans les tests des
 *    poignées : `coordsAtPos` (le bord supérieur de chaque bloc) et `getBoundingClientRect`
 *    (l'étendue du contenu et du `scrollDOM`) ;
 *  - `setPointerCapture` n'existe pas ici : le chemin sans capture est celui qui est éprouvé.
 *
 * Limites toujours vraies du harnais : `pointercancel` n'est pas simulé (le matériel seul le
 * déclenche ; il partage `annuler` avec Échap, qui est le chemin éprouvé), et le rendu visuel
 * n'existe pas — l'indicateur est éprouvé par sa présence dans le DOM et sa position logique.
 */

const EXTENSION = creerExtensionPoignees({ activees: true });

/** Survole la position `pos` : ce que renvoie `posAtCoords` sous le pointeur (reprise des tests T9). */
function survoler(vue: EditorView, pos: number | null): void {
	vue.posAtCoords = (() => pos) as unknown as EditorView["posAtCoords"];
	vue.contentDOM.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 10, clientY: 10 }));
}

function poignees(vue: EditorView): HTMLElement | null {
	return vue.contentDOM.querySelector<HTMLElement>(".nf-poignees");
}

function boutonActions(vue: EditorView): HTMLButtonElement {
	const el = poignees(vue)?.querySelector<HTMLButtonElement>(".nf-poignees__actions");
	if (!el) throw new Error("bouton « … » absent");
	return el;
}

/** L'indicateur de dépôt dans cet éditeur, ou `null`. */
function indicateur(vue: EditorView): HTMLElement | null {
	return vue.contentDOM.querySelector<HTMLElement>(".nf-drag__ligne");
}

/** Position du document où l'indicateur de dépôt est ancré. */
function positionIndicateur(vue: EditorView): number | null {
	const el = indicateur(vue);
	return el ? vue.posAtDOM(el, 0) : null;
}

/** Événement pointeur avec coordonnées (jsdom n'a pas de `PointerEvent` : un `MouseEvent` typé). */
function pointer(cible: EventTarget, type: string, x: number, y: number): void {
	cible.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));
}

/** Rectangle aux bords donnés (jsdom n'a pas de mise en page : la géométrie est fabriquée). */
function rectDe(top: number, bottom: number): DOMRect {
	return { top, bottom, height: bottom - top, left: 0, right: 100, width: 100, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
}

/**
 * Remplace la géométrie : le bord supérieur de chaque bloc (`coordsAtPos` à sa première position),
 * l'étendue du contenu et celle du `scrollDOM`. `blocs` donne le haut de chaque bloc par ligne ;
 * les blocs pavent le document de haut en bas.
 */
function fixerGéométrie(
	vue: EditorView,
	options: { blocs: { ligneDebut: number; haut: number }[]; hautContenu: number; basContenu: number; hautScroll?: number; basScroll?: number },
): void {
	const document = vue.state.doc;
	const hauts = new Map(options.blocs.map((b) => [document.line(b.ligneDebut).from, b.haut]));
	vue.coordsAtPos = (pos: number) => {
		const top = hauts.get(pos) ?? options.hautContenu;
		return { top, bottom: top + 10, left: 0, right: 100 };
	};
	vue.contentDOM.getBoundingClientRect = () => rectDe(options.hautContenu, options.basContenu);
	vue.scrollDOM.getBoundingClientRect = () => rectDe(options.hautScroll ?? options.hautContenu, options.basScroll ?? options.basContenu);
}

/** Capture les écritures de `scrollTop` : l'espion de l'auto-scroll. */
function espionnerDéfilement(vue: EditorView): { valeur: number; écritures: number[] } {
	const état = { valeur: 0, écritures: [] as number[] };
	Object.defineProperty(vue.scrollDOM, "scrollTop", {
		get: () => état.valeur,
		set: (v: number) => {
			état.valeur = v;
			état.écritures.push(v);
		},
		configurable: true,
	});
	return état;
}

function creer(doc: string, géométrie?: Parameters<typeof fixerGéométrie>[1]): EditorView {
	const vue = creerEditeur(doc, { extensions: EXTENSION });
	if (géométrie) fixerGéométrie(vue, géométrie);
	return vue;
}

afterEach(() => {
	viderMenus();
	vi.restoreAllMocks();
});

describe("drag — press-and-hold sur « … »", () => {
	it("un mouvement au-delà du seuil démarre le drag : poignées cachées, bloc suivi, indicateur entre les blocs", () => {
		// A (0-100), B (100-200), C (200-300) ; le pointeur finit dans la moitié basse de C.
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300 });
		survoler(vue, vue.state.doc.line(3).from);
		expect(poignees(vue)).not.toBeNull();
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 250);
		expect(poignees(vue)).toBeNull();
		expect(vue.contentDOM.querySelector(".nf-drag__suivi")).not.toBeNull();
		expect(indicateur(vue)).not.toBeNull();
		// Cible : après C → avant la fin du document (position 7 = longueur de « A\n\nB\n\nC »).
		expect(positionIndicateur(vue)).toBe(7);
	});

	it("le dépôt déplace le bloc entier et place le caret à son début", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300 });
		survoler(vue, vue.state.doc.line(3).from);
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 250);
		pointer(document, "pointerup", 40, 250);
		expect(vue.state.doc.toString()).toBe("A\n\nC\n\nB");
		expect(vue.state.selection.main.anchor).toBe(6);
		expect(indicateur(vue)).toBeNull();
	});

	it("un dépôt sur soi-même évite la transaction : document et sélection intacts", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300 });
		vue.dispatch({ selection: { anchor: 3 } });
		const avant = vue.state.selection;
		survoler(vue, vue.state.doc.line(3).from);
		const espion = vi.spyOn(vue, "dispatch");
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 12, 110); // moitié haute de B : avant B, sa place
		expect(indicateur(vue)).toBeNull(); // aucun déplacement à montrer : pas d'indicateur
		pointer(document, "pointerup", 12, 110);
		expect(vue.state.doc.toString()).toBe("A\n\nB\n\nC");
		expect(vue.state.selection.eq(avant)).toBe(true);
		expect(espion.mock.calls.every((appel) => !("changes" in (appel[0] ?? {})))).toBe(true);
	});

	it("une mesure manquante retombe sur les lignes : le bloc reste déplacé entier", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300 });
		const sansMesure = vue.coordsAtPos;
		vue.coordsAtPos = (pos: number) => {
			if (pos === vue.state.doc.line(3).from) throw new Error("pas de mesure (jsdom)");
			return sansMesure(pos)!;
		};
		survoler(vue, vue.state.doc.line(3).from);
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 250);
		pointer(document, "pointerup", 40, 250);
		expect(vue.state.doc.toString()).toBe("A\n\nC\n\nB");
	});

	it("déposer le dernier bloc sur lui-même au-dessus d'un saut final : ni indicateur ni transaction", () => {
		// « A\n\nB\n » : le saut final appartient au document, pas au dépôt — la moitié basse de la
		// propre plage de B est sa place, le plan est `null` et rien ne s'écrit.
		const vue = creer("A\n\nB\n", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }], hautContenu: 0, basContenu: 200 });
		vue.dispatch({ selection: { anchor: vue.state.doc.length } });
		const avant = vue.state.selection;
		survoler(vue, vue.state.doc.line(3).from);
		const espion = vi.spyOn(vue, "dispatch");
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 150); // moitié basse de B : après B, sa place
		expect(indicateur(vue)).toBeNull(); // aucun déplacement à montrer : pas d'indicateur
		pointer(document, "pointerup", 40, 150);
		expect(vue.state.doc.toString()).toBe("A\n\nB\n"); // le saut final n'a pas bougé
		expect(vue.state.selection.eq(avant)).toBe(true);
		expect(espion.mock.calls.every((appel) => !("changes" in (appel[0] ?? {})))).toBe(true);
	});
});

describe("drag — clic simple sans mouvement", () => {
	it("garde le menu « … » et ne démarre pas de drag", () => {
		const vue = creer("A\n\nB", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }], hautContenu: 0, basContenu: 200 });
		survoler(vue, 0);
		pointer(boutonActions(vue), "pointerdown", 10, 5);
		pointer(document, "pointerup", 10, 5);
		expect(indicateur(vue)).toBeNull();
		boutonActions(vue).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
		expect(menus).toHaveLength(1);
		expect(vue.state.doc.toString()).toBe("A\n\nB");
	});

	it("après un vrai drag, le clic résiduel n'ouvre pas le menu", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300 });
		survoler(vue, vue.state.doc.line(3).from);
		const actions = boutonActions(vue);
		pointer(actions, "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 250);
		pointer(document, "pointerup", 40, 250);
		// Les poignées sont cachées après le dépôt (le bouton est détaché) ; le clic résiduel d'un
		// navigateur ne peut plus frapper un élément retiré, mais l'écouteur reste à couvert.
		actions.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
		expect(menus).toHaveLength(0);
		expect(vue.state.doc.toString()).toBe("A\n\nC\n\nB");
	});
});

describe("drag — Échap annule", () => {
	it("l'indicateur disparaît, le document ne bouge pas, le relâchement ensuite ne déplace rien", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300 });
		survoler(vue, vue.state.doc.line(3).from);
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 250);
		expect(indicateur(vue)).not.toBeNull();
		document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		expect(indicateur(vue)).toBeNull();
		pointer(document, "pointerup", 40, 250);
		expect(vue.state.doc.toString()).toBe("A\n\nB\n\nC");
	});
});

describe("drag — auto-scroll aux bords du scrollDOM", () => {
	it("un pointeur à moins de 40 px du bord fait défiler, à vitesse bornée ; Échap arrête", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300, hautScroll: 0, basScroll: 200 });
		const défilement = espionnerDéfilement(vue);
		// Le rAF natif de jsdom laisse tourner la mesure initiale de CodeMirror, qui lève sans mise
		// en page : les images d'animation sont pilotées à la main, une à une.
		const images: (() => void)[] = [];
		const fenêtre = vue.dom.ownerDocument.defaultView;
		if (!fenêtre) throw new Error("pas de fenêtre");
		fenêtre.requestAnimationFrame = (rappel: FrameRequestCallback): number => {
			images.push(() => rappel(0));
			return images.length;
		};
		fenêtre.cancelAnimationFrame = (id: number): void => {
			images.splice(id - 1, 1);
		};
		survoler(vue, vue.state.doc.line(3).from);
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 195); // 5 px du bord bas (200) : dans la marge de 40
		for (const image of images.splice(0)) image();
		expect(défilement.écritures.length).toBeGreaterThan(0);
		const première = défilement.écritures[0]!;
		expect(première).toBeGreaterThan(0);
		expect(première).toBeLessThanOrEqual(16); // vitesse bornée (px par image)
		document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		expect(images).toHaveLength(0); // la boucle est arrêtée, plus aucune image en attente
		expect(défilement.valeur).toBe(première);
		expect(vue.state.doc.toString()).toBe("A\n\nB\n\nC");
	});

	it("après un défilement, la cible est recadrée du scrollTop : le dépôt visé reste juste", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300, hautScroll: 0, basScroll: 200 });
		const défilement = espionnerDéfilement(vue);
		// Les images sont pilotées à la main (comme ci-dessus) : le défilement est simulé, la
		// boucle ne tourne pas toute seule.
		const images: (() => void)[] = [];
		const fenêtre = vue.dom.ownerDocument.defaultView;
		if (!fenêtre) throw new Error("pas de fenêtre");
		fenêtre.requestAnimationFrame = (rappel: FrameRequestCallback): number => {
			images.push(() => rappel(0));
			return images.length;
		};
		fenêtre.cancelAnimationFrame = (id: number): void => {
			images.splice(id - 1, 1);
		};
		// Après un défilement de 100 px, le rect du contenu remonte d'autant (comme dans un vrai
		// navigateur, où le contenu glisse sous le viewport immobile).
		vue.contentDOM.getBoundingClientRect = () => rectDe(0 - défilement.valeur, 300 - défilement.valeur);
		survoler(vue, vue.state.doc.line(3).from);
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 110); // démarrage : les mesures sont prises ici (scrollTop 0)
		vue.scrollDOM.scrollTop = 100; // ce que la boucle d'auto-scroll a écrit DEPUIS la mesure
		pointer(document, "pointermove", 40, 150);
		// y=150 brut tomberait dans la moitié basse de B (plan null : aucun indicateur) ; recadré
		// du défilement, le pointeur est à 250 dans les mesures : moitié basse de C (cible 7, fin
		// du document).
		expect(positionIndicateur(vue)).toBe(7);
		pointer(document, "pointerup", 40, 150);
		expect(vue.state.doc.toString()).toBe("A\n\nC\n\nB"); // le dépôt utilise la cible recadrée
	});
});

describe("drag — destruction sans fuite", () => {
	it("les écouteurs du document sont retirés : plus aucun mouvement ni relâchement n'agit", () => {
		const vue = creer("A\n\nB", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }], hautContenu: 0, basContenu: 200 });
		survoler(vue, 0);
		pointer(boutonActions(vue), "pointerdown", 10, 5);
		vue.destroy();
		expect(() => {
			pointer(document, "pointermove", 40, 150);
			pointer(document, "pointerup", 40, 150);
		}).not.toThrow();
		expect(vue.state.doc.toString()).toBe("A\n\nB");
	});

	it("détruire PENDANT un drag actif lève tout sans erreur : écouteurs retirés, rien n'écrit", () => {
		const vue = creer("A\n\nB\n\nC", { blocs: [{ ligneDebut: 1, haut: 0 }, { ligneDebut: 3, haut: 100 }, { ligneDebut: 5, haut: 200 }], hautContenu: 0, basContenu: 300 });
		survoler(vue, vue.state.doc.line(3).from);
		pointer(boutonActions(vue), "pointerdown", 10, 105);
		pointer(document, "pointermove", 40, 250); // drag actif : bloc suivi et indicateur montrés
		expect(indicateur(vue)).not.toBeNull();
		vue.destroy();
		expect(vue.contentDOM.classList.contains("nf-drag--enCours")).toBe(false);
		expect(() => {
			pointer(document, "pointermove", 40, 250);
			pointer(document, "pointerup", 40, 250);
		}).not.toThrow();
		expect(vue.state.doc.toString()).toBe("A\n\nB\n\nC");
	});
});
