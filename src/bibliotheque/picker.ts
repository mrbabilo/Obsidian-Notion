/**
 * Bibliothèque d'images (tâche 17) : la grille de sélection et la modal, plus les deux gestes
 * de sortie (insérer au curseur, définir la bannière de la note active).
 *
 * Découpage identique à la popover du menu slash (8b) : la construction DOM est une fonction
 * **pure** attachée à un conteneur quelconque — testable en jsdom sans Obsidian — et la `Modal`
 * d'Obsidian n'est qu'un mince hôte qui fournit son `contentEl` et son titre. ARIA dans la
 * continuité de la popover : `role="listbox"` nommée, items `role="option"`, navigation clavier
 * (flèches pour parcourir, Entrée pour choisir, Échap laissé à la modal).
 */
import { MarkdownView, Modal, Notice, type App } from "obsidian";
import { definirBanniere, filtrerImages, listerImages, type ImageInfo } from "./index";
import { t } from "../i18n";

/** Ce que fait le choix d'une image : « inserer » colle un embed au curseur, « banniere » écrit la propriété. */
export type ModeBibliotheque = "inserer" | "banniere";

export interface OptionsGrilleImages {
	mode: ModeBibliotheque;
	images: readonly ImageInfo[];
	/** Chemin d'aperçu d'une image (`app.vault.getResourcePath` en production, injection en test). */
	resourcePath?: (image: ImageInfo) => string;
	onChoix: (image: ImageInfo) => void;
}

/** Taille lisible en français : octets sous 1 Ko, puis Ko, puis Mo (arrondi entier, suffisant pour un choix). */
function formaterTaille(octets: number): string {
	if (octets >= 1_048_576) return `${Math.round(octets / 1_048_576)} Mo`;
	if (octets >= 1024) return `${Math.round(octets / 1024)} Ko`;
	return `${octets} o`;
}

/**
 * La grille de la bibliothèque dans `conteneur` : un champ de recherche au-dessus d'une listbox
 * nommée, une option par image (vignette, nom, taille), une région `role="status"` qui annonce le
 * nombre de résultats (continuité 8b), le message « aucune image » **hors** de la listbox (un
 * enfant non-option y est invalide ARIA). La saisie refiltre au fil de l'eau (`filtrerImages`,
 * pur) ; les flèches parcourent la liste — depuis la recherche, ArrowDown descend dans la première
 * option, depuis la première option ArrowUp remonte à la recherche, horizontalement la boucle se
 * referme aux extrémités — Entrée choisit l'option ciblée (à défaut, la première) et Échap est
 * laissé à la modal hôte. `aria-selected` suit le focus, chaque option porte sa position
 * (`aria-posinset`/`aria-setsize`). Renvoie le champ de recherche (la modal hôte y pose le focus).
 * Les chemins d'aperçus sont résolus **une seule fois par image** (cache par chemin : refiltrer ne
 * relance pas les requêtes d'aperçus).
 */
