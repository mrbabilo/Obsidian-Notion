import { StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../../../src/i18n";
import { creerExtensionPoignees } from "../../../src/poignees/extension";
import { CHAMP_MENU } from "../../../src/slash/extension";
import { CLASSES, ligne } from "../../arbre/arbre-obsidian";
import { menus, messagesNotices, viderMenus, viderNotices } from "../../mocks/obsidian";
import { creerEditeur } from "../../slash/dom/editeur";

/*
 * Les poignées dans un vrai `EditorView` (jsdom). `posAtCoords` est remplacé : jsdom n'a pas de mise
 * en page, et c'est exactement ce que l'extension lit au survol. Les actions passent par les vrais
 * événements DOM et le vrai menu slash (l'éditeur de `tests/slash/dom/editeur.ts` le monte déjà).
 */

const EXTENSION = creerExtensionPoignees({ activees: true });

/** Survole la position `pos` (ou rien si `null`) : ce que renvoie `posAtCoords` sous le pointeur. */
function survoler(vue: EditorView, pos: number | null): void {
	// `posAtCoords` a une surcharge « precise: false » qui promet un nombre : le test n'emploie que
	// la surcharge ordinaire, d'où le cast (aucun `any`).
	vue.posAtCoords = (() => pos) as unknown as EditorView["posAtCoords"];
	vue.contentDOM.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: 10, clientY: 10 }));
}

/** Les poignées affichées dans cet éditeur, ou `null`. */
function poignees(vue: EditorView): HTMLElement | null {
	return vue.contentDOM.querySelector<HTMLElement>(".nf-poignees");
}

/** Position du document où la décoration des poignées est ancrée. */
function positionDesPoignees(vue: EditorView): number | null {
	const el = poignees(vue);
	return el ? vue.posAtDOM(el, 0) : null;
}

function bouton(vue: EditorView, classe: string): HTMLButtonElement {
	const el = poignees(vue)?.querySelector<HTMLButtonElement>(classe);
	if (!el) throw new Error(`bouton ${classe} absent`);
	return el;
}

function cliquer(el: Element, init: MouseEventInit = {}): void {
	el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...init }));
}

function creer(doc: string | Parameters<typeof creerEditeur>[0], extensions: Parameters<typeof creerEditeur>[1] = {}): EditorView {
	return creerEditeur(doc, { ...extensions, extensions: [EXTENSION, extensions.extensions ?? []] });
}

/** Dernier menu construit, ou échec explicite. */
function dernierMenu() {
	const menu = menus.at(-1);
	if (!menu) throw new Error("aucun menu construit");
	return menu;
}

afterEach(() => {
	viderMenus();
	viderNotices();
	vi.restoreAllMocks();
});

describe("poignées — survol", () => {
	it("affiche « + » et « … » au survol d'une ligne non vide, avec leurs libellés français", () => {
		const vue = creer("Premier\nDeuxième");
		survoler(vue, vue.state.doc.line(1).from);
		expect(poignees(vue)).not.toBeNull();
		expect(bouton(vue, ".nf-poignees__plus").getAttribute("aria-label")).toBe(t("poignees.inserer"));
		expect(bouton(vue, ".nf-poignees__actions").getAttribute("aria-label")).toBe(t("poignees.actions"));
		expect(positionDesPoignees(vue)).toBe(vue.state.doc.line(1).from);
	});

	it("le conteneur des poignées porte `contenteditable=\"false\"` (sur Obsidian ≤ 1.15 il tient le caret à l'écart ; sur ≥ 1.16 l'hôte le pose de toute façon à l'insertion — constaté en réel le 2026-12-09 — et le rognage `contain: paint` est contourné par la boîte réelle du conteneur dans styles.css)", () => {
		const vue = creer("Premier");
		survoler(vue, vue.state.doc.line(1).from);
		expect(poignees(vue)).not.toBeNull();
		expect(poignees(vue)?.getAttribute("contenteditable")).toBe("false");
	});

	it("suit la ligne survolée", () => {
		const vue = creer("Premier\nDeuxième");
		survoler(vue, vue.state.doc.line(2).from);
		expect(positionDesPoignees(vue)).toBe(vue.state.doc.line(2).from);
	});

	it("disparaît sur une ligne vide", () => {
		const vue = creer("A\n\nB");
		survoler(vue, vue.state.doc.line(2).from);
		expect(poignees(vue)).toBeNull();
	});

	it("disparaît quand le pointeur sort de l'éditeur", () => {
		const vue = creer("A");
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
		vue.contentDOM.dispatchEvent(new MouseEvent("mouseleave", { bubbles: false }));
		expect(poignees(vue)).toBeNull();
	});

	it("un bloc multi-lignes (callout) ancre les poignées sur sa première ligne", () => {
		const vue = creer("> [!note] Titre\n> corps\n\nAprès");
		survoler(vue, vue.state.doc.line(2).from);
		expect(positionDesPoignees(vue)).toBe(vue.state.doc.line(1).from);
	});

	it("un bloc remplacé par un widget garde la poignée sur la première ligne du bloc", () => {
		// Comme le live preview : la fence entière est remplacée par un widget de bloc.
		const rendu = StateField.define<DecorationSet>({
			create: () => Decoration.set([Decoration.replace({ block: true }).range(0, 23)]),
			update: (valeur) => valeur,
			provide: (champ) => EditorView.decorations.from(champ),
		});
		const vue = creer(
			[ligne("```button", CLASSES.fenceOuverture), ligne("label: Go", CLASSES.fenceContenu), ligne("```", CLASSES.fenceFermeture), ligne("Après")],
			{ extensions: rendu },
		);
		// `posAtCoords` sur la moitié basse du widget : la fin du bloc remplacé.
		survoler(vue, 23);
		expect(poignees(vue)).not.toBeNull();
		// Le bloc reste celui des lignes 1-3 : la poignée est ancrée au début de la première ligne.
		expect(positionDesPoignees(vue)).toBe(0);
	});

	it("ne montre rien quand le réglage est désactivé", () => {
		const vue = creerEditeur("A", { extensions: creerExtensionPoignees({ activees: false }) });
		survoler(vue, 0);
		expect(poignees(vue)).toBeNull();
	});
});

