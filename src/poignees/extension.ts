/**
 * Poignées de blocs : extension CodeMirror 6.
 *
 * ── Ce que l'on voit ──────────────────────────────────────────────────────────────────────────
 * Au survol d'une ligne non vide, deux poignées apparaissent dans la marge gauche, **sur la
 * première ligne du bloc atomique** (`bloc-atomique.ts`) : « + » insère un paragraphe et ouvre le
 * menu slash ; « … » ouvre un `Menu` Obsidian statique (Dupliquer, Copier, Supprimer). Le bloc est
 * celui du premier niveau : survoler une ligne de callout ou de fence pose la poignée en haut du
 * bloc, pas sur la ligne survolée. Un bloc remplacé par un widget (live preview) garde la même
 * ancre : `blocAtomique` renvoie toujours la première ligne du bloc.
 *
 * ── État ──────────────────────────────────────────────────────────────────────────────────────
 * Le bloc survolé est un état de l'éditeur (`CHAMP_POIGNEES`), pas une variable de vue : il se
 * déduit des effets (`MONTRER_POIGNEES`) et se ferme seul quand le document change ou qu'une
 * sélection apparaît. La décoration est un widget `side: -1` à `bloc.de` : elle ne remplace aucun
 * texte, donc le caret et la sélection survivent au survol.
 *
 * ── Actions ───────────────────────────────────────────────────────────────────────────────────
 * Les calculs sont purs (`actions.ts`). « + » écrit le déclencheur du menu slash sur la ligne
 * nouvelle et l'envoie comme `input.type` : le menu s'ouvre comme après une frappe, sans que cette
 * extension connaisse son état. Le menu « … » est construit au clic et affiché dans le document de
 * l'éditeur (fenêtre popout), via `showAtPosition(position, doc)`.
 *
 * ── Réglages ──────────────────────────────────────────────────────────────────────────────────
 * `activees` entre par un facet (`FACET_POIGNEES`) : pour le changer, reconstruire l'extension
 * (`creerExtensionPoignees`) dans le tableau passé à `registerEditorExtension`, puis appeler
 * `workspace.updateOptions()`. Le déclencheur du menu est lu dans le facet du menu slash : les deux
 * extensions partagent le même réglage.
 */
import { Facet, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type PluginValue, type ViewUpdate } from "@codemirror/view";
import { Menu, Notice } from "obsidian";
import { adapterArbreEnSerie, type NoeudSyntaxe } from "../arbre/adaptateur";
import { t } from "../i18n";
import { FACET_REGLAGES } from "../slash/extension";
import { planDuplication, planInsertionParagraphe, planSuppression, type PlanAction } from "./actions";
import { blocAtomique, type BlocAtomique } from "./bloc-atomique";

// ───────────────────────── Réglages ─────────────────────────

export interface ReglagesPoignees {
	/** Afficher les poignées au survol. */
	activees: boolean;
}

const REGLAGES_PAR_DEFAUT: ReglagesPoignees = Object.freeze({ activees: true });

/** Réglages des poignées, tels que l'extension les lit dans l'état (dernière valeur fournie). */
export const FACET_POIGNEES: Facet<ReglagesPoignees, ReglagesPoignees> = Facet.define({
	combine: (valeurs) => valeurs[valeurs.length - 1] ?? REGLAGES_PAR_DEFAUT,
});

// ───────────────────────── État : bloc survolé ─────────────────────────

/** Affiche (`bloc`) ou cache (`null`) les poignées. */
export const MONTRER_POIGNEES = StateEffect.define<BlocAtomique | null>();

/**
 * Bloc survolé, ou `null`. Le document change (une action, une frappe) ou une sélection apparaît :
 * les poignées se ferment. Un simple déplacement du caret ne les ferme pas — le survol les replace.
 */
export const CHAMP_POIGNEES: StateField<BlocAtomique | null> = StateField.define<BlocAtomique | null>({
	create: () => null,
	update(bloc, tr) {
		for (const effet of tr.effects) if (effet.is(MONTRER_POIGNEES)) return effet.value;
		if (tr.docChanged) return null;
		if (!tr.newSelection.main.empty) return null;
		return bloc;
	},
});

/** Décoration du bloc : un widget sans texte, à son premier caractère. */
function decorations(bloc: BlocAtomique | null): DecorationSet {
	if (bloc === null) return Decoration.none;
	return Decoration.set([Decoration.widget({ widget: new PoigneesBloc(bloc), side: -1, block: true }).range(bloc.de)]);
}

