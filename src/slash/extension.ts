/**
 * Menu slash : extension CodeMirror 6.
 *
 * ── État ──────────────────────────────────────────────────────────────────────────────────────
 * Le menu est un état de l'éditeur ({@link CHAMP_MENU}), pas une variable du plugin de vue : il se
 * déduit de chaque transaction, ce qui le rend pur, rejouable et testable sans DOM.
 *  - **ouverture** : le déclencheur (réglé, `/` par défaut) vient d'être **frappé** juste avant le caret
 *    (une saisie `input.type`, jamais un collage), curseur unique, et la position est autorisée par la
 *    whitelist (une lecture du document, à l'ouverture seulement) ;
 *  - **suivi** : à chaque frappe, la saisie est tout ce qui suit le déclencheur jusqu'au caret ;
 *    le filtre (tolérance de deux saisies sans résultat) dit s'il faut fermer ; le caret qui revient
 *    avant le déclencheur, change de ligne ou devient une sélection ferme aussi ;
 *  - **sélection** : {@link SELECTIONNER_ITEM} au clavier (↑/↓ circulaires, Home/End) et au survol ;
 *    {@link FERMER_MENU} pour Échap, un clic ailleurs et l'exécution d'un item.
 * L'élément d'édition porte le rôle `combobox` tant que le menu est ouvert (`aria-expanded`,
 * `aria-controls`, `aria-activedescendant`) : il est lu par les lecteurs d'écran comme le champ de la
 * listbox, sans jamais perdre le focus.
 *
 * ── Vue ────────────────────────────────────────────────────────────────────────────────────────
 * Un plugin de vue dessine l'état dans une popover DOM (`popover.ts`), placée au caret par
 * `view.coordsAtPos` hors des transformations de l'éditeur, dans le document de l'éditeur (donc celui
 * d'une fenêtre popout) ; un second pose l'indication de la ligne vide (le « placeholder »).
 *
 * ── Réglages ──────────────────────────────────────────────────────────────────────────────────
 * Ils entrent par un facet ({@link FACET_REGLAGES}) : pour les changer, reconstruire l'extension
 * (`creerExtensionMenuSlash`) dans le tableau passé à `registerEditorExtension`, puis appeler
 * `workspace.updateOptions()`.
 */
import { Facet, Prec, StateEffect, StateField, Transaction, type EditorSelection, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, Direction, EditorView, ViewPlugin, WidgetType, type DecorationSet, type PluginValue, type ViewUpdate } from "@codemirror/view";
import { adapterArbre } from "../arbre/adaptateur";
import { t } from "../i18n";
import { construireCatalogue } from "./catalogue";
import { annoterItems, typeCourant } from "./etat-filtre";
import { ETAT_FILTRE_INITIAL, filtrerAvecEtat, type EtatFiltre } from "./filtre";
import { lireMenu, planDExecution, positionPopover } from "./insertion";
import { PopoverSlash } from "./popover";
import type { ItemAnnote, ItemCatalogue, TypeCourant } from "./types";
import { blocAutorisé, positionAutorisee } from "./whitelist";

// ───────────────────────── Réglages ─────────────────────────

export interface ReglagesMenuSlash {
	/** Caractère qui ouvre le menu. */
	declencheur: string;
	/** Afficher l'indication sur la ligne vide. */
	placeholder: boolean;
}

const REGLAGES_PAR_DEFAUT: ReglagesMenuSlash = Object.freeze({ declencheur: "/", placeholder: false });

/** Réglages du menu, tels que l'extension les lit dans l'état (dernière valeur fournie). */
export const FACET_REGLAGES: Facet<ReglagesMenuSlash, ReglagesMenuSlash> = Facet.define({
	combine: (valeurs) => valeurs[valeurs.length - 1] ?? REGLAGES_PAR_DEFAUT,
});

// ───────────────────────── État du menu ─────────────────────────

/** Menu ouvert : tout ce que la vue affiche, déduit du document et du caret. */
export interface MenuSlash {
	/** Déclencheur de ce menu, figé à l'ouverture (un réglage qui change ne le touche pas). */
	readonly declencheur: string;
	/** Position du déclencheur dans le document. */
	readonly de: number;
	/** Tout ce qui suit le déclencheur jusqu'au caret. */
	readonly saisie: string;
	/** Items visibles, classés par le filtre et annotés pour le bloc courant. */
	readonly items: readonly ItemAnnote[];
	/** Type du bloc où se trouve le déclencheur, pour la coche et le no-op. */
	readonly courant: TypeCourant | null;
	/** Index de l'item sélectionné dans `items`, −1 s'il n'y en a aucun. */
	readonly selection: number;
	/** Mémoire du filtre entre deux saisies (tolérance). */
	readonly filtre: EtatFiltre;
	/** Identifiant DOM de la liste ; les options s'en déduisent (`id-o0`, `id-o1`…). */
	readonly id: string;
}

