import { EditorSelection, EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { EditorView } from "@codemirror/view";
import { t } from "../../../src/i18n";
import { creerExtensionToolbar } from "../../../src/toolbar/extension";
import { CLASSES, ligne, type LigneSpec } from "../../arbre/arbre-obsidian";
import { attendreMesure, creerEditeur, fixerTaille, touche } from "../../slash/dom/editeur";

/*
 * La toolbar dans un vrai `EditorView` (jsdom). Une sélection au pointeur est simulée par la
 * transaction que CodeMirror pose réellement lors d'une sélection à la souris (`userEvent:
 * "select.pointer"` — c'est ce que l'extension écoute ; jsdom n'a pas de mise en page pour créer
 * une vraie sélection). `coordsAtPos` et le rectangle du scrollDOM sont remplacés : c'est tout ce
 * que l'extension lit pour se placer.
 */

const EXTENSION = creerExtensionToolbar({ activees: true });

function creer(doc: string | readonly LigneSpec[], extensions: Parameters<typeof creerEditeur>[1] = {}): EditorView {
	return creerEditeur(doc, { ...extensions, extensions: [EXTENSION, extensions.extensions ?? []] });
}

/** La toolbar de cet éditeur, ou `null` (fermée). */
function toolbar(vue: EditorView): HTMLElement | null {
	return vue.dom.ownerDocument.querySelector<HTMLElement>(".nf-toolbar");
}

/** Bouton d'une action de la toolbar (`.nf-toolbar__gras`…). */
function bouton(vue: EditorView, classe: string): HTMLButtonElement {
	const el = toolbar(vue)?.querySelector<HTMLButtonElement>(`.nf-toolbar__bouton${classe}`);
	if (!el) throw new Error(`bouton ${classe} absent`);
	return el;
}

/** Sélection au pointeur : la transaction que pose CodeMirror quand la souris sélectionne. */
function sélectionner(vue: EditorView, de: number, à: number): void {
	vue.dispatch({ selection: { anchor: de, head: à }, userEvent: "select.pointer" });
}

/** Attend que la toolbar soit placée (la mesure de CodeMirror a tourné). */
async function placée(vue: EditorView): Promise<HTMLElement> {
	await attendreMesure(vue);
	const boite = toolbar(vue);
	if (!boite) throw new Error("toolbar absente");
	return boite;
}

/** Rectangle fixe du scrollDOM (jsdom n'a pas de mise en page). */
function fixerEditeur(vue: EditorView): void {
	vue.scrollDOM.getBoundingClientRect = () =>
		({ left: 50, top: 100, width: 900, height: 600, right: 950, bottom: 700, x: 50, y: 100, toJSON: () => ({}) }) as DOMRect;
}

describe("toolbar — ouverture au pointeur", () => {
	it("apparaît au-dessus d'une sélection au pointeur, avec ses cinq boutons français", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = (pos) => ({ left: 150, right: pos === 0 ? 210 : 260, top: 300, bottom: 320 });
		sélectionner(vue, 0, 7);
		const boite = await placée(vue);
		expect(boite.getAttribute("role")).toBe("toolbar");
		expect(boite.getAttribute("aria-label")).toBe(t("toolbar.titre"));
		expect(boite.querySelectorAll(".nf-toolbar__bouton")).toHaveLength(5);
		for (const [classe, cle] of [
			[".nf-toolbar__gras", "toolbar.gras"],
			[".nf-toolbar__italique", "toolbar.italique"],
			[".nf-toolbar__surlignage", "toolbar.surlignage"],
			[".nf-toolbar__code", "toolbar.code"],
			[".nf-toolbar__lien", "toolbar.lien"],
		] as const) {
			expect(bouton(vue, classe).getAttribute("aria-label"), cle).toBe(t(cle));
			expect(bouton(vue, classe).tabIndex).toBe(-1);
		}
	});

	it("chaque bouton porte l'icône Obsidian demandée", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		for (const [classe, icone] of [
			[".nf-toolbar__gras", "bold"],
			[".nf-toolbar__italique", "italic"],
			[".nf-toolbar__surlignage", "highlighter"],
			[".nf-toolbar__code", "code"],
			[".nf-toolbar__lien", "link"],
		] as const) {
			expect(bouton(vue, classe).querySelector("svg")?.getAttribute("data-icon"), classe).toBe(icone);
		}
	});

	it("est placée par la géométrie pure : au-dessus de la sélection, coordonnées du viewport", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = (pos) => ({ left: 150, right: pos === 0 ? 210 : 260, top: 300, bottom: 320 });
		sélectionner(vue, 0, 7);
		const boite = toolbar(vue);
		if (!boite) throw new Error("toolbar absente");
		fixerTaille(boite, 200, 32);
		await attendreMesure(vue);
		// Sélection (300→320 dans le viewport, origine de l'éditeur à (50 ; 100)) : rect relatif
		// {top: 200, left: 100, bottom: 220, largeur: 110} → au-dessus (top relatif 160), centrée-clampée à 55.
		expect(boite.style.top).toBe(`${100 + 160}px`);
		expect(boite.style.left).toBe(`${50 + 55}px`);
	});

	it("suit la sélection : une sélection au bord haut se place en dessous", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 120, bottom: 140 });
		sélectionner(vue, 0, 7);
		const boite = toolbar(vue);
		if (!boite) throw new Error("toolbar absente");
		fixerTaille(boite, 200, 32);
		await attendreMesure(vue);
		// rect relatif top = 20 : pas la place au-dessus → en dessous, top relatif = 40 + 8.
		expect(boite.style.top).toBe(`${100 + 48}px`);
	});
});

