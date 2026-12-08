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
 * nommée, une option par image (vignette, nom, taille). La saisie refiltre au fil de l'eau
 * (`filtrerImages`, pur) ; les flèches déplacent le focus (droite/bas suivante, gauche/haut
 * précédente, en bouclant aux extrémités), Entrée ou un clic choisissent. Échap n'est pas
 * intercepté : la modal hôte ferme déjà. Aucune image : le message dédié, jamais une grille muette.
 */
export function creerGrilleImages(conteneur: HTMLElement, options: OptionsGrilleImages): void {
	const versRessource = options.resourcePath ?? ((image: ImageInfo) => image.chemin);
	const recherche = conteneur.ownerDocument.createElement("input");
	recherche.type = "search";
	recherche.className = "nf-biblio-recherche";
	recherche.placeholder = t("bibliotheque.recherche");
	recherche.setAttribute("aria-label", t("bibliotheque.recherche"));

	const boite = conteneur.ownerDocument.createElement("div");
	boite.className = "nf-biblio-grille";
	boite.setAttribute("role", "listbox");
	boite.setAttribute("aria-label", t("bibliotheque.grille.aria"));

	conteneur.append(recherche, boite);

	const rendre = (): void => {
		const visibles = filtrerImages(options.images, recherche.value);
		boite.replaceChildren();
		if (visibles.length === 0) {
			const vide = conteneur.ownerDocument.createElement("div");
			vide.className = "nf-biblio-vide";
			vide.textContent = t("bibliotheque.aucune");
			boite.append(vide);
			return;
		}
		visibles.forEach((image, rang) => {
			const option = conteneur.ownerDocument.createElement("button");
			option.type = "button";
			option.className = "nf-biblio-option";
			option.setAttribute("role", "option");
			option.setAttribute("aria-selected", "false");
			// Tabindex itinérant : une seule option dans l'ordre des Tab, les flèches prennent le relais.
			option.tabIndex = rang === 0 ? 0 : -1;

			const vignette = conteneur.ownerDocument.createElement("img");
			vignette.className = "nf-biblio-vignette";
			vignette.src = versRessource(image);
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
			option.addEventListener("keydown", (evenement) => {
				const items = [...boite.querySelectorAll<HTMLElement>('[role="option"]')];
				const rang = items.indexOf(option);
				let cible: number | null = null;
				if (evenement.key === "ArrowRight" || evenement.key === "ArrowDown") cible = (rang + 1) % items.length;
				if (evenement.key === "ArrowLeft" || evenement.key === "ArrowUp") cible = (rang - 1 + items.length) % items.length;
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

	recherche.addEventListener("input", rendre);
	rendre();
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
		creerGrilleImages(this.contentEl, {
			mode: this.mode,
			images: listerImages(this.app, this.dossier),
			resourcePath: (image) => cheminRessource(this.app, image.chemin),
			onChoix: (image) => {
				this.onChoix(image);
				this.close();
			},
		});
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