// ───────────────────────── Vue : les poignées ─────────────────────────

/** Le texte de la cible est-il dans les poignées ? (nœuds d'une fenêtre popout compris, sans `instanceof`). */
function dansPoignees(cible: EventTarget | null): boolean {
	const noeud = cible as Node | null;
	if (noeud === null || typeof noeud.nodeType !== "number") return false;
	const element = noeud.nodeType === 1 ? (noeud as Element) : noeud.parentElement;
	return element?.closest(".nf-poignees") != null;
}

/** Boutons « + » et « … » du bloc, créés dans le document de l'éditeur. */
class PoigneesBloc extends WidgetType {
	constructor(private readonly bloc: BlocAtomique) {
		super();
	}

	eq(autre: PoigneesBloc): boolean {
		return autre.bloc.de === this.bloc.de && autre.bloc.à === this.bloc.à;
	}

	toDOM(vue: EditorView): HTMLElement {
		const doc = vue.dom.ownerDocument;
		const el = doc.createElement("span");
		el.className = "nf-poignees";
		el.setAttribute("contenteditable", "false");

		const plus = this.bouton(doc, "nf-poignees__plus", t("poignees.inserer"), "+");
		plus.addEventListener("mousedown", (evenement) => evenement.preventDefault());
		plus.addEventListener("click", (evenement) => {
			evenement.preventDefault();
			evenement.stopPropagation();
			this.inserer(vue, evenement.altKey);
		});

		const actions = this.bouton(doc, "nf-poignees__actions", t("poignees.actions"), "⋮⋮");
		actions.addEventListener("mousedown", (evenement) => evenement.preventDefault());
		actions.addEventListener("click", (evenement) => {
			evenement.preventDefault();
			evenement.stopPropagation();
			this.ouvrirMenu(vue, evenement);
		});

		el.append(plus, actions);
		return el;
	}

	private bouton(doc: Document, classe: string, libelle: string, texte: string): HTMLButtonElement {
		const bouton = doc.createElement("button");
		bouton.type = "button";
		bouton.className = `nf-poignees__bouton ${classe}`;
		bouton.setAttribute("aria-label", libelle);
		bouton.title = libelle;
		bouton.tabIndex = -1;
		bouton.textContent = texte;
		return bouton;
	}

	/** « + » : paragraphe vide avec le déclencheur, envoyé comme une frappe pour ouvrir le menu slash. */
	private inserer(vue: EditorView, dessus: boolean): void {
		const declencheur = vue.state.facet(FACET_REGLAGES).declencheur;
		const plan = planInsertionParagraphe(vue.state.doc, this.bloc, { dessus, declencheur });
		vue.dispatch({
			changes: { from: plan.de, to: plan.à, insert: plan.texte },
			selection: { anchor: plan.caret },
			scrollIntoView: true,
			userEvent: "input.type",
		});
	}

	/** « … » : menu statique construit au clic, dans le document de l'éditeur (popout compris). */
	private ouvrirMenu(vue: EditorView, evenement: MouseEvent): void {
		const menu = new Menu();
		menu.addItem((item) => item.setTitle(t("poignees.dupliquer")).setIcon("copy").onClick(() => this.dupliquer(vue)));
		menu.addItem((item) => item.setTitle(t("poignees.copier")).setIcon("clipboard").onClick(() => this.copier(vue)));
		menu.addSeparator();
		menu.addItem((item) => item.setTitle(t("poignees.supprimer")).setIcon("trash").setSection("danger").onClick(() => this.supprimer(vue)));
		menu.showAtPosition({ x: evenement.clientX, y: evenement.clientY }, vue.dom.ownerDocument);
	}

	private dupliquer(vue: EditorView): void {
		this.executer(vue, planDuplication(vue.state.doc, this.bloc));
	}

	private supprimer(vue: EditorView): void {
		this.executer(vue, planSuppression(vue.state.doc, this.bloc));
	}

	private copier(vue: EditorView): void {
		const texte = vue.state.doc.sliceString(this.bloc.de, this.bloc.à);
		const presse = vue.dom.ownerDocument.defaultView?.navigator.clipboard;
		if (!presse) {
			new Notice(t("poignees.copieEchouee"));
			return;
		}
		void presse.writeText(texte).catch(() => new Notice(t("poignees.copieEchouee")));
	}