describe("poignées — sélection et pression", () => {
	it("masque les poignées pendant une sélection, les remontre une fois le caret seul", () => {
		const vue = creer("Premier\nDeuxième");
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
		vue.dispatch({ selection: { anchor: 0, head: 7 } });
		expect(poignees(vue)).toBeNull();
		// Même en survolant, une sélection non vide n'affiche rien.
		survoler(vue, 0);
		expect(poignees(vue)).toBeNull();
		vue.dispatch({ selection: { anchor: 0 } });
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
	});

	it("masque les poignées à la pression du pointeur (début de sélection ou de drag)", () => {
		const vue = creer("A");
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
		vue.contentDOM.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		expect(poignees(vue)).toBeNull();
	});

	it("un relâchement hors de l'éditeur ne laisse pas le survol bloqué (relecture T9)", () => {
		const vue = creer("A");
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
		vue.contentDOM.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
		expect(poignees(vue)).toBeNull();
		// Le `mouseup` a lieu hors du `contentDOM` (dans la marge) : l'écouteur du document le reçoit.
		document.body.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
		// Sous jsdom, le clic synthétique laisse à CodeMirror une plage non vide (pas de mise en page) ;
		// un vrai clic laisse un curseur vide — on replace le curseur pour n'éprouver que `enPression`.
		vue.dispatch({ selection: { anchor: 0 }, userEvent: "select.pointer" });
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
	});

	it("le caret et l'ancre survivent au survol et au mousedown des poignées (relecture T9)", () => {
		const vue = creer("Premier\nDeuxième");
		vue.dispatch({ selection: { anchor: 3 } });
		const avant = vue.state.selection;
		survoler(vue, 0);
		expect(vue.state.selection.eq(avant)).toBe(true);
		expect(vue.state.selection.main.anchor).toBe(3);
		expect(vue.state.selection.main.head).toBe(3);
		for (const classe of [".nf-poignees__plus", ".nf-poignees__actions"]) {
			const evenement = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
			bouton(vue, classe).dispatchEvent(evenement);
			// `preventDefault` est ce qui empêche le navigateur de déplacer le focus et le caret.
			expect(evenement.defaultPrevented, classe).toBe(true);
			expect(vue.state.selection.eq(avant), classe).toBe(true);
		}
		// Les actions restent utilisables : le survol suivant retrouve les poignées.
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
		expect(vue.state.selection.eq(avant)).toBe(true);
	});
});