describe("toolbar — les boutons appliquent réellement la mise en forme", () => {
	it("gras : ** autour de la sélection, sélection résultante sur le texte seul, toolbar refermée", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		bouton(vue, ".nf-toolbar__gras").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
		expect(vue.state.doc.toString()).toBe("**Premier**\nDeuxième");
		expect(vue.state.selection.main.anchor).toBe(2);
		expect(vue.state.selection.main.head).toBe(9);
		expect(toolbar(vue)).toBeNull();
	});

	it("italique, surlignage, code : leur marque autour de la sélection", () => {
		const cas: readonly (readonly [string, string])[] = [
			[".nf-toolbar__italique", "*Premier*"],
			[".nf-toolbar__surlignage", "==Premier=="],
			[".nf-toolbar__code", "`Premier`"],
		];
		for (const [classe, attendu] of cas) {
			const vue = creer("Premier\nDeuxième");
			sélectionner(vue, 0, 7);
			bouton(vue, classe).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
			expect(vue.state.doc.toString(), classe).toBe(`${attendu}\nDeuxième`);
		}
	});

	it("lien : [texte](https://) avec l'adresse provisoire sélectionnée", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		bouton(vue, ".nf-toolbar__lien").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
		expect(vue.state.doc.toString()).toBe("[Premier](https://)\nDeuxième");
		expect(vue.state.selection.main.anchor).toBe("[Premier](".length);
		expect(vue.state.selection.main.head).toBe("[Premier](https://".length);
	});

	it("recliquer gras sur du texte déjà en gras le dé-grasse", () => {
		const vue = creer("**Premier**\nDeuxième");
		sélectionner(vue, 0, 11);
		bouton(vue, ".nf-toolbar__gras").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
		expect(vue.state.doc.toString()).toBe("Premier\nDeuxième");
	});
});

describe("toolbar — mousedown : la sélection ne se perd pas", () => {
	it("mousedown sur un bouton : preventDefault, sélection intacte, toolbar ouverte", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		const avant = vue.state.selection;
		const evenement = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
		bouton(vue, ".nf-toolbar__gras").dispatchEvent(evenement);
		expect(evenement.defaultPrevented).toBe(true);
		expect(vue.state.selection.eq(avant)).toBe(true);
		expect(toolbar(vue)).not.toBeNull();
	});
});

describe("toolbar — fermetures", () => {
	it("Échap ferme (le focus est dans l'éditeur)", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		expect(toolbar(vue)).not.toBeNull();
		touche(vue, "Escape");
		expect(toolbar(vue)).toBeNull();
	});

	it("un clic ailleurs ferme (pression hors de la toolbar)", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		vue.dom.ownerDocument.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		expect(toolbar(vue)).toBeNull();
	});

	it("une pression dans la toolbar ne la ferme pas", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		bouton(vue, ".nf-toolbar__gras").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		expect(toolbar(vue)).not.toBeNull();
	});

	it("sélection vidée ou déplacée au clavier ferme", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		vue.dispatch({ selection: { anchor: 0 }, userEvent: "select" });
		expect(toolbar(vue)).toBeNull();
	});

	it("une frappe (document changé) ferme", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		vue.dispatch({ changes: { from: 7, insert: " !" }, userEvent: "input.type" });
		expect(toolbar(vue)).toBeNull();
	});

	it("la toolbar se replace quand la vue se met à jour (défilement, redimensionnement)", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 300, bottom: 320 });
		sélectionner(vue, 0, 7);
		const boite = toolbar(vue);
		if (!boite) throw new Error("toolbar absente");
		fixerTaille(boite, 200, 32);
		await placée(vue);
		const topInitial = boite.style.top;
		// Le contenu a défilé : la même sélection est maintenant rendue plus haut.
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 120, bottom: 140 });
		vue.dispatch({});
		await placée(vue);
		expect(boite.style.top).not.toBe(topInitial);
	});
});

