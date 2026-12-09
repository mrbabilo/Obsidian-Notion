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
 * ── Drag ───────────────────────────────────────────────────────────────────────────────────────
 * « ⋮⋮ » est aussi la poignée de drag : une pression suivie d'un mouvement au-delà du seuil
 * ({@link SEUIL_DRAG} pixels) déplace le bloc, un clic sans mouvement garde le menu. Pendant le
 * drag, les cibles sont lues sur les mesures des blocs ({@link calculerCible} — jamais
 * `posAtCoords`, qui à travers un widget remplacé ne renvoie pas une ligne du document) ; un
 * indicateur de dépôt, widget de bloc sans texte, montre la ligne d'insertion ; près des bords du
 * `scrollDOM`, le contenu défile ({@link MARGE_AUTO_SCROLL}, vitesse bornée). Le dépôt passe par
 * le plan pur `planDeplacement` ; déposer à sa place n'écrit rien.
 *
 * ── Réglages ──────────────────────────────────────────────────────────────────────────────────
 * `activees` entre par un facet (`FACET_POIGNEES`) : pour le changer, reconstruire l'extension
 * (`creerExtensionPoignees`) dans le tableau passé à `registerEditorExtension`, puis appeler
 * `workspace.updateOptions()`. Le déclencheur du menu est lu dans le facet du menu slash : les deux
 * extensions partagent le même réglage.
 */
import { Facet, StateEffect, StateField, type EditorState, type Extension, type Range, type Text } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type PluginValue, type ViewUpdate } from "@codemirror/view";
import { Menu, Notice } from "obsidian";
import { adapterArbre, adapterArbreEnSerie, type NoeudSyntaxe } from "../arbre/adaptateur";
import { CLASSES_COULEURS, poserMarqueur, type CléCouleur } from "../couleurs/marqueur";
import { t } from "../i18n";
import { FACET_REGLAGES } from "../slash/extension";
import { planDuplication, planInsertionParagraphe, planSuppression, type PlanAction } from "./actions";
import { blocAtomique, type BlocAtomique } from "./bloc-atomique";
import { calculerCible, planDeplacement, type BlocMesuré } from "./drag";

// ───────────────────────── Réglages ─────────────────────────

/** Distance, en pixels, au-delà de laquelle une pression sur « … » devient un drag. */
const SEUIL_DRAG = 4;
/** Distance, en pixels, au bord du `scrollDOM` dans laquelle le drag fait défiler le contenu. */
const MARGE_AUTO_SCROLL = 40;
/** Vitesse de défilement au bord exact du `scrollDOM`, en pixels par image. */
const VITESSE_AUTO_SCROLL_MAX = 16;
/** Vitesse de défilement à l'entrée dans la marge, en pixels par image. */
const VITESSE_AUTO_SCROLL_MIN = 4;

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

// ───────────────────────── État : dépôt du drag ─────────────────────────

/** Dépôt en cours : le bloc suivi (voilà semi-transparent) et la ligne d'insertion montrée. */
interface DepotCourant {
	readonly bloc: BlocAtomique;
	/** La ligne avant laquelle insérer, ou `null` : aucun déplacement à montrer (déposer sur soi-même). */
	readonly cibleLigne: number | null;
}

/** Affiche le bloc suivi et son indicateur de dépôt (`null` : drag terminé). */
const MONTRER_DEPOT = StateEffect.define<DepotCourant | null>();

/** La ligne de dépôt : un trait entre deux blocs, widget de bloc sans texte (comme les poignées). */
class LigneDepot extends WidgetType {
	eq(): boolean {
		return true;
	}

	toDOM(vue: EditorView): HTMLElement {
		const el = vue.dom.ownerDocument.createElement("div");
		el.className = "nf-drag__ligne";
		el.setAttribute("aria-hidden", "true");
		return el;
	}
}

function decorationsDepot(dépôt: DepotCourant | null, doc: Text): DecorationSet {
	if (dépôt === null) return Decoration.none;
	const decos: Range<Decoration>[] = [];
	for (let n = dépôt.bloc.ligneDebut; n <= dépôt.bloc.ligneFin; n++) {
		decos.push(Decoration.line({ class: "nf-drag__suivi" }).range(doc.line(n).from));
	}
	if (dépôt.cibleLigne !== null) {
		const pos = dépôt.cibleLigne <= doc.lines ? doc.line(dépôt.cibleLigne).from : doc.length;
		decos.push(Decoration.widget({ widget: new LigneDepot(), block: true, side: -1 }).range(pos));
	}
	return Decoration.set(decos, true);
}

