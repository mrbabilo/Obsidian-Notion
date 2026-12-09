/**
 * Menu de la page (v1.x — la candidate de l'étude UI, § Menu « … » de page) : chez Notion, le
 * menu de page est lui-même une palette de commandes filtrable (« Rechercher des actions… »)
 * avec un pied de métadonnées vivantes. Ici : une `Modal` d'Obsidian ouverte par commande ou par
 * l'icône de ruban, qui agit sur la note active.
 *
 * Découpage identique à la grille d'images (tâche 17) : la construction DOM est une fonction
 * **pure** attachée à un conteneur quelconque — testable en jsdom sans Obsidian — et la `Modal`
 * n'est qu'un mince hôte. Le filtrage réutilise le filtre générique du menu slash
 * (`src/slash/filtre.ts`) ; ARIA en continuité : listbox nommée, options `role="option"`, région
 * `role="status"`, même dialogue clavier (flèches, Entrée exécute, Échap laissé à la modal hôte).
 */
import { Modal, Notice, setIcon, type App, type TFile } from "obsidian";
import { t } from "../i18n";
import { filtrerItems } from "../slash/filtre";
import { compterTexte, formaterHorodatage, textePied } from "./metadonnees";
import { executerActionPage } from "./gestes";
import { construireRegistre, type ActionPage } from "./registre";

/** Une action prête à afficher : celle du registre, avec son geste branché. */
export type ActionExecutable = ActionPage & { executer: () => Promise<void> | void };

export interface OptionsMenuPage {
	/** Actions à afficher, déjà filtrables (le filtre lit `label` et `motsCles`). */
	actions: readonly ActionExecutable[];
	/** Ligne du pied (métadonnées vivantes), posée telle quelle. */
	pied: string;
}

/**
 * Le menu de la page dans `conteneur` : un champ de recherche au-dessus d'une listbox nommée
 * (une option par action : icône, libellé ; l'action destructive marquée), une région
 * `role="status"` qui annonce le nombre de résultats, le message « aucune action » **hors** de
 * la listbox (ARIA : une listbox ne contient que des options) et la ligne du pied. Renvoie le
 * champ de recherche (l'hôte y pose le focus) et le pied (l'hôte peut le compléter après lecture
 * du fichier, la ligne arrivant avant).
 */