export function creerGrilleImages(conteneur: HTMLElement, options: OptionsGrilleImages): { recherche: HTMLInputElement } {
	const versRessource = options.resourcePath ?? ((image: ImageInfo) => image.chemin);
	const cacheRessources = new Map<string, string>();
	const resoudre = (image: ImageInfo): string => {
		let chemin = cacheRessources.get(image.chemin);
		if (chemin === undefined) {
			chemin = versRessource(image);
			cacheRessources.set(image.chemin, chemin);
		}
		return chemin;
	};

	const recherche = conteneur.ownerDocument.createElement("input");
	recherche.type = "search";
	recherche.className = "nf-biblio-recherche";
	recherche.placeholder = t("bibliotheque.recherche");
	recherche.setAttribute("aria-label", t("bibliotheque.recherche"));

	const statut = conteneur.ownerDocument.createElement("div");
	statut.setAttribute("role", "status");
	statut.className = "nf-biblio-statut";

	const boite = conteneur.ownerDocument.createElement("div");
	boite.className = "nf-biblio-grille";
	boite.setAttribute("role", "listbox");
	boite.setAttribute("aria-label", t("bibliotheque.grille.aria"));

	// Le message « aucune image » vit à côté de la listbox, pas dedans (ARIA : une listbox ne
	// contient que des options et des groupes) ; il est simplement montré/caché.
	const vide = conteneur.ownerDocument.createElement("div");
	vide.className = "nf-biblio-vide";
	vide.textContent = t("bibliotheque.aucune");

	conteneur.append(recherche, statut, boite, vide);

	const rendre = (): void => {
		const visibles = filtrerImages(options.images, recherche.value);
		boite.replaceChildren();
		vide.hidden = visibles.length > 0;
		statut.textContent =
			visibles.length === 0
				? t("bibliotheque.aria.sansResultat")
				: visibles.length === 1
					? t("bibliotheque.aria.resultat")
					: t("bibliotheque.aria.resultats", { n: visibles.length });
		visibles.forEach((image, rang) => {
			const option = conteneur.ownerDocument.createElement("button");
			option.type = "button";
			option.className = "nf-biblio-option";
			option.setAttribute("role", "option");
			option.setAttribute("aria-selected", "false");
			option.setAttribute("aria-posinset", String(rang + 1));
			option.setAttribute("aria-setsize", String(visibles.length));
			// Tabindex itinérant : une seule option dans l'ordre des Tab, les flèches prennent le relais.
			option.tabIndex = rang === 0 ? 0 : -1;

			const vignette = conteneur.ownerDocument.createElement("img");
			vignette.className = "nf-biblio-vignette";
			vignette.src = resoudre(image);
			vignette.alt = image.nom;
			vignette.loading = "lazy";

			const nom = conteneur.ownerDocument.createElement("span");
			nom.className = "nf-biblio-nom";
			nom.textContent = image.nom;

			const taille = conteneur.ownerDocument.createElement("span");
			taille.className = "nf-biblio-taille";
			taille.textContent = formaterTaille(image.taille);

			option.append(vignette, nom, taille);
			option.addEventListener("click", () => options.onChoix(image));
			// `aria-selected` suit le focus (8b le fait pour l'item sélectionné de la popover).
			option.addEventListener("focus", () => {
				for (const autre of boite.querySelectorAll<HTMLElement>('[role="option"]')) {
					autre.setAttribute("aria-selected", String(autre === option));
				}
			});
			option.addEventListener("keydown", (evenement) => {
				const items = [...boite.querySelectorAll<HTMLElement>('[role="option"]')];
				const rang = items.indexOf(option);
				let cible: number | null = null;
				// Horizontalement, la boucle se referme aux extrémités.
				if (evenement.key === "ArrowRight") cible = (rang + 1) % items.length;
				if (evenement.key === "ArrowLeft") cible = (rang - 1 + items.length) % items.length;
				if (evenement.key === "ArrowDown") cible = (rang + 1) % items.length;
				// Verticalement, remonter depuis la première option rend le focus à la recherche.
				if (evenement.key === "ArrowUp") {
					if (rang === 0) {
						evenement.preventDefault();
						recherche.focus();
						return;
					}
					cible = rang - 1;
				}
				if (cible !== null) {
					evenement.preventDefault();
					const suivante = items[cible]!;
					suivante.tabIndex = 0;
					option.tabIndex = -1;
					suivante.focus();
					return;
				}
				// Entrée et Espace : le `<button>` activerait le clic nativement dans un navigateur, mais
				// rien ne le garantit partout — posé explicitement (idempotent avec le natif). Toute
				// autre touche (Échap en particulier) traverse vers la modal hôte.
				if (evenement.key === "Enter" || evenement.key === " ") {
					evenement.preventDefault();
					options.onChoix(image);
				}
			});
			boite.append(option);
		});
	};

	// Depuis la recherche : ArrowDown descend dans la première option, Entrée choisit l'option
	// ciblée (à défaut, la première) — même dialogue clavier que l'input de la popover 8b.
	recherche.addEventListener("keydown", (evenement) => {
		if (evenement.key === "ArrowDown") {
			evenement.preventDefault();
			boite.querySelector<HTMLElement>('[role="option"]')?.focus();
			return;
		}
		if (evenement.key === "Enter") {
			evenement.preventDefault();
			const ciblee =
				boite.querySelector<HTMLElement>('[role="option"][aria-selected="true"]') ??
				boite.querySelector<HTMLElement>('[role="option"]');
			ciblee?.click();
		}
	});

	recherche.addEventListener("input", rendre);
	rendre();
	return { recherche };
}