	private executer(vue: EditorView, plan: PlanAction): void {
		vue.dispatch({
			changes: { from: plan.de, to: plan.à, insert: plan.texte },
			selection: { anchor: plan.caret },
			scrollIntoView: true,
			userEvent: "input.notion-flow.poignees",
		});
	}
}

/** Suit le pointeur : lit le bloc sous la ligne survolée et ouvre ou ferme les poignées. */
class VueSurvol implements PluginValue {
	private readonly view: EditorView;
	private readonly doc: Document;
	private enPression = false;
	/** Lecteur d'arbre du dernier état : un survol répété ne relit pas la même fenêtre. */
	private etat: EditorState | null = null;
	private lire: ((pos: number) => NoeudSyntaxe) | null = null;

	constructor(view: EditorView) {
		this.view = view;
		this.doc = view.dom.ownerDocument;
		// Un relâchement hors de l'éditeur (fin de sélection dans la marge, fenêtre popout) ne doit pas
		// laisser `enPression` vrai : le survol ne reviendrait jamais. Les `eventHandlers` du plugin
		// n'écoutent que `contentDOM`.
		this.doc.addEventListener("pointerup", this.relacherAuDocument, true);
		this.doc.addEventListener("pointercancel", this.relacherAuDocument, true);
		this.doc.addEventListener("mouseup", this.relacherAuDocument, true);
	}

	update(_miseAJour: ViewUpdate): void {
		// Les décorations viennent du champ : rien à recalculer ici.
	}

	destroy(): void {
		this.doc.removeEventListener("pointerup", this.relacherAuDocument, true);
		this.doc.removeEventListener("pointercancel", this.relacherAuDocument, true);
		this.doc.removeEventListener("mouseup", this.relacherAuDocument, true);
	}

	private readonly relacherAuDocument = (): void => {
		this.relacher();
	};

	/** Lecteur de l'état courant, refait seulement quand l'état change (frappe, analyse). */
	private lecteur(): (pos: number) => NoeudSyntaxe {
		if (this.etat !== this.view.state || this.lire === null) {
			this.etat = this.view.state;
			this.lire = adapterArbreEnSerie(this.view.state);
		}
		return this.lire;
	}

	/** Affiche le bloc, sans redessiner si c'est déjà celui-là. */
	private afficher(bloc: BlocAtomique | null): void {
		const actuel = this.view.state.field(CHAMP_POIGNEES, false) ?? null;
		if (actuel === null ? bloc === null : bloc !== null && actuel.de === bloc.de && actuel.à === bloc.à) return;
		this.view.dispatch({ effects: MONTRER_POIGNEES.of(bloc) });
	}

	private cacher(): void {
		this.afficher(null);
	}

	/** Survol : position sous le pointeur → bloc atomique → poignées. */
	survoler(evenement: MouseEvent): void {
		if (!this.view.state.facet(FACET_POIGNEES).activees || this.enPression) return;
		if (dansPoignees(evenement.target)) return;
		if (!this.view.state.selection.main.empty) {
			this.cacher();
			return;
		}
		const pos = this.view.posAtCoords({ x: evenement.clientX, y: evenement.clientY });
		if (pos === null) {
			this.cacher();
			return;
		}
		const arbre = this.lecteur();
		this.afficher(blocAtomique(arbre(pos), this.view.state.doc, arbre));
	}

	/** Pression hors des poignées : début de sélection ou de drag, on les cache. */
	pression(evenement: MouseEvent): void {
		if (dansPoignees(evenement.target)) return;
		this.enPression = true;
		this.cacher();
	}

	relacher(): void {
		this.enPression = false;
	}

	sortie(): void {
		this.cacher();
	}
}

const PLUGIN_SURVOL: Extension = ViewPlugin.fromClass(VueSurvol, {
	eventHandlers: {
		mousemove(evenement) {
			this.survoler(evenement);
		},
		mouseleave() {
			this.sortie();
		},
		mousedown(evenement) {
			this.pression(evenement);
		},
		mouseup() {
			this.relacher();
		},
		dragstart() {
			this.sortie();
		},
	},
});

// ───────────────────────── Extension ─────────────────────────

/** Extension complète des poignées pour ces réglages : le réglage lu, l'état, le survol, la décoration. */
export function creerExtensionPoignees(reglages: ReglagesPoignees): Extension {
	return [FACET_POIGNEES.of(reglages), CHAMP_POIGNEES, EditorView.decorations.from(CHAMP_POIGNEES, decorations), PLUGIN_SURVOL];
}
