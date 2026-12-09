import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { creerMenuPage, type ActionExecutable } from "../../src/menu-page/modal";
import { t } from "../../src/i18n";

const CSS = readFileSync("styles.css", "utf8");

/** Quatre actions factices, même forme que le registre réel. */
const ACTIONS: ActionExecutable[] = [
	{ id: "copier-lien", label: "Copier le lien vers la note", motsCles: ["lien"], icone: "link", executer: vi.fn() },
	{ id: "copier-contenu", label: "Copier tout le contenu", motsCles: ["contenu"], icone: "copy", executer: vi.fn() },
	{ id: "dupliquer", label: "Dupliquer la note", motsCles: ["copie"], icone: "files", executer: vi.fn() },
	{ id: "corbeille", label: "Déplacer dans la corbeille", motsCles: ["corbeille"], icone: "trash-2", danger: true, executer: vi.fn() },
];

/** Construit un menu de test et rend son contenu lisible. */
function construire(options?: Partial<{ actions: readonly ActionExecutable[]; pied: string }>) {
	const conteneur = document.createElement("div");
	document.body.append(conteneur);
	creerMenuPage(conteneur, { actions: ACTIONS, pied: "Modifiée le 09/12/2026 14:03 · 3 mots", ...options });
	const recherche = conteneur.querySelector<HTMLInputElement>("input")!;
	const boite = conteneur.querySelector<HTMLElement>('[role="listbox"]')!;
	const options_ = () => [...boite.querySelectorAll<HTMLElement>('[role="option"]')];
	const statut = conteneur.querySelector<HTMLElement>('[role="status"]')!;
	const vide = conteneur.querySelector<HTMLElement>(".nf-menu-page__vide")!;
	const pied = conteneur.querySelector<HTMLElement>(".nf-menu-page__pied")!;
	return { conteneur, recherche, boite, options: options_, statut, vide, pied };
}

function saisir(recherche: HTMLInputElement, valeur: string): void {
	recherche.value = valeur;
	recherche.dispatchEvent(new Event("input"));
}

afterEach(() => {
	document.body.replaceChildren();
});

describe("menu de la page (palette cherchable, comme le menu « … » de Notion)", () => {
	it("une option par action : icône demandée à setIcon, libellé, la corbeille marquée destructive", () => {
		const { options } = construire();
		expect(options()).toHaveLength(4);
		expect(options()[0]!.querySelector(".svg-icon")!.getAttribute("data-icon")).toBe("link");
		expect(options()[0]!.textContent).toContain("Copier le lien vers la note");
		expect(options()[3]!.querySelector(".svg-icon")!.getAttribute("data-icon")).toBe("trash-2");
		expect(options()[3]!.classList.contains("nf-menu-page__option--danger")).toBe(true);
		expect(options()[0]!.classList.contains("nf-menu-page__option--danger")).toBe(false);
	});

	it("le pied de métadonnées est posé tel que reçu", () => {
		const { pied } = construire();
		expect(pied.textContent).toBe("Modifiée le 09/12/2026 14:03 · 3 mots");
	});

	it("la saisie refiltre au fil de l'eau : par mot-clé, positions ARIA à jour", () => {
		const { recherche, options, boite } = construire();
		saisir(recherche, "corbeille");
		expect(options()).toHaveLength(1);
		expect(options()[0]!.getAttribute("aria-posinset")).toBe("1");
		expect(options()[0]!.getAttribute("aria-setsize")).toBe("1");
		expect(boite.getAttribute("aria-label")).toBe(t("menuPage.grille.aria"));
	});

	it("aucun résultat : message montré hors de la listbox et région de statut qui le dit", () => {
		const { recherche, options, vide, statut } = construire();
		saisir(recherche, "impossible");
		expect(options()).toHaveLength(0);
		expect(vide.hidden).toBe(false);
		expect(statut.textContent).toBe(t("menuPage.aria.sansResultat"));
		saisir(recherche, "");
		expect(vide.hidden).toBe(true);
		expect(statut.textContent).toBe(t("menuPage.aria.resultats", { n: 4 }));
	});

	it("un clic sur une option exécute la bonne action", () => {
		const { options } = construire();
		options()[2]!.click();
		expect(ACTIONS[2]!.executer).toHaveBeenCalledTimes(1);
		expect(ACTIONS[0]!.executer).not.toHaveBeenCalled();
	});

	it("depuis la recherche : ArrowDown descend dans la première option, Entrée exécute l'option ciblée (à défaut la première)", () => {
		const { recherche, options } = construire();
		recherche.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
		expect(document.activeElement).toBe(options()[0]);
		options()[1]!.focus(); // la sélection suit le focus (aria-selected), comme la grille d'images
		expect(options()[1]!.getAttribute("aria-selected")).toBe("true");
		saisir(recherche, ""); // refiltrage : la liste est reconstruite, l'option ciblée est la première
		recherche.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		expect(ACTIONS[0]!.executer).toHaveBeenCalledTimes(1);
	});

	it("flèches en boucle dans la liste, et ArrowUp depuis la première option remonte à la recherche", () => {
		const { recherche, options } = construire();
		options()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
		expect(document.activeElement).toBe(options()[1]);
		options()[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
		expect(document.activeElement).toBe(options()[0]);
		options()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
		expect(document.activeElement).toBe(recherche);
	});

	it("Entrée sur une option exécute cette option", () => {
		const { options } = construire();
		options()[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		expect(ACTIONS[1]!.executer).toHaveBeenCalledTimes(1);
	});

	it("contrat CSS épinglé (leçon T15/T16 : jsdom ne calcule pas la cascade)", () => {
		for (const selector of [
			".nf-menu-page .nf-menu-page__recherche",
			".nf-menu-page .nf-menu-page__liste",
			".nf-menu-page .nf-menu-page__option",
			".nf-menu-page .nf-menu-page__option--danger",
			".nf-menu-page .nf-menu-page__icone",
			".nf-menu-page .nf-menu-page__statut",
			".nf-menu-page .nf-menu-page__vide",
			".nf-menu-page .nf-menu-page__pied",
		]) {
			expect(CSS).toContain(selector);
		}
	});
});