/** Ferme le menu (Échap, clic ailleurs, exécution d'un item). */
export const FERMER_MENU = StateEffect.define<null>();
/** Sélectionne l'item visible à cet index (borné aux items visibles). */
export const SELECTIONNER_ITEM = StateEffect.define<number>();

let compteurMenus = 0;

/** Type du bloc à `pos`, lu dans l'arbre et dans la ligne. */
function typeDuBloc(etat: EditorState, pos: number): TypeCourant | null {
	return typeCourant(adapterArbre(etat)(pos), etat.doc.lineAt(pos).text);
}

/**
 * Le déclencheur vient-il d'être **frappé** par cette transaction, curseur unique juste après lui ?
 *
 * Seule une frappe ouvre le menu (`input.type`, celui que CodeMirror pose sur le texte saisi, y compris
 * en composition IME — et qu'Obsidian pose aussi sur ses propres insertions, comme le retour à la
 * ligne). Un collage, un dépôt ou une complétion du déclencheur tel quel ne l'ouvre pas : même
 * position, même caret qu'une frappe, mais l'utilisateur n'a pas demandé le menu.
 */
function declencheurSaisi(tr: Transaction, declencheur: string): number | null {
	if (!tr.docChanged || declencheur === "" || !tr.isUserEvent("input.type")) return null;
	const { main, ranges } = tr.newSelection;
	if (ranges.length !== 1 || !main.empty) return null;
	const tete = main.head;
	let de: number | null = null;
	tr.changes.iterChanges((_deAncien, _àAncienne, deNeuf, _àNeuve, inséré) => {
		// Le déclencheur a été saisi et le caret est juste après lui. Une frappe normale insère le
		// seul déclencheur ; « + » insère « \n/ » ou « /\n » (le paragraphe et le déclencheur) et
		// place le caret après le déclencheur, au milieu du texte inséré.
		const texte = inséré.sliceString(0);
		const index = texte.lastIndexOf(declencheur);
		if (index >= 0 && tete === deNeuf + index + declencheur.length) de = deNeuf + index;
	});
	return de;
}

/** Ouvre le menu si la transaction vient de saisir le déclencheur à une position autorisée. */
function ouvrir(tr: Transaction, reglages: ReglagesMenuSlash): MenuSlash | null {
	const de = declencheurSaisi(tr, reglages.declencheur);
	if (de === null) return null;
	const tete = tr.newSelection.main.head;
	const arbre = adapterArbre(tr.state);
	// Refus par l'arbre d'abord (peu coûteux), au déclencheur comme au caret : si l'arbre a un cycle
	// de retard, un jeton de code indenté s'arrête juste avant le déclencheur fraîchement saisi.
	// Puis seul le contrôle textuel lit le document entier : une passe, à l'ouverture, jamais à chaque frappe.
	if (!blocAutorisé(arbre(de)) || !positionAutorisee(arbre(tete), tr.state.doc.toString(), tete)) return null;
	const courant = typeDuBloc(tr.state, de);
	const resultat = filtrerAvecEtat(construireCatalogue(), "", ETAT_FILTRE_INITIAL);
	return {
		declencheur: reglages.declencheur,
		de,
		saisie: "",
		items: annoterItems(resultat.visibles, courant),
		courant,
		selection: resultat.visibles.length > 0 ? 0 : -1,
		filtre: resultat.etat,
		id: `nf-slash-${++compteurMenus}`,
	};
}

/** Tête du caret s'il n'y a qu'un curseur vide ; `null` sinon (sélection, plusieurs curseurs). */
function curseurUnique(selection: EditorSelection): number | null {
	return selection.ranges.length === 1 && selection.main.empty ? selection.main.head : null;
}

