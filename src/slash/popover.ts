/**
 * Popover du menu slash : le DOM seul, sans CodeMirror (l'extension `extension.ts` la pilote).
 *
 * Construite dans le **document reçu** — celui de l'éditeur, donc celui de la fenêtre popout quand
 * l'éditeur y est — et jamais dans le document global. Trois zones :
 *  - la liste (`role="listbox"` nommée « Insérer un bloc ») : en-têtes de groupes, items
 *    (`role="option"`, `aria-selected`, `aria-checked`) avec leur sous-libellé et, à droite, leur
 *    raccourci markdown ;
 *  - le pied « Fermer le menu — esc » ;
 *  - une région vivante (status, polite), alimentée par l'extension et annoncée avec un temps de
 *    répétition minimal ({@link DELAI_ANNONCE}) pour ne pas noyer un lecteur d'écran à chaque frappe.
 *
 * Le focus ne quitte jamais l'éditeur : un `mousedown` dans la popover est annulé, les clics passent
 * par {@link RappelsPopoverSlash}. Elle s'ouvre invisible et n'apparaît qu'une fois placée.
 */
import { t } from "../i18n";
import type { ItemAnnote, ItemCatalogue } from "./types";

/** Temps minimal entre deux annonces de la région vivante. */
export const DELAI_ANNONCE = 300;

export interface RappelsPopoverSlash {
	/** Entrée ou clic sur un item. */
	executer(item: ItemCatalogue): void;
	/** Échap, ou clic sur « Fermer le menu ». */
	fermer(): void;
	/** Le pointeur passe sur l'item à cet index (l'item sélectionné ne le redemande pas). */
	survoler(index: number): void;
}

export interface ContenuPopoverSlash {
	/** Items à afficher, déjà annotés pour le bloc courant. Un même tableau ne redessine pas la liste. */
	items: readonly ItemAnnote[];
	/** Vrai quand le filtre n'est pas vide : les groupes font place à un en-tête « Résultats filtrés ». */
	filtré: boolean;
	/** Index de l'item sélectionné dans `items`, −1 s'il n'y en a aucun. */
	selection: number;
}

interface Groupe {
	titre: string;
	items: ItemAnnote[];
}

/** Élément visé par un événement, remonté jusqu'à `classe` ; `null` s'il est hors de la popover. Sans `instanceof` : l'élément vient d'un autre document (popout). Les éléments visés sont nos propres options et boutons, donc des `HTMLElement`. */
function vise(cible: EventTarget | null, classe: string): HTMLElement | null {
	const element = cible as Element | null;
	return element !== null && typeof element.closest === "function" ? (element.closest(classe) as HTMLElement | null) : null;
}

export class PopoverSlash {
	readonly el: HTMLElement;
	private readonly liste: HTMLElement;
	private readonly annonce: HTMLElement;
	private readonly doc: Document;
	private readonly rappels: RappelsPopoverSlash;
	private options: HTMLElement[] = [];
	private items: readonly ItemAnnote[] | null = null;
	private filtré = false;
	private selection = -1;
	/** Dernier item dont le survol a été signalé : un pointeur immobile ne signe qu'une fois. */
	private survol = -1;
	private minuterie: ReturnType<typeof setTimeout> | null = null;
	private dernièreAnnonce = Number.NEGATIVE_INFINITY;

	constructor(doc: Document, readonly id: string, rappels: RappelsPopoverSlash) {
		this.doc = doc;
		this.rappels = rappels;
		this.el = doc.createElement("div");
		this.el.id = id;
		this.el.className = "nf-slash nf-slash--invisible";
		this.el.setAttribute("role", "listbox");
		this.el.setAttribute("aria-label", t("menu.titre"));

		this.liste = this.creer("div", "nf-slash__liste");
		this.el.appendChild(this.liste);

		const pied = this.creer("div", "nf-slash__pied");
		const fermer = this.creer("button", "nf-slash__fermer", t("slash.pied.fermer"));
		fermer.type = "button";
		pied.appendChild(fermer);
		this.el.appendChild(pied);

		this.annonce = this.creer("div", "nf-slash__annonce");
		this.annonce.setAttribute("role", "status");
		this.annonce.setAttribute("aria-live", "polite");
		this.el.appendChild(this.annonce);

		this.el.addEventListener("mousedown", (evenement) => evenement.preventDefault());
		this.el.addEventListener("click", (evenement) => {
			const option = vise(evenement.target, ".nf-slash__item");
			if (option !== null) {
				const item = this.items?.[Number(option.dataset.index)];
				if (item) this.rappels.executer(item);
			} else if (vise(evenement.target, ".nf-slash__fermer") !== null) this.rappels.fermer();
		});
		// `pointermove`, et non `mouseover` : seul un vrai déplacement du pointeur déplace la sélection
		// (une liste redessinée sous un pointeur immobile ne doit rien changer).
		this.el.addEventListener("pointermove", (evenement) => {
			const option = vise(evenement.target, ".nf-slash__item");
			const index = option === null ? Number.NaN : Number(option.dataset.index);
			if (Number.isInteger(index) && index !== this.selection && index !== this.survol) {
				this.survol = index;
				this.rappels.survoler(index);
			}
		});

		doc.body.appendChild(this.el);
	}

	private creer<K extends keyof HTMLElementTagNameMap>(balise: K, classe: string, texte?: string): HTMLElementTagNameMap[K] {
		const el = this.doc.createElement(balise);
		el.className = classe;
		if (texte !== undefined) el.textContent = texte;
		return el;
	}

