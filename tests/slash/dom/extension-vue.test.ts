import { Compartment, EditorSelection, EditorState, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { construireCatalogue } from "../../../src/slash/catalogue";
import { filtrerItems } from "../../../src/slash/filtre";
import { CHAMP_MENU, creerExtensionMenuSlash } from "../../../src/slash/extension";
import { DELAI_ANNONCE } from "../../../src/slash/popover";
import { t } from "../../../src/i18n";
import {
	attendreMesure,
	creerEditeur,
	fixerCoords,
	fixerTaille,
	libelles,
	optionActive,
	placerCaret,
	pointer,
	popover,
	retourArriere,
	taper,
	touche,
} from "./editeur";

/*
 * Le menu slash dans un vrai `EditorView` (voir `editeur.ts`). La mise en page de jsdom est nulle :
 * `coordsAtPos` est remplacé et la taille de la popover fixée à la main là où ils comptent.
 */

const CATALOGUE = construireCatalogue().length;
const ids = (filtre: string): string[] => filtrerItems(construireCatalogue(), filtre).visibles.map((item) => item.id);
const SOUS_LE_CARET = { left: 100, right: 108, top: 200, bottom: 220 };

/** Ouvre le menu sur un paragraphe et rend la mesure du caret fixe. */
function ouvert(doc = "abc "): EditorView {
	const vue = creerEditeur(doc);
	fixerCoords(vue, SOUS_LE_CARET);
	taper(vue, "/");
	return vue;
}

const idListe = (vue: EditorView): string => popover(vue)?.id ?? "";
const texte = (vue: EditorView): string => vue.state.doc.toString();

afterEach(() => vi.restoreAllMocks());

describe("ouverture et position", () => {
	it("le déclencheur tapé dans un paragraphe ouvre la popover, invisible jusqu'à la mesure puis placée sous le caret", async () => {
		const vue = creerEditeur("Bonjour ");
		fixerCoords(vue, SOUS_LE_CARET);
		taper(vue, "/");
		const el = popover(vue);
		expect(el).not.toBeNull();
		expect(el!.classList.contains("nf-slash--invisible")).toBe(true);
		expect(el!.parentElement).toBe(document.body);
		expect(libelles(vue)).toHaveLength(CATALOGUE);
		await attendreMesure(vue);
		expect(el!.classList.contains("nf-slash--invisible")).toBe(false);
		expect(el!.style.left).toBe("100px");
		expect(el!.style.top).toBe("224px");
	});

	it("pas dans un bloc de code ; juste après la fence, s'ouvre", () => {
		const vue = creerEditeur("```js\nlet a = 1;\n```\n");
		placerCaret(vue, "```js\nlet a = 1;".length);
		taper(vue, "/");
		expect(popover(vue)).toBeNull();
		// Le « / » refusé est resté dans le code : la fin du document est la ligne vide qui suit la fence fermée.
		placerCaret(vue, vue.state.doc.length);
		taper(vue, "/");
		expect(popover(vue)).not.toBeNull();
	});

	it("s'ouvre dans le document de l'éditeur (fenêtre popout), jamais dans le document global", async () => {
		const iframe = document.createElement("iframe");
		document.body.appendChild(iframe);
		const doc = iframe.contentDocument;
		if (!doc) throw new Error("jsdom n'a pas créé le document de l'iframe");
		const parent = doc.createElement("main");
		doc.body.appendChild(parent);
		try {
			const vue = creerEditeur("abc ", { parent });
			fixerCoords(vue, SOUS_LE_CARET);
			taper(vue, "/");
			await attendreMesure(vue);
			expect(popover(vue)?.ownerDocument).toBe(doc);
			expect(doc.querySelectorAll(".nf-slash")).toHaveLength(1);
			expect(document.querySelectorAll(".nf-slash")).toHaveLength(0);
			expect(popover(vue)!.classList.contains("nf-slash--invisible")).toBe(false);
		} finally {
			iframe.remove();
		}
	});

	it("au-dessus du caret sans la place dessous ; jamais hors de la fenêtre", async () => {
		const vue = creerEditeur("abc ");
		fixerCoords(vue, { left: 900, right: 908, top: 600, bottom: 620 });
		taper(vue, "/");
		// Fenêtre de jsdom : 1024 × 768.
		fixerTaille(popover(vue)!, 320, 400);
		await attendreMesure(vue);
		expect(popover(vue)!.style.top).toBe("196px");
		expect(popover(vue)!.style.left).toBe("696px");
	});

	it("suit le caret ; masquée s'il n'est plus mesurable", async () => {
		const vue = ouvert();
		await attendreMesure(vue);
		expect(popover(vue)!.style.left).toBe("100px");
		fixerCoords(vue, { left: 150, right: 158, top: 200, bottom: 220 });
		taper(vue, "x");
		await attendreMesure(vue);
		expect(popover(vue)!.style.left).toBe("150px");
		vue.coordsAtPos = () => null;
		placerCaret(vue, vue.state.selection.main.head);
		await attendreMesure(vue);
		expect(popover(vue)!.classList.contains("nf-slash--invisible")).toBe(true);
	});

	it("fermé : aucune popover ne reste dans le document", () => {
		const vue = ouvert();
		touche(vue, "Escape");
		expect(document.querySelectorAll(".nf-slash")).toHaveLength(0);
	});
});

describe("filtrage en direct", () => {
	it("« eti » → l'étiquette seule, en-tête « Résultats filtrés », sous-libellés de catégorie", () => {
		const vue = ouvert();
		taper(vue, "eti");
		expect(libelles(vue)?.[0]).toBe("Étiquette");
		expect(libelles(vue)).toEqual(ids("eti").map((id) => construireCatalogue().find((item) => item.id === id)?.label));
		expect(popover(vue)!.querySelector(".nf-slash__entete")?.textContent).toBe("Résultats filtrés");
		expect(popover(vue)!.querySelector(".nf-slash__sous-libelle")?.textContent).toBe("Blocs stylés");
		expect(popover(vue)!.querySelector(".nf-slash__raccourci")?.textContent).toBe("```label");
	});

	it("sans filtre : les cinq groupes, et la coche du type courant", () => {
		const vue = creerEditeur("## Titre ");
		taper(vue, "/");
		expect([...popover(vue)!.querySelectorAll(".nf-slash__entete")].map((e) => e.textContent)).toEqual(["Titres", "Listes", "Blocs stylés", "Médias", "Divers"]);
		const coche = popover(vue)!.querySelector('[role="option"][aria-checked="true"]');
		expect(coche?.textContent).toContain("Titre 2");
		expect(coche?.querySelector(".nf-slash__coche")?.textContent).toBe("✓");
	});

	it("« zzz » épuise la tolérance et ferme le menu", () => {
		const vue = ouvert();
		taper(vue, "zz");
		expect(popover(vue)).not.toBeNull();
		taper(vue, "z");
		expect(popover(vue)).toBeNull();
	});
});

describe("clavier", () => {
	it("↓ et ↑ circulent, Home et End vont aux extrémités ; l'option active suit et le caret ne bouge pas", () => {
		const vue = ouvert();
		const caret = vue.state.selection.main.head;
		const id = idListe(vue);
		expect(optionActive(vue)).toBe(`${id}-o0`);
		expect(touche(vue, "ArrowDown")).toBe(true);
		expect(optionActive(vue)).toBe(`${id}-o1`);
		touche(vue, "End");
		expect(optionActive(vue)).toBe(`${id}-o${CATALOGUE - 1}`);
		expect(touche(vue, "ArrowDown")).toBe(true);
		expect(optionActive(vue)).toBe(`${id}-o0`);
		expect(touche(vue, "ArrowUp")).toBe(true);
		expect(optionActive(vue)).toBe(`${id}-o${CATALOGUE - 1}`);
		touche(vue, "Home");
		expect(optionActive(vue)).toBe(`${id}-o0`);
		expect(popover(vue)!.querySelectorAll('[role="option"][aria-selected="true"]')).toHaveLength(1);
		expect(vue.state.selection.main.head).toBe(caret);
	});

	it("les en-têtes de groupe ne sont jamais sélectionnés", () => {
		const vue = ouvert();
		const id = idListe(vue);
		for (let i = 0; i < CATALOGUE; i++) {
			touche(vue, "ArrowDown");
			const active = vue.dom.ownerDocument.getElementById(optionActive(vue) ?? "");
			expect(active?.getAttribute("role"), `après ${i + 1} ↓`).toBe("option");
		}
		expect(optionActive(vue)).toBe(`${id}-o0`);
	});

	it("un modificateur rend la touche à l'éditeur", () => {
		const vue = ouvert();
		expect(touche(vue, "ArrowDown", { shiftKey: true })).toBe(false);
		expect(touche(vue, "ArrowUp", { metaKey: true })).toBe(false);
		expect(optionActive(vue)).toBe(`${idListe(vue)}-o0`);
		expect(popover(vue)).not.toBeNull();
	});

	it("le survol d'un item déplace la sélection", () => {
		const vue = ouvert();
		pointer(popover(vue)!.querySelectorAll('[role="option"]')[5]!, "pointermove");
		expect(optionActive(vue)).toBe(`${idListe(vue)}-o5`);
	});

	it("une composition (IME) en cours : les touches du menu ne sont pas traitées", () => {
		const vue = ouvert();
		vue.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
		expect(touche(vue, "Enter", { isComposing: true })).toBe(false);
		expect(touche(vue, "ArrowDown")).toBe(false);
		expect(popover(vue)).not.toBeNull();
		expect(texte(vue)).toBe("abc /");
		expect(touche(vue, "Enter", { isComposing: true })).toBe(false);
	});
});

describe("Entrée (ou clic) exécute l'item", () => {
	it("insère le modèle à la place du déclencheur et de la saisie, caret sur `$0`", () => {
		const vue = ouvert();
		taper(vue, "lien");
		expect(libelles(vue)).toEqual(["Lien"]);
		expect(touche(vue, "Enter")).toBe(true);
		expect(texte(vue)).toBe("abc [[]]");
		expect(vue.state.selection.main.head).toBe("abc [[".length);
		expect(popover(vue)).toBeNull();
	});

	it("en milieu de ligne : un modèle de bloc ne se colle pas au texte", () => {
		const vue = creerEditeur("abc def");
		placerCaret(vue, 4);
		taper(vue, "/sep");
		expect(libelles(vue)?.[0]).toBe("Séparateur");
		touche(vue, "Enter");
		expect(texte(vue)).toBe("abc \n\n---\n\ndef");
	});

	it("transforme la ligne : titre → liste, liste → titre, paragraphe → citation, citation → texte", () => {
		const vue = creerEditeur("## Bonjour ");
		taper(vue, "/pu");
		touche(vue, "Enter");
		expect(texte(vue)).toBe("- Bonjour ");
		expect(vue.state.selection.main.head).toBe("- Bonjour ".length);
		placerCaret(vue, 2);
		taper(vue, "/h2");
		touche(vue, "Enter");
		expect(texte(vue)).toBe("## Bonjour ");
		const quote = creerEditeur("Bonjour ");
		taper(quote, "/cit");
		touche(quote, "Enter");
		expect(texte(quote)).toBe("> Bonjour ");
		taper(quote, "/tex");
		touche(quote, "Enter");
		expect(texte(quote)).toBe("Bonjour ");
	});

	it("coche du type courant : no-op, seul le déclencheur et la saisie sont effacés", () => {
		const vue = creerEditeur("## Bonjour ");
		taper(vue, "/h2");
		expect(popover(vue)!.querySelector('[role="option"][aria-checked="true"] .nf-slash__libelle')?.textContent).toBe("Titre 2");
		touche(vue, "Enter");
		expect(texte(vue)).toBe("## Bonjour ");
		expect(vue.state.selection.main.head).toBe("## Bonjour ".length);
		expect(popover(vue)).toBeNull();
	});

	it("un clic sur un item l'exécute ; un clic dans la popover ne vole pas le focus", () => {
		const vue = ouvert();
		vue.contentDOM.focus();
		const item = popover(vue)!.querySelectorAll('[role="option"]')[7]!;
		const pression = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
		item.dispatchEvent(pression);
		expect(pression.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(vue.contentDOM);
		item.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
		expect(texte(vue)).toBe("abc \n```button\nlabel: Mon bouton\nactions:\n  - type: open\n    valeur: Ma note\n```\n");
	});

	it("sans résultat (tolérance) ou avec Maj : la touche Entrée revient à l'éditeur", () => {
		const vue = ouvert();
		taper(vue, "zz");
		expect(touche(vue, "Enter")).toBe(false);
		expect(texte(vue)).toBe("abc /zz");
		touche(vue, "Escape");
		taper(vue, "/");
		expect(touche(vue, "Enter", { shiftKey: true })).toBe(false);
	});

	it("la transaction est une saisie du plugin, avec défilement du caret", () => {
		const transactions: Transaction[] = [];
		const vue = creerEditeur("abc ", { extensions: EditorView.updateListener.of((miseAJour) => transactions.push(...miseAJour.transactions)) });
		taper(vue, "/lien");
		touche(vue, "Enter");
		const execution = transactions.find((tr) => tr.isUserEvent("input.notion-flow.slash"));
		expect(execution).toBeDefined();
		expect(execution?.scrollIntoView).toBe(true);
		const inseres: string[] = [];
		execution?.changes.iterChanges((_de, _a, _deNeuf, _aNeuve, insere) => inseres.push(insere.sliceString(0)));
		expect(inseres).toEqual(["[[]]"]);
		expect(vue.state.field(CHAMP_MENU)).toBeNull();
	});
});

describe("fermetures", () => {
	it("Échap ferme sans toucher au texte, et le champ redevient un champ de texte", () => {
		const vue = ouvert();
		taper(vue, "x");
		expect(touche(vue, "Escape")).toBe(true);
		expect(popover(vue)).toBeNull();
		expect(texte(vue)).toBe("abc /x");
		expect(vue.contentDOM.getAttribute("role")).toBe("textbox");
		expect(vue.contentDOM.hasAttribute("aria-controls")).toBe(false);
	});

	it("un clic hors du menu ferme ; un clic dans le menu ne ferme pas", () => {
		const vue = ouvert();
		pointer(popover(vue)!.querySelector('[role="option"]')!, "pointerdown");
		expect(popover(vue)).not.toBeNull();
		pointer(document.body, "pointerdown");
		expect(popover(vue)).toBeNull();
		expect(texte(vue)).toBe("abc /");
	});

	it("la pression sur « Fermer le menu — esc » ferme", () => {
		const vue = ouvert();
		const bouton = popover(vue)!.querySelector<HTMLButtonElement>(".nf-slash__fermer")!;
		const pression = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
		bouton.dispatchEvent(pression);
		expect(pression.defaultPrevented).toBe(true);
		bouton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		expect(popover(vue)).toBeNull();
	});

	it("la perte du focus de l'éditeur ferme (changement d'éditeur)", () => {
		const vue = ouvert();
		vue.contentDOM.dispatchEvent(new FocusEvent("blur"));
		expect(popover(vue)).toBeNull();
	});

	it("retour arrière avant le déclencheur, caret ailleurs, sélection : ferme", () => {
		const vue = ouvert();
		taper(vue, "x");
		retourArriere(vue);
		expect(popover(vue)).not.toBeNull();
		retourArriere(vue);
		expect(popover(vue)).toBeNull();
		const autre = ouvert();
		placerCaret(autre, 0);
		expect(popover(autre)).toBeNull();
		const selection = ouvert();
		selection.dispatch({ selection: { anchor: 0, head: 4 } });
		expect(popover(selection)).toBeNull();
	});
});

describe("accessibilité du champ", () => {
	it("menu ouvert : l'éditeur est une combobox qui contrôle la listbox et désigne l'option active", () => {
		const vue = ouvert();
		const id = idListe(vue);
		expect(vue.contentDOM.getAttribute("role")).toBe("combobox");
		expect(vue.contentDOM.getAttribute("aria-expanded")).toBe("true");
		expect(vue.contentDOM.getAttribute("aria-controls")).toBe(id);
		expect(vue.contentDOM.getAttribute("aria-autocomplete")).toBe("list");
		expect(document.getElementById(vue.contentDOM.getAttribute("aria-controls") ?? "")?.getAttribute("role")).toBe("listbox");
		touche(vue, "ArrowDown");
		expect(document.getElementById(optionActive(vue) ?? "")?.getAttribute("aria-selected")).toBe("true");
	});

	it("région vivante : annonce à l'ouverture, puis à chaque filtrage, espacée", async () => {
		const vue = creerEditeur("## Bonjour ");
		taper(vue, "/");
		const region = popover(vue)!.querySelector(".nf-slash__annonce")!;
		expect(region.textContent).toBe(`Menu de commandes. ${CATALOGUE} résultats. Entrée pour sélectionner, Échap pour fermer.`);
		taper(vue, "h2");
		// Trop tôt pour une nouvelle annonce.
		expect(region.textContent).toContain(`${CATALOGUE} résultats`);
		await new Promise((resolu) => setTimeout(resolu, DELAI_ANNONCE + 40));
		expect(region.textContent).toBe("Menu de commandes. 1 résultat. Entrée pour sélectionner, Échap pour fermer.");
		// Sans résultat (tolérance) : le menu reste ouvert, l'annonce change de forme.
		const vide = creerEditeur("abc ");
		taper(vide, "/zz");
		const regionVide = popover(vide)!.querySelector(".nf-slash__annonce")!;
		await new Promise((resolu) => setTimeout(resolu, DELAI_ANNONCE + 40));
		expect(regionVide.textContent).toBe("Menu de commandes. Aucun résultat. Échap pour fermer.");
	});

	it("les textes annoncés sont ceux d'i18n", () => {
		expect(t("slash.aria.ouverture", { resultats: t("slash.aria.resultats", { n: 3 }) })).toBe("Menu de commandes. 3 résultats. Entrée pour sélectionner, Échap pour fermer.");
	});
});

describe("déchargement : aucune fuite", () => {
	it("détruire l'éditeur menu ouvert retire la popover et ses écouteurs, qui ne répondent plus", () => {
		const vue = ouvert();
		const retraits = vi.spyOn(document, "removeEventListener");
		vue.destroy();
		expect(document.querySelectorAll(".nf-slash")).toHaveLength(0);
		expect(retraits.mock.calls.some(([type]) => type === "pointerdown")).toBe(true);
		expect(() => {
			pointer(document.body, "pointerdown");
			touche(vue, "Enter");
		}).not.toThrow();
		expect(document.querySelectorAll(".nf-slash")).toHaveLength(0);
	});

	it("l'annonce en attente est annulée", () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		try {
			const vue = ouvert();
			taper(vue, "x");
			expect(vi.getTimerCount()).toBeGreaterThan(0);
			vue.destroy();
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});

	it("fermer puis rouvrir ne laisse qu'une popover", () => {
		const vue = ouvert();
		touche(vue, "Escape");
		taper(vue, "/");
		expect(document.querySelectorAll(".nf-slash")).toHaveLength(1);
	});
});

describe("indication sur la ligne vide", () => {
	const indication = (vue: EditorView): HTMLElement | null => vue.contentDOM.querySelector(".nf-slash__placeholder");

	it("sur la ligne vide du caret : texte français, invisible aux lecteurs d'écran", () => {
		const vue = creerEditeur("abc\n\ndef");
		expect(indication(vue)).toBeNull();
		placerCaret(vue, 4);
		expect(indication(vue)?.textContent).toBe("Appuyez sur / pour insérer des blocs");
		expect(indication(vue)?.getAttribute("aria-hidden")).toBe("true");
		placerCaret(vue, 5);
		expect(indication(vue)).toBeNull();
	});

	it("dans le document de l'éditeur (popout)", () => {
		const iframe = document.createElement("iframe");
		document.body.appendChild(iframe);
		const doc = iframe.contentDocument;
		if (!doc) throw new Error("jsdom n'a pas créé le document de l'iframe");
		const parent = doc.createElement("main");
		doc.body.appendChild(parent);
		try {
			const vue = creerEditeur("\n", { parent });
			expect(indication(vue)?.ownerDocument).toBe(doc);
			expect(document.querySelectorAll(".nf-slash__placeholder")).toHaveLength(0);
		} finally {
			iframe.remove();
		}
	});

	it("pas de texte dans le document : l'indication est décorative", () => {
		const vue = creerEditeur("");
		expect(texte(vue)).toBe("");
		expect(indication(vue)).not.toBeNull();
	});

	it("désactivée par réglage ; absente d'un bloc de code", () => {
		const vue = creerEditeur("\n", { reglages: { placeholder: false } });
		expect(indication(vue)).toBeNull();
		const code = creerEditeur("```\n\n```");
		placerCaret(code, 4);
		expect(indication(code)).toBeNull();
	});

	it("ni à plusieurs curseurs, ni sur une sélection", () => {
		const vue = creerEditeur("\n\n", { extensions: EditorState.allowMultipleSelections.of(true) });
		vue.dispatch({ selection: EditorSelection.cursor(0) });
		expect(indication(vue)).not.toBeNull();
		vue.dispatch({ selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(2)]) });
		expect(indication(vue)).toBeNull();
		vue.dispatch({ selection: { anchor: 0, head: 1 } });
		expect(indication(vue)).toBeNull();
	});

	it("suit le réglage après reconfiguration du compartiment (comme `workspace.updateOptions`)", () => {
		const compartiment = new Compartment();
		const vue = creerEditeur("a\n\nb", { compartiment });
		placerCaret(vue, 2);
		expect(indication(vue)?.textContent).toBe("Appuyez sur / pour insérer des blocs");
		vue.dispatch({ effects: compartiment.reconfigure(creerExtensionMenuSlash({ declencheur: "!", placeholder: true })) });
		expect(indication(vue)?.textContent).toBe("Appuyez sur ! pour insérer des blocs");
		taper(vue, "/");
		expect(popover(vue)).toBeNull();
		retourArriere(vue);
		taper(vue, "!");
		expect(popover(vue)).not.toBeNull();
		touche(vue, "Escape");
		retourArriere(vue);
		vue.dispatch({ effects: compartiment.reconfigure(creerExtensionMenuSlash({ declencheur: "/", placeholder: false })) });
		expect(indication(vue)).toBeNull();
	});
});