/** Menu ouvert suivi à travers une transaction : `null` quand il doit se fermer. */
function suivre(menu: MenuSlash, tr: Transaction, choix: number | null): MenuSlash | null {
	// L'ancre suit le document : un texte inséré juste avant le déclencheur le décale.
	const de = tr.changes.mapPos(menu.de, 1);
	const lecture = lireMenu({ declencheur: menu.declencheur, de }, tr.newDoc, curseurUnique(tr.newSelection));
	if (lecture === null) return null;

	let { items, filtre, selection } = menu;
	const courant = tr.docChanged ? typeDuBloc(tr.state, de) : menu.courant;
	if (lecture.saisie !== menu.saisie) {
		// Toute la saisie, à chaque frappe : le filtre garde sa mémoire (tolérance) entre deux appels.
		const resultat = filtrerAvecEtat(construireCatalogue(), lecture.saisie, menu.filtre);
		if (resultat.fermer) return null;
		items = annoterItems(resultat.visibles, courant);
		filtre = resultat.etat;
		selection = resultat.visibles.length > 0 ? 0 : -1;
	} else if (courant !== menu.courant) items = annoterItems(menu.items, courant);

	// La sélection demandée (effet) est bornée aux items visibles ; sans item, aucune sélection.
	if (choix !== null) selection = items.length === 0 ? -1 : Math.min(items.length - 1, Math.max(0, choix));
	else if (items.length === 0) selection = -1;
	else selection = Math.min(selection, items.length - 1);

	if (de === menu.de && items === menu.items && selection === menu.selection && courant === menu.courant) return menu;
	return { ...menu, de, saisie: lecture.saisie, items, courant, selection, filtre };
}

/** Identifiant de l'option d'un item, partagé par la popover et `aria-activedescendant`. */
export function idOption(id: string, index: number): string {
	return `${id}-o${index}`;
}

/** Attributs du champ pendant que le menu est ouvert ; rien (rôle d'origine) menu fermé. */
function attributionsCombobox(menu: MenuSlash | null): { [nom: string]: string } {
	if (menu === null) return {};
	return {
		role: "combobox",
		"aria-expanded": "true",
		"aria-controls": menu.id,
		...(menu.selection >= 0 && { "aria-activedescendant": idOption(menu.id, menu.selection) }),
		"aria-autocomplete": "list",
	};
}

/** État du menu : `null` fermé. Fournit le rôle `combobox` et ses attributs ARIA à l'élément d'édition. */
export const CHAMP_MENU: StateField<MenuSlash | null> = StateField.define<MenuSlash | null>({
	create: () => null,
	update(menu, tr) {
		let choix: number | null = null;
		for (const effet of tr.effects) {
			if (effet.is(FERMER_MENU)) return null;
			if (effet.is(SELECTIONNER_ITEM)) choix = effet.value;
		}
		return menu === null ? ouvrir(tr, tr.state.facet(FACET_REGLAGES)) : suivre(menu, tr, choix);
	},
	provide: (champ) => EditorView.contentAttributes.from(champ, attributionsCombobox),
});

// ───────────────────────── Extension ─────────────────────────

// ───────────────────────── Vue : la popover ─────────────────────────

/** Annotation de la transaction qui exécute un item : une saisie, à l'historique des saisies. */
const EVENEMENT_EXECUTION = "input.notion-flow.slash";
/** Clé de la demande de mesure : une seule en attente, remplacée à chaque mise à jour. */
const CLE_MESURE = "notion-flow.menu-slash";

/** Annonce du menu à l'ouverture et au filtrage. */
function annonceMenu(menu: MenuSlash): string {
	if (menu.items.length === 0) return t("slash.aria.sansResultat");
	const resultats = menu.items.length === 1 ? t("slash.aria.resultat") : t("slash.aria.resultats", { n: menu.items.length });
	return t("slash.aria.ouverture", { resultats });
}

/** Élément visé par un événement, quand c'est bien un nœud (sans `instanceof` : il vient peut-être d'une fenêtre popout). */
function noeudVisé(evenement: Event): Node | null {
	const cible = evenement.target as Node | null;
	return cible !== null && typeof cible.nodeType === "number" ? cible : null;
}

/** Dessine l'état du menu dans une popover et intercepte le clavier tant qu'il est ouvert. */
class VueMenuSlash implements PluginValue {
	private readonly view: EditorView;
	private popover: PopoverSlash | null = null;
	/** Items de la dernière liste dessinée : une nouvelle liste est annoncée. */
	private items: readonly ItemAnnote[] | null = null;
	private ecouteurPression: ((evenement: Event) => void) | null = null;

	constructor(view: EditorView) {
		this.view = view;
	}

