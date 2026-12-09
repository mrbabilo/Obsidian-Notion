import { EditorSelection, EditorState } from "@codemirror/state";
import { describe, expect, it, vi } from "vitest";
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
	it("apparaît au-dessus d'une sélection au pointeur, avec ses six boutons français", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = (pos) => ({ left: 150, right: pos === 0 ? 210 : 260, top: 300, bottom: 320 });
		sélectionner(vue, 0, 7);
		const boite = await placée(vue);
		expect(boite.getAttribute("role")).toBe("toolbar");
		expect(boite.getAttribute("aria-label")).toBe(t("toolbar.titre"));
		expect(boite.querySelectorAll(".nf-toolbar__bouton")).toHaveLength(6);
		for (const [classe, cle] of [
			[".nf-toolbar__gras", "toolbar.gras"],
			[".nf-toolbar__italique", "toolbar.italique"],
			[".nf-toolbar__surlignage", "toolbar.surlignage"],
			[".nf-toolbar__code", "toolbar.code"],
			[".nf-toolbar__lien", "toolbar.lien"],
			[".nf-toolbar__couleur", "toolbar.couleur"],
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
			[".nf-toolbar__couleur", "palette"],
		] as const) {
			expect(bouton(vue, classe).querySelector("svg")?.getAttribute("data-icon"), classe).toBe(icone);
		}
	});

	it("Couleur ouvre une palette des 19 ; un choix marque la dernière ligne du bloc de la sélection", async () => {
		const vue = creer("- item\n  suite\ntroisième");
		fixerEditeur(vue);
		vue.coordsAtPos = (pos) => ({ left: 150, right: 210, top: 300, bottom: 320 });
		sélectionner(vue, 4, 8); // dans « suite », deuxième ligne de l'item
		const boite = await placée(vue);
		const palette = boite.querySelector<HTMLElement>(".nf-toolbar__palette");
		expect(palette?.hidden).toBe(true);
		bouton(vue, ".nf-toolbar__couleur").click();
		expect(palette?.hidden).toBe(false);
		expect(palette?.querySelectorAll(".nf-toolbar__couleur-item")).toHaveLength(19);
		const vertFond = [...palette!.querySelectorAll<HTMLButtonElement>(".nf-toolbar__couleur-item")].find(
			(item) => item.getAttribute("aria-label") === t("couleurs.green_background"),
		)!;
		vertFond.click();
		expect(vue.state.doc.toString()).toBe("- item\n  suite %%couleur: green_background%%\ntroisième");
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

describe("toolbar — le côté du panneau de couleurs (clamp bas)", () => {
	/** Rectangle fixe d'un élément quelconque (jsdom n'a pas de mise en page). */
	function fixerRect(el: HTMLElement, rectangle: { left: number; top: number; right: number; bottom: number }): void {
		el.getBoundingClientRect = () =>
			({ ...rectangle, width: rectangle.right - rectangle.left, height: rectangle.bottom - rectangle.top, x: rectangle.left, y: rectangle.top, toJSON: () => ({}) }) as DOMRect;
	}

	/** Le panneau de couleurs de la toolbar de cet éditeur. */
	function panneauDe(vue: EditorView): HTMLElement {
		const panneau = toolbar(vue)?.querySelector<HTMLElement>(".nf-toolbar__palette");
		if (!panneau) throw new Error("palette absente");
		return panneau;
	}

	it("rangée posée bas : la palette s'ouvre au-dessus de la rangée (classe --haut)", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		// Sélection près du bas de la zone visible (éditeur 100→700) : la rangée est posée au-dessus.
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 660, bottom: 680 });
		sélectionner(vue, 0, 7);
		const boite = await placée(vue);
		fixerRect(boite, { left: 50, top: 620, right: 250, bottom: 652 });
		const panneau = panneauDe(vue);
		// Le panneau mesuré en placement bas déborderait du bas (bas relatif : 888 > 592) ;
		// retourné, son haut tient (184 ≥ 8).
		fixerRect(panneau, { left: 50, top: 660, right: 230, bottom: 988 });
		expect(panneau.hidden).toBe(true);
		bouton(vue, ".nf-toolbar__couleur").click();
		await attendreMesure(vue);
		expect(panneau.hidden).toBe(false);
		expect(panneau.classList.contains("nf-toolbar__palette--haut")).toBe(true);
	});

	it("rangée posée haut : la palette reste sous la rangée (pas de classe)", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 120, bottom: 140 });
		sélectionner(vue, 0, 7);
		const boite = await placée(vue);
		fixerRect(boite, { left: 50, top: 248, right: 248, bottom: 280 });
		const panneau = panneauDe(vue);
		fixerRect(panneau, { left: 50, top: 288, right: 228, bottom: 616 });
		bouton(vue, ".nf-toolbar__couleur").click();
		await attendreMesure(vue);
		expect(panneau.hidden).toBe(false);
		expect(panneau.classList.contains("nf-toolbar__palette--haut")).toBe(false);
	});

	it("refermer retire la classe ; rouvrir re-tranche le côté", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 660, bottom: 680 });
		sélectionner(vue, 0, 7);
		const boite = await placée(vue);
		fixerRect(boite, { left: 50, top: 620, right: 250, bottom: 652 });
		const panneau = panneauDe(vue);
		fixerRect(panneau, { left: 50, top: 660, right: 230, bottom: 988 });
		const couleur = bouton(vue, ".nf-toolbar__couleur");
		couleur.click();
		await attendreMesure(vue);
		expect(panneau.classList.contains("nf-toolbar__palette--haut")).toBe(true);
		couleur.click();
		expect(panneau.hidden).toBe(true);
		expect(panneau.classList.contains("nf-toolbar__palette--haut")).toBe(false);
		couleur.click();
		await attendreMesure(vue);
		expect(panneau.hidden).toBe(false);
		expect(panneau.classList.contains("nf-toolbar__palette--haut")).toBe(true);
	});

	it("un défilement qui dépose la rangée bas re-tranche le côté (mise à jour sans sélection neuve)", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 120, bottom: 140 });
		sélectionner(vue, 0, 7);
		const boite = await placée(vue);
		fixerRect(boite, { left: 50, top: 248, right: 248, bottom: 280 });
		const panneau = panneauDe(vue);
		fixerRect(panneau, { left: 50, top: 288, right: 228, bottom: 616 });
		bouton(vue, ".nf-toolbar__couleur").click();
		await attendreMesure(vue);
		expect(panneau.classList.contains("nf-toolbar__palette--haut")).toBe(false);
		// Le contenu a défilé : la même sélection est rendue près du bas, la rangée la suit.
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 660, bottom: 680 });
		fixerRect(boite, { left: 50, top: 620, right: 250, bottom: 652 });
		fixerRect(panneau, { left: 50, top: 660, right: 230, bottom: 988 });
		vue.dispatch({});
		await placée(vue);
		expect(panneau.classList.contains("nf-toolbar__palette--haut")).toBe(true);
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

	it("sélection plus rendue (coordonnées nulles) : la toolbar ferme", async () => {
		const vue = creer("Premier\nDeuxième");
		fixerEditeur(vue);
		vue.coordsAtPos = () => ({ left: 150, right: 210, top: 300, bottom: 320 });
		sélectionner(vue, 0, 7);
		await placée(vue);
		// La sélection sort de la zone rendue (défilement…) : `coordsAtPos` ne rend plus rien.
		vue.coordsAtPos = () => null;
		vue.dispatch({});
		await attendreMesure(vue);
		expect(toolbar(vue)).toBeNull();
	});
});