describe("poignées — « + » insère un paragraphe et ouvre le slash", () => {
	it("sous le bloc : ligne vide avec le déclencheur, menu slash ouvert", () => {
		const vue = creer("A\nB");
		survoler(vue, 0);
		cliquer(bouton(vue, ".nf-poignees__plus"));
		expect(vue.state.doc.toString()).toBe("A\n/\nB");
		expect(vue.state.selection.main.head).toBe(3);
		expect(vue.state.field(CHAMP_MENU)).not.toBeNull();
	});

	it("Alt+clic : le paragraphe est inséré au-dessus du bloc", () => {
		const vue = creer("A\nB");
		survoler(vue, 0);
		cliquer(bouton(vue, ".nf-poignees__plus"), { altKey: true });
		expect(vue.state.doc.toString()).toBe("/\nA\nB");
		expect(vue.state.selection.main.head).toBe(1);
		expect(vue.state.field(CHAMP_MENU)).not.toBeNull();
	});

	it("sur un bloc multi-lignes, l'insertion se fait après la dernière ligne", () => {
		const vue = creer("> [!note]\n> corps\n\nAprès");
		survoler(vue, vue.state.doc.line(2).from);
		cliquer(bouton(vue, ".nf-poignees__plus"));
		expect(vue.state.doc.toString()).toBe("> [!note]\n> corps\n/\n\nAprès");
	});
});

describe("poignées — « … » ouvre le menu d'actions", () => {
	it("construit un menu statique Dupliquer / Copier / Couleur / Supprimer, au clic", () => {
		const vue = creer("A\nB");
		survoler(vue, 0);
		cliquer(bouton(vue, ".nf-poignees__actions"));
		const menu = dernierMenu();
		expect(menu.visible).toBe(true);
		expect(menu.items.map((item) => item.titre).sort()).toEqual([t("poignees.copier"), t("poignees.couleur"), t("poignees.dupliquer"), t("poignees.supprimer")].sort());
		expect(menu.document).toBe(vue.dom.ownerDocument);
	});

	it("Couleur ouvre un sous-menu des 19 couleurs ; un choix marque la dernière ligne du bloc", () => {
		const vue = creer("- item\n  suite");
		survoler(vue, 0);
		cliquer(bouton(vue, ".nf-poignees__actions"));
		dernierMenu()
			.items.find((item) => item.titre === t("poignees.couleur"))!
			.cliquer();
		const sousMenu = dernierMenu();
		expect(sousMenu.items).toHaveLength(19);
		expect(sousMenu.document).toBe(vue.dom.ownerDocument);
		sousMenu.items.find((item) => item.titre === t("couleurs.green_background"))!.cliquer();
		expect(vue.state.doc.toString()).toBe("- item\n  suite %%couleur: green_background%%");
	});

	it("Dupliquer copie le bloc sous lui", () => {
		const vue = creer("A\nB");
		survoler(vue, 0);
		cliquer(bouton(vue, ".nf-poignees__actions"));
		dernierMenu()
			.items.find((item) => item.titre === t("poignees.dupliquer"))
			?.cliquer();
		expect(vue.state.doc.toString()).toBe("A\nA\n\nB");
	});

	it("Supprimer retire le bloc et sa ligne vide associée", () => {
		const vue = creer("A\n\nB");
		survoler(vue, 0);
		cliquer(bouton(vue, ".nf-poignees__actions"));
		dernierMenu()
			.items.find((item) => item.titre === t("poignees.supprimer"))
			?.cliquer();
		expect(vue.state.doc.toString()).toBe("B");
	});

	it("Copier écrit le texte du bloc dans le presse-papiers", async () => {
		const ecrire = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "clipboard", { value: { writeText: ecrire }, configurable: true });
		const vue = creer("A\nB");
		survoler(vue, 0);
		cliquer(bouton(vue, ".nf-poignees__actions"));
		dernierMenu()
			.items.find((item) => item.titre === t("poignees.copier"))
			?.cliquer();
		expect(ecrire).toHaveBeenCalledWith("A");
	});
});

describe("poignées — document de l'éditeur (fenêtre popout)", () => {
	it("crée les poignées et le menu dans le document de l'éditeur, jamais dans le document global", () => {
		const iframe = document.createElement("iframe");
		document.body.appendChild(iframe);
		const doc = iframe.contentDocument;
		if (!doc) throw new Error("jsdom n'a pas créé le document de l'iframe");
		try {
			const vue = creerEditeur("A", { parent: doc.body, extensions: EXTENSION });
			survoler(vue, 0);
			expect(poignees(vue)?.ownerDocument).toBe(doc);
			cliquer(bouton(vue, ".nf-poignees__actions"));
			expect(dernierMenu().document).toBe(doc);
		} finally {
			iframe.remove();
		}
	});
});

describe("poignées — déchargement", () => {
	it("retire ses éléments du DOM quand l'éditeur est détruit", () => {
		const vue = creer("A");
		survoler(vue, 0);
		expect(poignees(vue)).not.toBeNull();
		vue.destroy();
		expect(document.querySelector(".nf-poignees")).toBeNull();
	});
});