	update(miseAJour: ViewUpdate): void {
		const menu = miseAJour.state.field(CHAMP_MENU);
		if (menu === null) {
			this.fermer();
			return;
		}
		// La popover est celle de ce menu (ouverte ici si première mise à jour) : jamais null ensuite.
		const popover = this.popover ?? this.ouvrir(menu);
		popover.afficher({ items: menu.items, filtré: menu.saisie !== "", selection: menu.selection });
		if (menu.items !== this.items) {
			popover.annoncer(annonceMenu(menu));
			this.items = menu.items;
		}
		// La popover suit le caret ; une mesure de l'éditeur (défilement, redimensionnement) la replace aussi.
		if (miseAJour.docChanged || miseAJour.selectionSet || miseAJour.viewportChanged || miseAJour.geometryChanged) this.repositionner();
	}

	destroy(): void {
		this.fermer();
	}

	/** Crée la popover du menu dans le document de l'éditeur et écoute les pressions hors d'elle. */
	private ouvrir(menu: MenuSlash): PopoverSlash {
		const doc = this.view.dom.ownerDocument;
		const popover = new PopoverSlash(doc, menu.id, {
			executer: (item) => this.executer(item),
			fermer: () => this.fermerMenu(),
			survoler: (index) => this.selectionner(index),
		});
		this.popover = popover;
		this.items = null;
		// « Clic ailleurs » : toute pression hors de la popover ferme le menu (en capture : avant l'éditeur).
		const surPression = (evenement: Event): void => {
			if (this.popover !== null && !this.popover.el.contains(noeudVisé(evenement))) this.fermerMenu();
		};
		doc.addEventListener("pointerdown", surPression, true);
		this.ecouteurPression = surPression;
		return popover;
	}

	private fermer(): void {
		if (this.ecouteurPression !== null) {
			this.view.dom.ownerDocument.removeEventListener("pointerdown", this.ecouteurPression, true);
			this.ecouteurPression = null;
		}
		this.popover?.detruire();
		this.popover = null;
		this.items = null;
	}

	/** Ferme le menu (Échap, effet, perte du focus). Public : appelé par les `eventHandlers` du plugin. */
	fermerMenu(): void {
		if (this.view.state.field(CHAMP_MENU, false) !== null) this.view.dispatch({ effects: FERMER_MENU.of(null) });
	}

	private selectionner(index: number): void {
		const menu = this.view.state.field(CHAMP_MENU);
		if (menu !== null && index !== menu.selection) this.view.dispatch({ effects: SELECTIONNER_ITEM.of(index) });
	}

	/** Exécute l'item : le remplacement calculé par le module pur, le menu fermé dans la même transaction. */
	private executer(item: ItemCatalogue): void {
		const menu = this.view.state.field(CHAMP_MENU);
		if (menu === null) return;
		const { state } = this.view;
		const ligne = state.doc.lineAt(menu.de);
		const plan = planDExecution(
			item,
			menu.courant,
			menu,
			state.selection.main.head,
			ligne,
			ligne.number < state.doc.lines ? state.doc.line(ligne.number + 1).text : null,
		);
		this.view.dispatch({
			changes: { from: plan.de, to: plan.à, insert: plan.texte },
			selection: { anchor: plan.caret },
			effects: FERMER_MENU.of(null),
			scrollIntoView: true,
			userEvent: EVENEMENT_EXECUTION,
		});
	}

	/** Intercepte les touches du menu. Public : appelé par les `eventHandlers` du plugin (CM lie `this`). */
	touche(evenement: KeyboardEvent): boolean {
		const menu = this.view.state.field(CHAMP_MENU);
		// Pendant une composition (IME, touche morte), la touche sert à la composition, pas au menu.
		// `compositionStarted` et non `composing` : celui-ci ne devient vrai qu'à la première
		// modification DOM de la composition, trop tard pour les touches qui l'accompagnent.
		if (menu === null || evenement.isComposing || evenement.keyCode === 229 || this.view.compositionStarted) return false;
		if (evenement.ctrlKey || evenement.metaKey || evenement.altKey || evenement.shiftKey) return false;
		const total = menu.items.length;
		// Navigation circulaire ; sans sélection, ↓ va au premier et ↑ au dernier.
		const allerA = (pas: number | "premier" | "dernier"): boolean => {
			if (total === 0) return true;
			const depart = menu.selection < 0 ? (pas === "dernier" ? 0 : -1) : menu.selection;
			const cible = pas === "premier" ? 0 : pas === "dernier" ? total - 1 : (depart + pas + total) % total;
			if (cible !== menu.selection) this.view.dispatch({ effects: SELECTIONNER_ITEM.of(cible) });
			return true;
		};
		switch (evenement.key) {
			case "ArrowDown":
				return allerA(+1);
			case "ArrowUp":
				return allerA(-1);
			case "Home":
				return allerA("premier");
			case "End":
				return allerA("dernier");
			case "Enter":
				// Sans item visible (tolérance), la touche revient à l'éditeur.
				if (menu.selection < 0) return false;
				this.executer(menu.items[menu.selection]!);
				return true;
			case "Escape":
				this.fermerMenu();
				return true;
		}
		return false;
	}