describe("toolbar — identifiant unique", () => {
	it("deux affichages successifs portent deux identifiants différents", () => {
		const vue = creer("Premier\nDeuxième");
		sélectionner(vue, 0, 7);
		const premier = toolbar(vue)?.id;
		touche(vue, "Escape");
		sélectionner(vue, 0, 7);
		const second = toolbar(vue)?.id;
		expect(premier).toMatch(/^nf-toolbar-\d+$/);
		expect(second).toMatch(/^nf-toolbar-\d+$/);
		expect(second).not.toBe(premier);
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

describe("toolbar — code inline dans un paragraphe", () => {
	// « voir `code` ici » : backticks aux positions 5 et 10, jeton `inline-code` sur « code » (6→10).
	const ligneCodeInline = ligne("voir `code` ici", undefined, [{ de: 6, a: 10, classes: ["inline-code"] }]);

	it("pas de toolbar quand la sélection commence dans un span de code inline", () => {
		const vue = creer([ligneCodeInline]);
		// L'adaptateur traduit le jeton `inline-code` en nœud `code` : refus, comme un fence.
		sélectionner(vue, 6, 14);
		expect(toolbar(vue)).toBeNull();
	});

	it("la sélection n'est jugée qu'à son début : hors du code inline, la toolbar s'affiche même si elle y mord (épinglé : des marqueurs appliqués ici seraient rendus littéralement — à trancher en v1.x)", () => {
		const vue = creer([ligneCodeInline]);
		// Le début (position 5, backtick d'ouverture) ne touche pas le jeton (6→10) : autorisée,
		// alors que la sélection s'étend jusqu'après le code. Choix implicite épinglé, non corrigé.
		sélectionner(vue, 5, 14);
		expect(toolbar(vue)).not.toBeNull();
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
	it("décharger l'éditeur retire la toolbar et l'écouteur document, posé puis retiré à l'identique", () => {
		// Espions posés avant la création (transparents : les appels réels passent au travers).
		const ajouts = vi.spyOn(document, "addEventListener");
		const retraits = vi.spyOn(document, "removeEventListener");
		try {
			const vue = creer("Premier\nDeuxième");
			sélectionner(vue, 0, 7);
			expect(toolbar(vue)).not.toBeNull();
			// L'écouteur posé à l'ouverture : `mousedown`, en capture, sur le document de l'éditeur.
			const pose = ajouts.mock.calls.find(([type, , options]) => type === "mousedown" && options === true);
			if (!pose) throw new Error("l'écouteur mousedown en capture n'a jamais été posé sur le document");
			const écouteur = pose[1];
			vue.destroy();
			// Le retrait emploie exactement les mêmes arguments (même fonction, même capture) :
			// sinon l'écouteur en capture retient la vue — et tout son éditeur — pour la vie du
			// document, la fuite réelle qu'aucune assertion d'élément ne détecte.
			expect(retraits).toHaveBeenCalledWith("mousedown", écouteur, true);
			expect(document.querySelector(".nf-toolbar")).toBeNull();
			// Second rideau : une pression hors d'elle après destruction ne recrée rien.
			document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
			expect(document.querySelector(".nf-toolbar")).toBeNull();
		} finally {
			ajouts.mockRestore();
			retraits.mockRestore();
		}
	});
});