	/** Affiche les items et la sélection. La liste n'est reconstruite que si les items ou l'état changent. */
	afficher(contenu: ContenuPopoverSlash): void {
		if (contenu.items !== this.items || contenu.filtré !== this.filtré) this.reconstruire(contenu);
		this.selectionner(contenu.selection);
	}

	/** Sélectionne l'item `index` (−1 : aucun) et le fait apparaître dans la liste. */
	selectionner(index: number): void {
		if (index === this.selection) return;
		this.selection = index;
		this.survol = index;
		for (const [i, option] of this.options.entries()) {
			const choisi = i === index;
			option.classList.toggle("nf-slash__item--selectionne", choisi);
			option.setAttribute("aria-selected", String(choisi));
		}
		// Absent de jsdom (pas de mise en page) : l'appel est simplement ignoré.
		this.options[index]?.scrollIntoView?.({ block: "nearest" });
	}

	/** Écrit dans la région vivante, au plus toutes les {@link DELAI_ANNONCE} millisecondes (la dernière annonce gagne). */
	annoncer(texte: string): void {
		if (this.minuterie !== null) clearTimeout(this.minuterie);
		if (Date.now() - this.dernièreAnnonce >= DELAI_ANNONCE) {
			this.ecrireAnnonce(texte);
			return;
		}
		this.minuterie = setTimeout(() => {
			this.minuterie = null;
			this.ecrireAnnonce(texte);
		}, DELAI_ANNONCE);
	}

	private ecrireAnnonce(texte: string): void {
		this.dernièreAnnonce = Date.now();
		// Un texte identique n'est pas réécrit : la région n'annoncerait pas deux fois la même chose.
		if (this.annonce.textContent !== texte) this.annonce.textContent = texte;
	}

	/** Place le coin haut gauche (coordonnées du viewport) et rend la popover visible. */
	placer(gauche: number, haut: number): void {
		this.el.style.left = `${gauche}px`;
		this.el.style.top = `${haut}px`;
		this.el.classList.remove("nf-slash--invisible");
	}

	masquer(): void {
		this.el.classList.add("nf-slash--invisible");
	}

	/** Retire la popover du document et annule l'annonce en attente. Peut être appelée deux fois. */
	detruire(): void {
		if (this.minuterie !== null) clearTimeout(this.minuterie);
		this.minuterie = null;
		this.el.remove();
	}

	private reconstruire(contenu: ContenuPopoverSlash): void {
		this.items = contenu.items;
		this.filtré = contenu.filtré;
		this.selection = Number.NaN; // forcer la reprise en compte de la sélection, même identique

		const groupes: Groupe[] = [];
		if (contenu.filtré) groupes.push({ titre: t("slash.entete.filtres"), items: [...contenu.items] });
		else {
			for (const item of contenu.items) {
				const dernier = groupes[groupes.length - 1];
				if (dernier?.titre === item.groupe) dernier.items.push(item);
				else groupes.push({ titre: item.groupe, items: [item] });
			}
		}
		this.options = [];
		const elements: HTMLElement[] = [];
		if (contenu.items.length === 0) elements.push(this.creer("div", "nf-slash__vide", t("slash.aucunResultat")));
		for (const [n, groupe] of groupes.entries()) {
			const section = this.creer("div", "nf-slash__groupe");
			const entete = this.creer("div", "nf-slash__entete", groupe.titre);
			entete.id = `${this.id}-g${n}`;
			entete.setAttribute("role", "presentation");
			entete.setAttribute("aria-hidden", "true");
			section.setAttribute("role", "group");
			section.setAttribute("aria-labelledby", entete.id);
			section.appendChild(entete);
			for (const item of groupe.items) {
				const index = this.options.length;
				section.appendChild(this.creerOption(item, index, contenu.items.length));
				this.options.push(section.lastElementChild as HTMLElement);
			}
			elements.push(section);
		}
		this.liste.replaceChildren(...elements);
	}

	private creerOption(item: ItemAnnote, index: number, total: number): HTMLElement {
		const option = this.creer("div", "nf-slash__item");
		option.id = `${this.id}-o${index}`;
		option.setAttribute("role", "option");
		option.setAttribute("aria-posinset", String(index + 1));
		option.setAttribute("aria-setsize", String(total));
		option.setAttribute("aria-selected", "false");
		option.dataset.index = String(index);
		if (item.coche) {
			option.setAttribute("aria-checked", "true");
			const coche = this.creer("span", "nf-slash__coche", "✓");
			coche.setAttribute("aria-hidden", "true");
			option.appendChild(coche);
		}
		const texte = this.creer("span", "nf-slash__texte");
		texte.appendChild(this.creer("span", "nf-slash__libelle", item.label));
		// « Transformer en » à chaque fois qu'il s'applique ; le groupe seulement quand il n'a plus
		// d'en-tête (état filtré).
		const sousLibelle = item.categorieTransformer ?? (this.filtré ? item.groupe : undefined);
		if (sousLibelle !== undefined) texte.appendChild(this.creer("span", "nf-slash__sous-libelle", sousLibelle));
		option.appendChild(texte);
		if (item.raccourciMarkdown !== undefined) {
			const raccourci = this.creer("kbd", "nf-slash__raccourci", item.raccourciMarkdown);
			raccourci.setAttribute("aria-hidden", "true");
			option.appendChild(raccourci);
		}
		return option;
	}
}