export function creerMenuPage(conteneur: HTMLElement, options: OptionsMenuPage): { recherche: HTMLInputElement; pied: HTMLElement } {
	const doc = conteneur.ownerDocument;

	const recherche = doc.createElement("input");
	recherche.type = "search";
	recherche.className = "nf-menu-page__recherche";
	recherche.placeholder = t("menuPage.recherche");
	recherche.setAttribute("aria-label", t("menuPage.recherche"));

	const statut = doc.createElement("div");
	statut.setAttribute("role", "status");
	statut.className = "nf-menu-page__statut";

	const boite = doc.createElement("div");
	boite.className = "nf-menu-page__liste";
	boite.setAttribute("role", "listbox");
	boite.setAttribute("aria-label", t("menuPage.grille.aria"));

	const vide = doc.createElement("div");
	vide.className = "nf-menu-page__vide";
	vide.textContent = t("menuPage.aucune");

	const pied = doc.createElement("div");
	pied.className = "nf-menu-page__pied";
	pied.textContent = options.pied;

	conteneur.append(recherche, statut, boite, vide, pied);

	const rendre = (): void => {
		const visibles = filtrerItems(options.actions, recherche.value).visibles;
		boite.replaceChildren();
		vide.hidden = visibles.length > 0;
		statut.textContent =
			visibles.length === 0
				? t("menuPage.aria.sansResultat")
				: visibles.length === 1
					? t("menuPage.aria.resultat")
					: t("menuPage.aria.resultats", { n: visibles.length });
		visibles.forEach((action, rang) => {
			const option = doc.createElement("button");
			option.type = "button";
			option.className = action.danger ? "nf-menu-page__option nf-menu-page__option--danger" : "nf-menu-page__option";
			option.setAttribute("role", "option");
			option.setAttribute("aria-selected", "false");
			option.setAttribute("aria-posinset", String(rang + 1));
			option.setAttribute("aria-setsize", String(visibles.length));
			// Tabindex itinérant : une seule option dans l'ordre des Tab, les flèches prennent le relais.
			option.tabIndex = rang === 0 ? 0 : -1;

			const icone = doc.createElement("span");
			icone.className = "nf-menu-page__icone";
			setIcon(icone, action.icone);
			icone.setAttribute("aria-hidden", "true");

			const libelle = doc.createElement("span");
			libelle.className = "nf-menu-page__libelle";
			libelle.textContent = action.label;

			option.append(icone, libelle);
			option.addEventListener("click", () => void action.executer());
			// `aria-selected` suit le focus (même dialogue que la grille d'images).
			option.addEventListener("focus", () => {
				for (const autre of boite.querySelectorAll<HTMLElement>('[role="option"]')) {
					autre.setAttribute("aria-selected", String(autre === option));
				}
			});
			option.addEventListener("keydown", (evenement) => {
				const items = [...boite.querySelectorAll<HTMLElement>('[role="option"]')];
				const rang2 = items.indexOf(option);
				let cible: number | null = null;
				if (evenement.key === "ArrowDown") cible = (rang2 + 1) % items.length;
				// Remonter depuis la première option rend le focus à la recherche.
				if (evenement.key === "ArrowUp") {
					if (rang2 === 0) {
						evenement.preventDefault();
						recherche.focus();
						return;
					}
					cible = rang2 - 1;
				}
				if (cible !== null) {
					evenement.preventDefault();
					const suivante = items[cible]!;
					suivante.tabIndex = 0;
					option.tabIndex = -1;
					suivante.focus();
					return;
				}
				// Entrée et Espace : posé explicitement (idempotent avec le `<button>` natif). Toute
				// autre touche (Échap en particulier) traverse vers la modal hôte.
				if (evenement.key === "Enter" || evenement.key === " ") {
					evenement.preventDefault();
					void action.executer();
				}
			});
			boite.append(option);
		});
	};

	// Depuis la recherche : ArrowDown descend dans la première option, Entrée exécute l'option
	// ciblée (à défaut, la première) — le dialogue de la grille d'images et de la popover 8b.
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
	return { recherche, pied };
}

/** La modal hôte : titrée, elle construit le menu branché sur la note reçue. */
export class ModalMenuPage extends Modal {
	private readonly fichier: TFile;

	constructor(app: App, fichier: TFile) {
		super(app);
		this.fichier = fichier;
	}

	onOpen(): void {
		this.titleEl.setText(t("menuPage.titre"));
		this.modalEl.addClass("nf-menu-page");
		const actions: ActionExecutable[] = construireRegistre().map((action) => ({
			...action,
			executer: () => executerActionPage(this.app, this.fichier, action.id),
		}));
		const { recherche, pied } = creerMenuPage(this.contentEl, {
			actions,
			pied: textePied(formaterHorodatage(this.fichier.stat.mtime), null),
		});
		// Le comptage demande une lecture : la ligne du pied s'enrichit quand elle arrive (une
		// note non Markdown, ou une lecture impossible, garde la date seule).
		if (this.fichier.extension === "md") {
			void this.app.vault
				.cachedRead(this.fichier)
				.then((texte) => {
					pied.textContent = textePied(formaterHorodatage(this.fichier.stat.mtime), compterTexte(texte));
				})
				.catch(() => {});
		}
		// Le focus initial va à la recherche, comme la grille d'images et la popover 8b.
		recherche.focus();
	}
}

/**
 * Ouvre le menu de la note active (commande et icône de ruban). Pas de note ouverte (ou une vue
 * sans fichier) → notice, rien d'ouvert — jamais d'exception.
 */
export function ouvrirMenuPage(app: App): void {
	const fichier = app.workspace.getActiveFile();
	if (fichier === null) {
		new Notice(t("menuPage.sansNote"));
		return;
	}
	new ModalMenuPage(app, fichier).open();
}
