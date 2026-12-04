import { afterEach, describe, expect, it, vi } from "vitest";
import { construireCatalogue } from "../../../src/slash/catalogue";
import { annoterItems } from "../../../src/slash/etat-filtre";
import { filtrerItems } from "../../../src/slash/filtre";
import { t } from "../../../src/i18n";
import { DELAI_ANNONCE, PopoverSlash, type ContenuPopoverSlash, type RappelsPopoverSlash } from "../../../src/slash/popover";
import type { TypeCourant } from "../../../src/slash/types";

/*
 * Popover du menu slash, seule (sans CodeMirror) : structure ARIA, rendu des items, pointeur, région
 * vivante. Sous jsdom il n'y a pas de mise en page : la position demandée est seulement relue dans le
 * style en ligne.
 */

const catalogue = construireCatalogue();

function items(filtre: string, courant: TypeCourant | null = null) {
	return annoterItems(filtrerItems(catalogue, filtre).visibles, courant);
}

function contenu(filtre: string, courant: TypeCourant | null = null, selection = 0): ContenuPopoverSlash {
	const visibles = items(filtre, courant);
	return { items: visibles, filtré: filtre !== "", selection: visibles.length > 0 ? selection : -1 };
}

function creer(doc: Document = document, id = "nf-slash-test") {
	const rappels: RappelsPopoverSlash = { executer: vi.fn(), fermer: vi.fn(), survoler: vi.fn() };
	const popover = new PopoverSlash(doc, id, rappels);
	return { popover, rappels };
}

/** Toutes les popovers ouvertes par un test, à détruire à la fin. */
const ouvertes: PopoverSlash[] = [];
function ouvrir(doc?: Document): ReturnType<typeof creer> {
	const cree = creer(doc);
	ouvertes.push(cree.popover);
	return cree;
}
afterEach(() => {
	for (const popover of ouvertes.splice(0)) popover.detruire();
	vi.useRealTimers();
});

const options = (racine: ParentNode): HTMLElement[] => [...racine.querySelectorAll<HTMLElement>('[role="option"]')];
const selectionne = (racine: ParentNode): string | null | undefined => racine.querySelector('[role="option"][aria-selected="true"]')?.id ?? null;

describe("PopoverSlash — document et structure ARIA", () => {
	it("s'ajoute au corps du document reçu (fenêtre popout), jamais au document global", () => {
		const iframe = document.createElement("iframe");
		document.body.appendChild(iframe);
		const doc = iframe.contentDocument;
		if (!doc) throw new Error("jsdom n'a pas créé le document de l'iframe");
		const { popover } = ouvrir(doc);
		try {
			expect(popover.el.ownerDocument).toBe(doc);
			expect(doc.body.querySelectorAll(".nf-slash")).toHaveLength(1);
			expect(document.querySelectorAll(".nf-slash")).toHaveLength(0);
		} finally {
			iframe.remove();
		}
	});

	it("est une listbox nommée « Insérer un bloc », avec un pied « Fermer le menu — esc »", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu(""));
		const el = popover.el;
		expect(el.id).toBe("nf-slash-test");
		expect(el.getAttribute("role")).toBe("listbox");
		expect(el.getAttribute("aria-label")).toBe("Insérer un bloc");
		expect(el.querySelector(".nf-slash__pied button")?.textContent).toBe("Fermer le menu — esc");
		expect(el.querySelector(".nf-slash__pied button")?.getAttribute("type")).toBe("button");
	});

	it("items en options : id unique, rôle, position dans la liste, sélection, coche du type courant", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu("", "titre2"));
		const tous = options(popover.el);
		expect(tous).toHaveLength(catalogue.length);
		expect(new Set(tous.map((o) => o.id)).size).toBe(tous.length);
		expect(tous[0]?.id).toBe("nf-slash-test-o0");
		for (const [i, option] of tous.entries()) {
			expect(option.getAttribute("aria-posinset"), `option ${i}`).toBe(String(i + 1));
			expect(option.getAttribute("aria-setsize")).toBe(String(catalogue.length));
			expect(option.getAttribute("aria-selected")).toBe(i === 0 ? "true" : "false");
		}
		expect([...popover.el.querySelectorAll('[aria-checked="true"]')].map((o) => o.querySelector(".nf-slash__libelle")?.textContent)).toEqual(["Titre 2"]);
		expect(popover.el.querySelectorAll(".nf-slash__coche")).toHaveLength(1);
		// Sans type courant, rien n'est coché.
		popover.afficher(contenu(""));
		expect(popover.el.querySelectorAll('[aria-checked]')).toHaveLength(0);
	});

	it("libellé, sous-libellé et raccourci markdown à droite de chaque item", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu(""));
		const h2 = popover.el.querySelector("#nf-slash-test-o2");
		expect(h2?.querySelector(".nf-slash__libelle")?.textContent).toBe("Titre 2");
		expect(h2?.querySelector(".nf-slash__sous-libelle")?.textContent).toBe("Transformer en");
		expect(h2?.querySelector("kbd.nf-slash__raccourci")?.textContent).toBe("##");
		expect(h2?.querySelector(".nf-slash__raccourci")?.getAttribute("aria-hidden")).toBe("true");
		// Dernier enfant de l'item : le raccourci est bien « à droite ».
		expect(h2?.lastElementChild?.classList.contains("nf-slash__raccourci")).toBe(true);
		expect(popover.el.querySelector("#nf-slash-test-o1")?.querySelector(".nf-slash__raccourci")?.textContent).toBe("#");
		expect(popover.el.querySelector("#nf-slash-test-o7")?.querySelector("kbd.nf-slash__raccourci")?.textContent).toBe("```button");
	});

	it("sans filtre : groupes en en-têtes non sélectionnables, dans l'ordre du catalogue", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu(""));
		const entetes = [...popover.el.querySelectorAll(".nf-slash__entete")].map((e) => e.textContent);
		expect(entetes).toEqual(["Titres", "Listes", "Blocs stylés", "Médias", "Divers"]);
		for (const groupe of popover.el.querySelectorAll('[role="group"]')) {
			expect(groupe.getAttribute("aria-labelledby"), groupe.textContent ?? "").toBe(groupe.querySelector(".nf-slash__entete")?.id);
		}
		// Sous un en-tête de groupe, le groupe n'est pas répété en sous-libellé.
		const bouton = popover.el.querySelector("#nf-slash-test-o7");
		expect(bouton?.querySelector(".nf-slash__sous-libelle")).toBeNull();
	});

	it("état filtré : un en-tête « Résultats filtrés », plus de groupes, le groupe en sous-libellé des items d'insertion", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu("ti"));
		const visibles = items("ti");
		expect(visibles.length).toBeGreaterThan(3);
		expect([...popover.el.querySelectorAll(".nf-slash__entete")].map((e) => e.textContent)).toEqual(["Résultats filtrés"]);
		expect(popover.el.querySelectorAll('[role="group"]')).toHaveLength(1);
		expect(options(popover.el).map((o) => o.querySelector(".nf-slash__libelle")?.textContent)).toEqual(visibles.map((i) => i.label));
		for (const [i, item] of visibles.entries()) {
			const attendu = item.categorieTransformer ?? item.groupe;
			expect(options(popover.el)[i]?.querySelector(".nf-slash__sous-libelle")?.textContent, item.id).toBe(attendu);
		}
	});
});