describe("toolbar — n'apparaît pas où la mise en forme n'a pas de sens", () => {
	it("pas de toolbar dans un bloc de code (fence)", () => {
		const vue = creer([
			ligne("```js", CLASSES.fenceOuverture),
			ligne("code ici", CLASSES.fenceContenu),
			ligne("```", CLASSES.fenceFermeture),
			ligne("Après"),
		]);
		sélectionner(vue, vue.state.doc.line(2).from, vue.state.doc.line(2).to);
		expect(toolbar(vue)).toBeNull();
		// La même sélection dans un paragraphe aurait ouvert la toolbar.
		sélectionner(vue, vue.state.doc.line(4).from, vue.state.doc.line(4).to);
		expect(toolbar(vue)).not.toBeNull();
	});

	it("pas de toolbar dans le frontmatter", () => {
		const jeton = { de: 0, a: 8, classes: ["hmd-frontmatter"] } as const;
		const vue = creer([
			ligne("---", undefined, [{ de: 0, a: 3, classes: ["hmd-frontmatter"] }]),
			ligne("titre: X", undefined, [jeton]),
			ligne("---", undefined, [{ de: 0, a: 3, classes: ["hmd-frontmatter"] }]),
			ligne("Après"),
		]);
		sélectionner(vue, vue.state.doc.line(2).from, vue.state.doc.line(2).to);
		expect(toolbar(vue)).toBeNull();
	});
});

describe("toolbar — sélections refusées", () => {
	it("un caret seul n'ouvre pas la toolbar, même au pointeur", () => {
		const vue = creer("Premier");
		sélectionner(vue, 3, 3);
		expect(toolbar(vue)).toBeNull();
	});

	it("plusieurs curseurs : pas de toolbar (elle ne saurait servir qu'une plage)", () => {
		// Obsidian autorise les sélections multiples ; le harnais doit l'autoriser aussi, sinon
		// CodeMirror ramène la sélection à sa seule plage principale avant qu'on l'examine.
		const vue = creerEditeur("Premier\nDeuxième", {
			extensions: [EXTENSION, EditorState.allowMultipleSelections.of(true)],
		});
		vue.dispatch({
			selection: EditorSelection.create([EditorSelection.range(0, 4), EditorSelection.range(9, 13)]),
			userEvent: "select.pointer",
		});
		expect(toolbar(vue)).toBeNull();
	});

	it("réglage désactivé : jamais de toolbar", () => {
		const vue = creerEditeur("Premier", { extensions: creerExtensionToolbar({ activees: false }) });
		sélectionner(vue, 0, 7);
		expect(toolbar(vue)).toBeNull();
	});
});

describe("toolbar — document de l'éditeur (fenêtre popout)", () => {
	it("la toolbar naît et vit dans le document de l'éditeur, jamais dans le document global", () => {
		const iframe = document.createElement("iframe");
		document.body.appendChild(iframe);
		const doc = iframe.contentDocument;
		if (!doc) throw new Error("jsdom n'a pas créé le document de l'iframe");
		try {
			const vue = creerEditeur("Premier", { parent: doc.body, extensions: EXTENSION });
			sélectionner(vue, 0, 7);
			expect(toolbar(vue)).not.toBeNull();
			expect(toolbar(vue)?.ownerDocument).toBe(doc);
			expect(document.querySelector(".nf-toolbar")).toBeNull();
		} finally {
			iframe.remove();
		}
	});
});

describe("toolbar — destruction", () => {
	it("décharger l'éditeur retire la toolbar et ses écouteurs : aucun résidu", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		expect(toolbar(vue)).not.toBeNull();
		vue.destroy();
		expect(document.querySelector(".nf-toolbar")).toBeNull();
		// Les écouteurs du document sont partis avec la vue : une pression hors d'elle ne recrée rien.
		document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		expect(document.querySelector(".nf-toolbar")).toBeNull();
	});
});
