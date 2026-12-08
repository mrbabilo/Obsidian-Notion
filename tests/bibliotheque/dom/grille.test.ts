/**
 * Grille et modal de la bibliothèque d'images (tâche 17).
 *
 * La grille est construite par une fonction DOM pure (`creerGrilleImages`), testable dans un
 * conteneur quelconque — même découpage que la popover du menu slash (8b) : la `Modal` d'Obsidian
 * ne fait que fournir son `contentEl`. Navigation clavier et ARIA dans la continuité de la popover
 * (`role="listbox"` nommé, `role="option"`). Le contrat CSS est épinglé en texte sur `styles.css`
 * (leçon T15/T16 : jsdom ne calcule pas la cascade).
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { App, TFile } from "obsidian";
import { creerGrilleImages, ModalBibliotheque, type ModeBibliotheque } from "../../../src/bibliotheque/picker";
import type { ImageInfo } from "../../../src/bibliotheque/index";
import { t } from "../../../src/i18n";

const CSS = readFileSync("styles.css", "utf8");

const IMAGES: ImageInfo[] = [
	{ chemin: "B/alpha.png", nom: "alpha.png", taille: 512 },
	{ chemin: "B/beta.jpg", nom: "beta.jpg", taille: 2048 },
	{ chemin: "B/gamma.webp", nom: "gamma.webp", taille: 1_500_000 },
];

/** Construit une grille de test et rend son contenu lisible. */
function construire(options?: Partial<{ mode: ModeBibliotheque; images: readonly ImageInfo[]; onChoix: (i: ImageInfo) => void }>) {
	const conteneur = document.createElement("div");
	document.body.append(conteneur);
	const onChoix = vi.fn();
	creerGrilleImages(conteneur, {
		mode: "inserer",
		images: IMAGES,
		resourcePath: (image) => `app://ressources/${image.chemin}`,
		onChoix,
		...options,
	});
	const recherche = conteneur.querySelector<HTMLInputElement>("input");
	const boite = conteneur.querySelector<HTMLElement>('[role="listbox"]');
	const options_ = () => [...(boite?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
	return { conteneur, recherche: recherche!, boite: boite!, options: options_, onChoix };
}

afterEach(() => {
	document.body.replaceChildren();
});

describe("grille d'images (tâche 17)", () => {
	it("une option par image : vignette avec le chemin de ressource, nom, taille lisible", () => {
		const { options } = construire();
		expect(options()).toHaveLength(3);
		const [alpha] = options();
		expect(alpha!.querySelector("img")!.getAttribute("src")).toBe("app://ressources/B/alpha.png");
		expect(alpha!.textContent).toContain("alpha.png");
		expect(alpha!.textContent).toContain("512 o");
		expect(options()[1]!.textContent).toContain("2 Ko");
		expect(options()[2]!.textContent).toContain("1 Mo");
	});

	it("listbox nommée (continuité ARIA de 8b) : conteneur `role=listbox` avec son libellé, items `role=option`", () => {
		const { boite, options } = construire();
		expect(boite.getAttribute("role")).toBe("listbox");
		expect(boite.getAttribute("aria-label")).toBe(t("bibliotheque.grille.aria"));
		for (const option of options()) expect(option.getAttribute("role")).toBe("option");
	});

	it("tabindex itinérant : seule la première option est atteignable au Tab, les flèches prennent le relais", () => {
		const { options } = construire();
		expect(options().map((o) => o.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
	});

	it("la recherche filtre les options au fil de la saisie (sous-chaîne insensible à la casse)", () => {
		const { recherche, options } = construire();
		recherche.value = "BETA";
		recherche.dispatchEvent(new Event("input"));
		expect(options().map((o) => o.textContent?.trim())).toHaveLength(1);
		expect(options()[0]!.textContent).toContain("beta.jpg");
	});

	it("aucun résultat : le message « aucune image » est affiché, pas d'option", () => {
		const { recherche, options, boite } = construire();
		recherche.value = "inexistant";
		recherche.dispatchEvent(new Event("input"));
		expect(options()).toHaveLength(0);
		expect(boite.textContent).toContain(t("bibliotheque.aucune"));
	});

	it("clic : l'image choisie arrive à onChoix", () => {
		const { options, onChoix } = construire();
		options()[2]!.click();
		expect(onChoix).toHaveBeenCalledWith(IMAGES[2]);
	});

	it("Entrée sur l'option ciblée choisit l'image ; Échap n'est pas intercepté (la modal ferme)", () => {
		const { options, onChoix } = construire();
		options()[0]!.focus();
		options()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		expect(onChoix).toHaveBeenCalledWith(IMAGES[0]);
	});

	it("les flèches déplacent le focus dans la liste (droite/bas suivante, gauche/haut précédente, en bouclant)", () => {
		const { options } = construire();
		options()[0]!.focus();
		options()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
		expect(document.activeElement).toBe(options()[1]);
		options()[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
		expect(document.activeElement).toBe(options()[2]);
		options()[2]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
		expect(document.activeElement).toBe(options()[0]);
		options()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
		expect(document.activeElement).toBe(options()[2]);
	});

	it("sans image : le message « aucune image » dès l'ouverture, pas d'option", () => {
		const { options, boite } = construire({ images: [] });
		expect(options()).toHaveLength(0);
		expect(boite.textContent).toContain(t("bibliotheque.aucune"));
	});

	it("contrat CSS : la grille et la modal existent dans styles.css (jsdom ne calcule pas la cascade)", () => {
		expect(CSS).toContain(".nf-bibliotheque");
		expect(CSS).toContain(".nf-biblio-grille");
		expect(CSS).toContain(".nf-biblio-vignette");
	});
});

// ───────────────────────── ModalBibliotheque ─────────────────────────

/** Faux app : getFiles (coffre), getAbstractFileByPath + getResourcePath (aperçus). */
function creerAppBibliotheque(chemins: string[]): App {
	const fichiers = new Map(
		chemins.map((c) => {
			const nom = c.split("/").pop()!;
			return [
				c,
				{ path: c, name: nom, extension: nom.includes(".") ? nom.split(".").pop()! : "", stat: { size: 100, ctime: 0, mtime: 0 } } as TFile,
			] as const;
		}),
	);
	return {
		vault: {
			getFiles: () => [...fichiers.values()],
			getAbstractFileByPath: (chemin: string) => fichiers.get(chemin) ?? null,
			getResourcePath: (f: TFile) => `app://vignette/${f.path}`,
		},
	} as unknown as App;
}

describe("ModalBibliotheque (tâche 17)", () => {
	it("l'ouverture liste les images du dossier réglé (grille alimentée par listerImages)", () => {
		const app = creerAppBibliotheque(["B/alpha.png", "Autre/hors.png", "B/note.md"]);
		const modal = new ModalBibliotheque(app, { dossier: "B", mode: "inserer", onChoix: () => {} });
		modal.open();
		const options = modal.contentEl.querySelectorAll('[role="option"]');
		expect(options).toHaveLength(1);
		expect(options[0]!.textContent).toContain("alpha.png");
	});

	it("le titre porte le mode (pas de geste ambigu : le titre nomme ce que fera le choix)", () => {
		const app = creerAppBibliotheque(["B/alpha.png"]);
		const inserer = new ModalBibliotheque(app, { dossier: "B", mode: "inserer", onChoix: () => {} });
		inserer.open();
		expect(inserer.titleEl.textContent).toBe(t("bibliotheque.mode.inserer"));
		const banniere = new ModalBibliotheque(app, { dossier: "B", mode: "banniere", onChoix: () => {} });
		banniere.open();
		expect(banniere.titleEl.textContent).toBe(t("bibliotheque.mode.banniere"));
	});

	it("les vignettes passent par app.vault.getResourcePath (aperçu réel du coffre)", () => {
		const app = creerAppBibliotheque(["B/alpha.png"]);
		const modal = new ModalBibliotheque(app, { dossier: "B", mode: "inserer", onChoix: () => {} });
		modal.open();
		const image = modal.contentEl.querySelector<HTMLImageElement>('[role="option"] img');
		expect(image!.getAttribute("src")).toBe("app://vignette/B/alpha.png");
	});

	it("choisir une image appelle onChoix puis ferme la modal", () => {
		const onChoix = vi.fn();
		const app = creerAppBibliotheque(["B/alpha.png"]);
		const modal = new ModalBibliotheque(app, { dossier: "B", mode: "inserer", onChoix });
		modal.open();
		modal.contentEl.querySelector<HTMLElement>('[role="option"]')!.click();
		expect(onChoix).toHaveBeenCalledWith({ chemin: "B/alpha.png", nom: "alpha.png", taille: 100 });
		// `ouvert` est l'état du mock de Modal (le vrai n'expose pas ce drapeau) : lecture castée.
		expect((modal as unknown as { ouvert: boolean }).ouvert).toBe(false);
	});

	it("un dossier sans image : le message « aucune image » est affiché dès l'ouverture", () => {
		const app = creerAppBibliotheque(["Autre/hors.png"]);
		const modal = new ModalBibliotheque(app, { dossier: "B", mode: "inserer", onChoix: () => {} });
		modal.open();
		expect(modal.contentEl.querySelector('[role="option"]')).toBeNull();
		expect(modal.contentEl.textContent).toContain(t("bibliotheque.aucune"));
	});
});