/**
 * Décorations du dépôt. Une décoration de ligne par ligne du bloc suivi (jamais un remplacement de
 * texte), l'indicateur en widget de bloc. Le document ne change pas pendant un drag : l'effet seul
 * met à jour l'état, le changement de document le referme par précaution.
 */
const CHAMP_DEPOT: StateField<DecorationSet> = StateField.define<DecorationSet>({
	create: () => Decoration.none,
	update(déco, tr) {
		for (const effet of tr.effects) if (effet.is(MONTRER_DEPOT)) return decorationsDepot(effet.value, tr.state.doc);
		if (tr.docChanged) return Decoration.none;
		return déco;
	},
	provide: (champ) => EditorView.decorations.from(champ),
});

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
		// `contenteditable="false"` reste posé : il tient le caret à l'écart du widget. L'hôte le
		// pose de toute façon sur nos widgets de bloc dès l'insertion (constaté en réel le
		// 2026-12-09 : un widget fraîchement monté le porte, sans aucune mutation
		// `contenteditable` après insertion, après rechargement du plugin ET de l'application ;
		// Obsidian 1.15.1 du coffre) — le retirer n'échappe donc pas au rognage
		// `contain: paint !important` que la feuille `app.css` de l'hôte applique à tout widget
		// de bloc qui le porte. La parade est dans styles.css : la boîte du conteneur couvre
		// exactement ses deux boutons, que le rognage épargne alors ; le caret est en plus tenu
		// à l'écart par le `preventDefault` du `mousedown`.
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
		// Le drag part de la même poignée : une pression suivie d'un mouvement au-delà du seuil
		// déplace le bloc, un clic sans mouvement garde le menu. `preventDefault` ici empêcherait
		// les événements souris dérivés (le clic n'arriverait jamais) : on ne l'appelle pas.
		const controleur = vue.plugin(PLUGIN_SURVOL);
		actions.addEventListener("pointerdown", (evenement) => controleur?.presser(evenement, this.bloc));
		actions.addEventListener("click", (evenement) => {
			evenement.preventDefault();
			evenement.stopPropagation();
			if (controleur?.ignorerClic()) return;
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
		menu.addItem((item) => item.setTitle(t("poignees.couleur")).setIcon("palette").onClick(() => this.ouvrirMenuCouleurs(vue, evenement)));
		menu.addSeparator();
		menu.addItem((item) => item.setTitle(t("poignees.supprimer")).setIcon("trash").setSection("danger").onClick(() => this.supprimer(vue)));
		menu.showAtPosition({ x: evenement.clientX, y: evenement.clientY }, vue.dom.ownerDocument);
	}

	/**
	 * Sous-menu « Couleur » : l'API `Menu` d'Obsidian n'a pas de sous-menu public — un second menu
	 * ouvre à la même position, avec les 19 couleurs (libellés français, comme Notion). Chaque choix
	 * pose le marqueur en fin de **dernière ligne du bloc** servi par la poignée.
	 */
	private ouvrirMenuCouleurs(vue: EditorView, evenement: MouseEvent): void {
		const sousMenu = new Menu();
		for (const cle of Object.keys(CLASSES_COULEURS) as CléCouleur[]) {
			sousMenu.addItem((item) => item.setTitle(t(`couleurs.${cle}`)).onClick(() => this.appliquerCouleur(vue, cle)));
		}
		sousMenu.showAtPosition({ x: evenement.clientX, y: evenement.clientY }, vue.dom.ownerDocument);
	}

	private appliquerCouleur(vue: EditorView, cle: CléCouleur): void {
		const arbre = adapterArbre(vue.state);
		const doc = vue.state.doc;
		const bloc = blocAtomique(arbre(this.bloc.de), doc, arbre) ?? this.bloc;
		const ligne = doc.line(bloc.ligneFin);
		const texte = poserMarqueur(ligne.text, cle);
		vue.dispatch({
			changes: { from: ligne.from, to: ligne.to, insert: texte },
			selection: { anchor: ligne.from + texte.length },
			scrollIntoView: true,
			userEvent: "input.notion-flow.poignees",
		});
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

// ───────────────────────── Vue : le drag ─────────────────────────

/** Ce que la pression sur « … » retient, jusqu'au seuil puis pendant le drag. */
interface Pression {
	readonly bloc: BlocAtomique;
	/** Position au pointerdown : le seuil se mesure depuis là. */
	readonly x0: number;
	readonly y0: number;
	/** Vrai au-delà du seuil : le drag est lancé (poignées cachées, indicateur montré). */
	actif: boolean;
	dernierY: number;
	/** Mesures des blocs, prises une fois au démarrage. */
	mesures: { blocs: BlocMesuré[]; hautContenu: number };
	/** Cible courante du pointeur : la ligne avant laquelle insérer. */
	cible: number | null;
	/** Dernière cible affichée : évite de redessiner à chaque pixel. */
	cibleAffichée: number | null;
}

/**
 * La mécanique du drag : press-and-hold sur « … », suivi du pointeur, indicateur de dépôt,
 * auto-scroll, dépôt par un plan pur. Les écouteurs du document ne sont posés que pendant la
 * pression et retirés à la fin — un relâchement hors de l'éditeur, une annulation ou la
 * destruction de l'éditeur laissent tout propre.
 */
class ControleurDrag {
	private readonly vue: EditorView;
	private readonly document: Document;
	/** Lecteur d'arbre de la vue (le même cache que le survol). */
	private readonly lireArbre: () => (pos: number) => NoeudSyntaxe;
	private pression: Pression | null = null;
	private clicÀIgnorer = false;
	private détruit = false;
	/** Image d'animation de la boucle d'auto-scroll. */
	private image: number | null = null;

	constructor(vue: EditorView, lireArbre: () => (pos: number) => NoeudSyntaxe) {
		this.vue = vue;
		this.document = vue.dom.ownerDocument;
		this.lireArbre = lireArbre;
	}

	/** Le drag est-il lancé ? (le survol ne montre plus rien pendant ce temps) */
	enCours(): boolean {
		return this.pression?.actif ?? false;
	}

	/**
	 * Le clic qui suit un drag doit être avalé, sinon le menu « … » s'ouvrirait au dépôt. Renvoie
	 * vrai une fois, puis réautorise les clics.
	 */
	ignorerClic(): boolean {
		if (this.clicÀIgnorer) {
			this.clicÀIgnorer = false;
			return true;
		}
		return this.enCours();
	}

	/** Pointerdown sur « … » : retient la pression ; le mouvement décidera si c'est un drag. */
	presser(evenement: PointerEvent, bloc: BlocAtomique): void {
		if (this.pression || this.détruit) return;
		this.pression = {
			bloc,
			x0: evenement.clientX,
			y0: evenement.clientY,
			actif: false,
			dernierY: evenement.clientY,
			mesures: { blocs: [], hautContenu: 0 },
			cible: null,
			cibleAffichée: null,
		};
		// Capture du pointeur si disponible : le mouvement reste suivi hors du bouton. Les écouteurs
		// du document (capture) suffisent quand la capture est refusée ou indisponible.
		const noeud = evenement.currentTarget as Node | null;
		if (noeud !== null && noeud.nodeType === 1) {
			const élément = noeud as Element;
			if (typeof élément.setPointerCapture === "function" && Number.isFinite(evenement.pointerId)) {
				try {
					élément.setPointerCapture(evenement.pointerId);
				} catch {
					// Sans capture, le suivi du document continue.
				}
			}
		}
		this.document.addEventListener("pointermove", this.deplacer, true);
		this.document.addEventListener("pointerup", this.relâcher, true);
		this.document.addEventListener("pointercancel", this.annulerÉvénement, true);
		this.document.addEventListener("keydown", this.touche, true);
	}

	/** La destruction retire les écouteurs et l'habillage sans toucher à un état d'éditeur mort. */
	détruire(): void {
		this.détruit = true;
		this.arrêter();
	}

	private readonly deplacer = (evenement: PointerEvent): void => {
		const p = this.pression;
		if (!p) return;
		p.dernierY = evenement.clientY;
		if (!p.actif) {
			if (Math.hypot(evenement.clientX - p.x0, evenement.clientY - p.y0) < SEUIL_DRAG) return;
			this.démarrer();
		}
		this.suivre(p.dernierY);
	};

	private readonly relâcher = (): void => {
		this.déposer();
	};

	private readonly annulerÉvénement = (): void => {
		this.annuler();
	};

	private readonly touche = (evenement: KeyboardEvent): void => {
		if (evenement.key !== "Escape") return;
		evenement.preventDefault();
		this.annuler();
	};

	/** Au-delà du seuil : mesures des blocs, poignées cachées, bloc suivi semi-transparent. */
	private démarrer(): void {
		const p = this.pression;
		if (!p) return;
		p.actif = true;
		p.mesures = this.mesurer();
		this.vue.dispatch({ effects: [MONTRER_POIGNEES.of(null), MONTRER_DEPOT.of({ bloc: p.bloc, cibleLigne: null })] });
		this.vue.contentDOM.classList.add("nf-drag--enCours");
		this.programmer();
	}

	/** Mesure les blocs de premier niveau, une fois au démarrage du drag. */
	private mesurer(): { blocs: BlocMesuré[]; hautContenu: number } {
		const doc = this.vue.state.doc;
		const rect = this.vue.contentDOM.getBoundingClientRect();
		const hauteurLigne = doc.lines > 0 ? (rect.bottom - rect.top) / doc.lines : 0;
		const arbre = this.lireArbre();
		const trouvés: BlocAtomique[] = [];
		let n = 1;
		while (n <= doc.lines) {
			const ligne = doc.line(n);
			if (ligne.text.trim() === "") {
				n++;
				continue;
			}
			const bloc = blocAtomique(arbre(ligne.from), doc, arbre);
			if (!bloc) {
				n++;
				continue;
			}
			trouvés.push(bloc);
			n = bloc.ligneFin + 1;
		}
		const sansMesure = (bloc: BlocAtomique): number => rect.top + (bloc.ligneDebut - 1) * hauteurLigne;
		const hauts = trouvés.map((bloc) => {
			try {
				return this.vue.coordsAtPos(bloc.de)?.top ?? sansMesure(bloc);
			} catch {
				return sansMesure(bloc);
			}
		});
		// Les blocs et leurs lignes vides pavent le document : le bas de chaque bloc est le haut du
		// suivant, le dernier va jusqu'au bas du contenu.
		const blocs = trouvés.map((bloc, i) => ({
			ligneDebut: bloc.ligneDebut,
			ligneFin: bloc.ligneFin,
			haut: hauts[i]!,
			bas: i + 1 < trouvés.length ? hauts[i + 1]! : rect.bottom,
		}));
		return { blocs, hautContenu: rect.top };
	}

	/** Suit le pointeur : cible lue sur les mesures des blocs, indicateur mis à jour si besoin. */
	private suivre(y: number): void {
		const p = this.pression;
		if (!p?.actif) return;
		// Le contenu a pu défiler depuis la mesure : ramène le pointeur dans le repère des mesures.
		const rect = this.vue.contentDOM.getBoundingClientRect();
		const cible = calculerCible(y - (rect.top - p.mesures.hautContenu), p.mesures.blocs);
		p.cible = cible;
		// L'indicateur ne montre qu'un déplacement qui a un effet : déposer sur soi-même n'en montre pas.
		const affichée = cible !== null && planDeplacement(this.vue.state.doc, p.bloc, cible) !== null ? cible : null;
		if (affichée !== p.cibleAffichée) {
			p.cibleAffichée = affichée;
			this.vue.dispatch({ effects: MONTRER_DEPOT.of({ bloc: p.bloc, cibleLigne: affichée }) });
		}
	}

	/** Relâchement : le plan pur écrit le déplacement ; à sa place, aucune transaction. */
	private déposer(): void {
		const p = this.pression;
		if (!p) return;
		if (!p.actif) {
			this.arrêter();
			return;
		}
		const plan = planDeplacement(this.vue.state.doc, p.bloc, p.cible ?? p.bloc.ligneDebut);
		if (!this.détruit) {
			if (plan) {
				this.vue.dispatch({
					changes: { from: plan.de, to: plan.à, insert: plan.texte },
					selection: { anchor: plan.caret },
					scrollIntoView: true,
					effects: MONTRER_DEPOT.of(null),
					userEvent: "input.notion-flow.drag",
				});
			} else {
				this.vue.dispatch({ effects: MONTRER_DEPOT.of(null) });
			}
		}
		this.arrêter();
	}

	/** Pointercancel ou Échap : rien n'est écrit, le clic résiduel n'ouvrira pas le menu. */
	private annuler(): void {
		const p = this.pression;
		if (!p) return;
		if (p.actif && !this.détruit) this.vue.dispatch({ effects: MONTRER_DEPOT.of(null) });
		this.arrêter();
		this.clicÀIgnorer = true;
	}

	/** Retire les écouteurs, l'habillage et la boucle de défilement. */
	private arrêter(): void {
		const p = this.pression;
		this.pression = null;
		this.document.removeEventListener("pointermove", this.deplacer, true);
		this.document.removeEventListener("pointerup", this.relâcher, true);
		this.document.removeEventListener("pointercancel", this.annulerÉvénement, true);
		this.document.removeEventListener("keydown", this.touche, true);
		this.arrêterDéfilement();
		if (p?.actif) {
			this.clicÀIgnorer = true;
			this.vue.contentDOM.classList.remove("nf-drag--enCours");
		}
	}

	// ───────────────────────── Auto-scroll ─────────────────────────

	private programmer(): void {
		const fenêtre = this.document.defaultView;
		if (!fenêtre || typeof fenêtre.requestAnimationFrame !== "function") return;
		this.image = fenêtre.requestAnimationFrame(this.imageSuivante);
	}

	private readonly imageSuivante = (): void => {
		const p = this.pression;
		if (!p?.actif) return;
		this.defiler(p.dernierY);
		this.programmer();
	};

	private arrêterDéfilement(): void {
		const fenêtre = this.document.defaultView;
		const image = this.image;
		this.image = null;
		if (fenêtre && image !== null && typeof fenêtre.cancelAnimationFrame === "function") fenêtre.cancelAnimationFrame(image);
	}

	/** Défile d'une image si le pointeur est dans la marge d'un bord ; vitesse bornée. */
	private defiler(y: number): void {
		const rect = this.vue.scrollDOM.getBoundingClientRect();
		let delta = 0;
		if (y - rect.top < MARGE_AUTO_SCROLL) delta = -this.vitesse(y - rect.top);
		else if (rect.bottom - y < MARGE_AUTO_SCROLL) delta = this.vitesse(rect.bottom - y);
		if (delta !== 0) this.vue.scrollDOM.scrollTop += delta;
	}

	private vitesse(distance: number): number {
		const proportion = Math.max(0, Math.min(1, distance / MARGE_AUTO_SCROLL));
		return VITESSE_AUTO_SCROLL_MIN + (1 - proportion) * (VITESSE_AUTO_SCROLL_MAX - VITESSE_AUTO_SCROLL_MIN);
	}
}

/** Suit le pointeur : lit le bloc sous la ligne survolée et ouvre ou ferme les poignées. */
class VueSurvol implements PluginValue {
	private readonly view: EditorView;
	private readonly doc: Document;
	private readonly drag: ControleurDrag;
	private enPression = false;
	/** Lecteur d'arbre du dernier état : un survol répété ne relit pas la même fenêtre. */
	private etat: EditorState | null = null;
	private lire: ((pos: number) => NoeudSyntaxe) | null = null;

	constructor(view: EditorView) {
		this.view = view;
		this.doc = view.dom.ownerDocument;
		this.drag = new ControleurDrag(view, () => this.lecteur());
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
		this.drag.détruire();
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

	/** Pointerdown sur « … » : une pression suivie d'un mouvement au-delà du seuil devient un drag. */
	presser(evenement: PointerEvent, bloc: BlocAtomique): void {
		this.drag.presser(evenement, bloc);
	}

	/** Le clic résiduel qui suit un drag doit être avalé (sinon le menu s'ouvrirait au dépôt). */
	ignorerClic(): boolean {
		return this.drag.ignorerClic();
	}

	/** Survol : position sous le pointeur → bloc atomique → poignées. */
	survoler(evenement: MouseEvent): void {
		if (!this.view.state.facet(FACET_POIGNEES).activees || this.enPression || this.drag.enCours()) return;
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

const PLUGIN_SURVOL: ViewPlugin<VueSurvol> = ViewPlugin.fromClass(VueSurvol, {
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

/** Extension complète des poignées pour ces réglages : le réglage lu, l'état, le survol, la décoration, le drag. */
export function creerExtensionPoignees(reglages: ReglagesPoignees): Extension {
	return [FACET_POIGNEES.of(reglages), CHAMP_POIGNEES, CHAMP_DEPOT, EditorView.decorations.from(CHAMP_POIGNEES, decorations), PLUGIN_SURVOL];
}