/** Chemin d'aperçu réel d'une image du coffre (`app://…`) ; un chemin disparu donne une chaîne vide. */
function cheminRessource(app: App, chemin: string): string {
	try {
		const fichier = app.vault.getAbstractFileByPath(chemin);
		return fichier === null ? "" : app.vault.getResourcePath(fichier as import("obsidian").TFile);
	} catch {
		return "";
	}
}

/**
 * La modal hôte de la bibliothèque : titre nommé d'après le **mode** (pas de geste ambigu — le
 * titre dit ce que fera le choix), grille alimentée par `listerImages` sur le dossier réglé,
 * aperçus par `getResourcePath`. Le choix exécute `onChoix` **puis** ferme : un échec du geste
 * (notice) n'est pas masqué par une modal restée ouverte, et la fermeture est toujours effective.
 */
export class ModalBibliotheque extends Modal {
	private readonly dossier: string;
	private readonly mode: ModeBibliotheque;
	private readonly onChoix: (image: ImageInfo) => void;

	constructor(app: App, options: { dossier: string; mode: ModeBibliotheque; onChoix: (image: ImageInfo) => void }) {
		super(app);
		this.dossier = options.dossier;
		this.mode = options.mode;
		this.onChoix = options.onChoix;
	}

	onOpen(): void {
		this.titleEl.setText(t(this.mode === "inserer" ? "bibliotheque.mode.inserer" : "bibliotheque.mode.banniere"));
		this.modalEl.addClass("nf-bibliotheque");
		const { recherche } = creerGrilleImages(this.contentEl, {
			mode: this.mode,
			images: listerImages(this.app, this.dossier),
			resourcePath: (image) => cheminRessource(this.app, image.chemin),
			onChoix: (image) => {
				this.onChoix(image);
				this.close();
			},
		});
		// Le focus initial va à la recherche, comme l'input de la popover 8b.
		recherche.focus();
	}
}

/**
 * « Insérer une illustration » : colle l'embed wiki `![[chemin]]` au curseur de la note ouverte en
 * édition. Les gardes reprennent celles de l'insertion des modèles (tâche 4) : pas d'éditeur ou
 * note en lecture → notice et rien d'écrit.
 */
export async function insererIllustration(app: App, chemin: string): Promise<void> {
	const vue = app.workspace.getActiveViewOfType(MarkdownView);
	if (!vue) {
		new Notice(t("bibliotheque.sansEditeur"));
		return;
	}
	if (vue.getMode() !== "source") {
		new Notice(t("bibliotheque.modeLecture"));
		return;
	}
	vue.editor.replaceSelection(`![[${chemin}]]`);
}

/**
 * « Définir comme bannière » : écrit la propriété `banner` de la note ouverte (l'affichage de la
 * bannière reste l'affaire du plugin/banner du coffre — nous ne faisons qu'écrire la propriété,
 * décision de design). Pas de note ouverte → notice ; la garde Markdown de `definirBanniere`
 * répond pour les cartes de canvas et YAML cassé.
 */
export async function definirBanniereNoteActive(app: App, chemin: string): Promise<void> {
	const vue = app.workspace.getActiveViewOfType(MarkdownView);
	if (!vue || !vue.file) {
		new Notice(t("bibliotheque.sansNote"));
		return;
	}
	await definirBanniere(app, vue.file, chemin);
}