describe("PopoverSlash — sélection et placement", () => {
	it("la sélection suit selectionner : classe, aria-selected ; les autres options sont désélectionnées", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu(""));
		expect(selectionne(popover.el)).toBe("nf-slash-test-o0");
		popover.selectionner(3);
		expect(selectionne(popover.el)).toBe("nf-slash-test-o3");
		expect(popover.el.querySelectorAll(".nf-slash__item--selectionne")).toHaveLength(1);
		expect(popover.el.querySelector(".nf-slash__item--selectionne")?.id).toBe("nf-slash-test-o3");
		popover.selectionner(0);
		expect(popover.el.querySelector(".nf-slash__item--selectionne")?.id).toBe("nf-slash-test-o0");
	});

	it("réafficher un autre contenu replace la sélection sur l'item demandé", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu(""));
		popover.selectionner(5);
		popover.afficher(contenu("titre", "titre2", 1));
		expect(selectionne(popover.el)).toBe("nf-slash-test-o1");
		expect(options(popover.el).map((o) => o.textContent)).toHaveLength(3);
	});

	it("sans résultat : une ligne « Aucun résultat », aucune option, rien de sélectionné", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu("zzz"));
		expect(popover.el.querySelector(".nf-slash__vide")?.textContent).toBe("Aucun résultat");
		expect(options(popover.el)).toHaveLength(0);
		expect(selectionne(popover.el)).toBeNull();
	});

	it("invisible tant qu'elle n'est pas placée, visible et positionnée après placer ; masquable", () => {
		const { popover } = ouvrir();
		expect(popover.el.classList.contains("nf-slash--invisible")).toBe(true);
		popover.placer(120, 240);
		expect(popover.el.classList.contains("nf-slash--invisible")).toBe(false);
		expect(popover.el.style.left).toBe("120px");
		expect(popover.el.style.top).toBe("240px");
		popover.masquer();
		expect(popover.el.classList.contains("nf-slash--invisible")).toBe(true);
	});

	it("detruire retire la popover du document", () => {
		const { popover } = ouvrir();
		expect(document.body.querySelectorAll(".nf-slash")).toHaveLength(1);
		popover.detruire();
		expect(document.body.querySelectorAll(".nf-slash")).toHaveLength(0);
		popover.detruire();
		expect(document.body.querySelectorAll(".nf-slash")).toHaveLength(0);
	});
});