	private repositionner(): void {
		const popover = this.popover;
		if (popover === null) return;
		const pos = this.view.state.selection.main.head;
		this.view.requestMeasure({
			key: CLE_MESURE,
			read: (vue) => ({
				ancre: vue.coordsAtPos(pos),
				largeur: popover.el.offsetWidth,
				hauteur: popover.el.offsetHeight,
				fenetre: {
					largeur: vue.dom.ownerDocument.defaultView?.innerWidth ?? 0,
					hauteur: vue.dom.ownerDocument.defaultView?.innerHeight ?? 0,
				},
				rtl: vue.textDirection === Direction.RTL,
			}),
			write: (mesure) => {
				// Fermée entre la demande et la mesure.
				if (this.popover !== popover) return;
				// Le caret n'est pas rendu (hors de la zone visible) : rien à montrer pour l'instant.
				if (mesure.ancre === null) {
					popover.masquer();
					return;
				}
				const { gauche, haut } = positionPopover(mesure.ancre, mesure, mesure.fenetre, mesure.rtl);
				popover.placer(gauche, haut);
			},
		});
	}
}

/** Avant les autres gestionnaires de touches (ceux d'Obsidian et des keymaps sont en précédence par défaut). */
const PLUGIN_MENU: Extension = Prec.highest(
	ViewPlugin.fromClass(VueMenuSlash, {
		eventHandlers: {
			keydown(evenement) {
				return this.touche(evenement);
			},
			/** L'éditeur perd le focus (autre note, autre panneau) : le menu n'a plus de champ. */
			blur() {
				this.fermerMenu();
			},
		},
	}),
);

// ───────────────────────── Vue : l'indication de la ligne vide ─────────────────────────

/** Texte fantôme affiché après le caret d'une ligne vide. Décoratif : invisible aux lecteurs d'écran. */
class IndicationLigneVide extends WidgetType {
	constructor(private readonly texte: string) {
		super();
	}

	eq(autre: IndicationLigneVide): boolean {
		return autre.texte === this.texte;
	}

	toDOM(vue: EditorView): HTMLElement {
		const el = vue.dom.ownerDocument.createElement("span");
		el.className = "nf-slash__placeholder";
		el.textContent = this.texte;
		el.setAttribute("aria-hidden", "true");
		return el;
	}

	ignoreEvent(): boolean {
		return false;
	}
}

/** Indication à poser, selon le réglage, le caret (unique, sur une ligne vide) et la whitelist de l'arbre. */
function decorationsIndication(vue: EditorView): DecorationSet {
	const etat = vue.state;
	const reglages = etat.facet(FACET_REGLAGES);
	if (!reglages.placeholder || etat.field(CHAMP_MENU) !== null) return Decoration.none;
	const { main, ranges } = etat.selection;
	if (ranges.length !== 1 || !main.empty) return Decoration.none;
	const ligne = etat.doc.lineAt(main.head);
	// Là où le menu n'a pas le droit de s'ouvrir (code, tableau…), l'indication n'a rien à rappeler.
	if (ligne.text !== "" || !blocAutorisé(adapterArbre(etat)(ligne.from))) return Decoration.none;
	return Decoration.set([
		Decoration.widget({ widget: new IndicationLigneVide(t("slash.placeholder", { declencheur: reglages.declencheur })), side: 1 }).range(ligne.from),
	]);
}

/** Pose l'indication sur la ligne vide du caret quand le réglage la demande. */
class VueIndication implements PluginValue {
	private readonly view: EditorView;
	decorations: DecorationSet;

	constructor(view: EditorView) {
		this.view = view;
		this.decorations = decorationsIndication(view);
	}

	update(): void {
		this.decorations = decorationsIndication(this.view);
	}
}

const PLUGIN_INDICATION: Extension = ViewPlugin.fromClass(VueIndication, { decorations: (plugin) => plugin.decorations });

// ───────────────────────── Extension ─────────────────────────

/** Extension complète du menu slash pour ces réglages : le réglage lu, l'état du menu, la popover, l'indication. */
export function creerExtensionMenuSlash(reglages: ReglagesMenuSlash): Extension {
	return [FACET_REGLAGES.of(reglages), CHAMP_MENU, PLUGIN_MENU, PLUGIN_INDICATION];
}