describe("PopoverSlash — pointeur", () => {
	function pointer(cible: Element, type: string): MouseEvent {
		const evenement = new MouseEvent(type, { bubbles: true, cancelable: true });
		cible.dispatchEvent(evenement);
		return evenement;
	}

	it("clic sur un item → exécuter cet item ; un clic ailleurs dans la popover n'exécute rien", () => {
		const { popover, rappels } = ouvrir();
		popover.afficher(contenu("h2"));
		pointer(popover.el.querySelector("#nf-slash-test-o0")!, "click");
		expect(rappels.executer).toHaveBeenCalledTimes(1);
		expect(vi.mocked(rappels.executer).mock.calls[0]?.[0].id).toBe("h2");
		pointer(popover.el.querySelector(".nf-slash__entete")!, "click");
		expect(rappels.executer).toHaveBeenCalledTimes(1);
	});

	it("mousedown dans la popover est annulé : le focus reste dans l'éditeur", () => {
		const { popover } = ouvrir();
		popover.afficher(contenu(""));
		const evenement = pointer(popover.el.querySelector("#nf-slash-test-o0")!, "mousedown");
		expect(evenement.defaultPrevented).toBe(true);
	});

	it("le pied « Fermer le menu — esc » ferme", () => {
		const { popover, rappels } = ouvrir();
		popover.afficher(contenu(""));
		pointer(popover.el.querySelector(".nf-slash__fermer")!, "click");
		expect(rappels.fermer).toHaveBeenCalledTimes(1);
		expect(rappels.executer).not.toHaveBeenCalled();
	});

	it("survoler un item appelle survoler(index) une seule fois par item, jamais pour l'item sélectionné", () => {
		const { popover, rappels } = ouvrir();
		popover.afficher(contenu(""));
		const troisieme = popover.el.querySelector("#nf-slash-test-o2")!;
		pointer(troisieme.querySelector(".nf-slash__libelle")!, "pointermove");
		pointer(troisieme, "pointermove");
		expect(rappels.survoler).toHaveBeenCalledTimes(1);
		expect(vi.mocked(rappels.survoler).mock.calls[0]).toEqual([2]);
		pointer(popover.el.querySelector("#nf-slash-test-o0")!, "pointermove");
		pointer(popover.el.querySelector(".nf-slash__pied")!, "pointermove");
		expect(rappels.survoler).toHaveBeenCalledTimes(1);
		// La sélection suit : revenir sur un item déjà survolé est un nouveau survol.
		popover.selectionner(2);
		pointer(popover.el.querySelector("#nf-slash-test-o0")!, "pointermove");
		expect(rappels.survoler).toHaveBeenCalledTimes(2);
		expect(vi.mocked(rappels.survoler).mock.calls[1]).toEqual([0]);
	});
});

describe("PopoverSlash — région vivante", () => {
	it("annonce dans une région status polite : immédiatement à la première annonce", () => {
		const { popover } = ouvrir();
		const region = popover.el.querySelector(".nf-slash__annonce");
		expect(region?.getAttribute("role")).toBe("status");
		expect(region?.getAttribute("aria-live")).toBe("polite");
		expect(DELAI_ANNONCE).toBeGreaterThan(100);
		popover.annoncer("Menu de commandes. 21 résultats.");
		expect(region?.textContent).toBe("Menu de commandes. 21 résultats.");
	});

	it("throttle : les annonces rapprochées sont différées, la dernière gagne ; un texte identique n'est pas réécrit", () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		const { popover } = ouvrir();
		const region = popover.el.querySelector(".nf-slash__annonce")!;
		popover.annoncer("un");
		popover.annoncer("deux");
		popover.annoncer("trois");
		expect(region.textContent).toBe("un");
		vi.advanceTimersByTime(DELAI_ANNONCE - 1);
		expect(region.textContent).toBe("un");
		vi.advanceTimersByTime(1);
		expect(region.textContent).toBe("trois");
		// Après le délai, l'annonce repasse immédiatement.
		vi.advanceTimersByTime(DELAI_ANNONCE);
		popover.annoncer("quatre");
		expect(region.textContent).toBe("quatre");
	});

	it("detruire annule l'annonce en attente", () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
		const { popover } = ouvrir();
		const region = popover.el.querySelector(".nf-slash__annonce");
		popover.annoncer("un");
		popover.annoncer("deux");
		popover.detruire();
		expect(vi.getTimerCount()).toBe(0);
		vi.advanceTimersByTime(DELAI_ANNONCE * 2);
		expect(region?.textContent).toBe("un");
	});
});

describe("libellés français de la popover", () => {
	it("toutes les clés utilisées existent dans i18n", () => {
		for (const cle of ["menu.titre", "slash.entete.filtres", "slash.aucunResultat", "slash.pied.fermer"]) {
			expect(t(cle), cle).not.toBe(cle);
		}
		expect(t("slash.pied.fermer")).toBe("Fermer le menu — esc");
	});
});
