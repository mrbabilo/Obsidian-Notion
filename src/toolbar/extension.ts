/**
 * Toolbar de sélection : extension CodeMirror 6.
 *
 * ── Ce que l'on voit ──────────────────────────────────────────────────────────────────────────
 * Une sélection faite **au pointeur** (CodeMirror la pose avec l'événement utilisateur
 * `select.pointer`) fait apparaître une petite barre au-dessus de la sélection — l'idée décrite par
 * l'étude UI Notion ; la géométrie (`positionToolbar`) et toute l'interaction sont écrites ici de
 * zéro, **aucun code n'est porté** d'un cœur tiers (relecture M3 : idées seules du cœur AppFlowy,
 * AGPL). Cinq boutons : gras, italique, surlignage, code, lien. La sélection au clavier n'ouvre pas
 * la toolbar (v1 : le pointeur seul, comme le geste Notion ; le clavier est une extension v1.x).
 *
 * ── État ────────────────────────────────────────────────────────────────────────────────────────
 * Aucun champ d'état : rien ne se déduit de la toolbar pour l'éditeur (aucune décoration, aucun
 * attribut) — la barre vit dans un plugin de vue, comme une popover. Ses fermetures se lisent dans
 * les transactions de chaque mise à jour : document changé (une frappe, une application), sélection
 * changée autrement qu'au pointeur (clavier, caret), pression hors d'elle, Échap, perte du focus,
 * destruction. Après une application, la barre reste fermée (choix simple, noté au rapport) : la
 * sélection résultante appartient à l'éditeur, pas à la barre.
 *
 * ── Où elle n'apparaît pas ─────────────────────────────────────────────────────────────────────
 * Une lecture de l'arbre (`adapterArbre`, **une seule par affichage**, à la position de la sélection)
 * refuse code, frontmatter, math et nœud inconnu : la mise en forme markdown n'y a pas de sens
 * (conforme à Notion, qui ne formate pas dans un bloc de code). Une sélection multi-curseurs est
 * refusée aussi : la toolbar ne saurait servir qu'une plage.
 *
 * ── Applications ───────────────────────────────────────────────────────────────────────────────
 * L'API publique d'Obsidian (1.16.0) n'expose pas de commandes de mise en forme sur `Editor` :
 * chaque bouton écrit lui-même la transaction, planifiée par le module pur `mise-en-forme.ts`
 * (marqueurs markdown, bascule envelopper/déballer). `mousedown` est annulé sur la toolbar : la
 * sélection ne se perd pas en cliquant (ce qui éviterait aussi un `blur` — la barre ne ferme pas).
 *
 * ── Document ───────────────────────────────────────────────────────────────────────────────────
 * Comme la popover du menu slash : la toolbar naît dans le **document de l'éditeur** (celui d'une
 * fenêtre popout donc), avec un identifiant unique, et est retirée proprement à chaque fermeture —
 * aucun écouteur ni élément résiduel.
 */
import { Facet, type Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type PluginValue, type ViewUpdate } from "@codemirror/view";
import { setIcon } from "obsidian";
import type { NoeudSyntaxe } from "../arbre/adaptateur";
import { adapterArbre } from "../arbre/adaptateur";
import { blocAtomique } from "../poignees/bloc-atomique";
import { t } from "../i18n";
import { CLASSES_COULEURS, poserMarqueur, type CléCouleur } from "../couleurs/marqueur";
import { planEnveloppement, planLien, type ContexteSelection, type PlanFormat } from "./mise-en-forme";
import { côtéPalette, positionToolbar } from "./position";

// ───────────────────────── Réglages ─────────────────────────

export interface ReglagesToolbar {
	/** Afficher la toolbar sur une sélection au pointeur. */
	activees: boolean;
}

const REGLAGES_PAR_DEFAUT: ReglagesToolbar = Object.freeze({ activees: true });

/** Réglages de la toolbar, tels que l'extension les lit dans l'état (dernière valeur fournie). */
export const FACET_TOOLBAR: Facet<ReglagesToolbar, ReglagesToolbar> = Facet.define({
	combine: (valeurs) => valeurs[valeurs.length - 1] ?? REGLAGES_PAR_DEFAUT,
});

// ───────────────────────── Où la mise en forme a un sens ─────────────────────────

/** Blocs dans lesquels la toolbar ne s'affiche pas : ni code, ni frontmatter, ni math, ni dérive d'Obsidian. */
const REFUSÉS: ReadonlySet<string> = new Set(["code", "frontmatter", "math", "inconnu"]);

/** Vrai si aucun nœud de la chaîne d'ancêtres n'est refusé (tableaux et citations inclus : on y formate). */
function miseEnFormePossible(racine: NoeudSyntaxe): boolean {
	const pile: NoeudSyntaxe[] = [racine];
	for (let n = pile.pop(); n !== undefined; n = pile.pop()) {
		if (REFUSÉS.has(n.nom)) return false;
		for (const enfant of n.enfants) pile.push(enfant);
	}
	return true;
}

// ───────────────────────── Les cinq boutons ─────────────────────────

interface DefBouton {
	/** Clé i18n du libellé (aria-label, title). */
	cle: string;
	/** Icône Obsidian native. */
	icone: string;
	/** Classe propre du bouton (`.nf-toolbar__gras`…). */
	classe: string;
	/** Plan de la transaction, calculé pur. */
	planifier(contexte: ContexteSelection): PlanFormat | null;
}

const BOUTONS: readonly DefBouton[] = [
	{ cle: "toolbar.gras", icone: "bold", classe: "nf-toolbar__gras", planifier: (contexte) => planEnveloppement(contexte, "**") },
	{ cle: "toolbar.italique", icone: "italic", classe: "nf-toolbar__italique", planifier: (contexte) => planEnveloppement(contexte, "*") },
	{ cle: "toolbar.surlignage", icone: "highlighter", classe: "nf-toolbar__surlignage", planifier: (contexte) => planEnveloppement(contexte, "==") },
	{ cle: "toolbar.code", icone: "code", classe: "nf-toolbar__code", planifier: (contexte) => planEnveloppement(contexte, "`") },
	{ cle: "toolbar.lien", icone: "link", classe: "nf-toolbar__lien", planifier: planLien },
];

/** Événement utilisateur posé sur les transactions d'application (historique, tests). */
const EVENEMENT_APPLICATION = "input.notion-flow.toolbar";
/** Clé de la demande de mesure : une seule en attente, remplacée à chaque mise à jour. */
const CLE_MESURE = "notion-flow.toolbar";

/** La toolbar affichée : son élément et la plage de sélection qu'elle sert. */
interface Boite {
	readonly el: HTMLElement;
	readonly plage: { de: number; à: number };
}

/** Élément visé par un événement, remonté à un ancêtre de classe donnée ; `null` sinon. Sans `instanceof` : la cible peut venir d'une fenêtre popout. */
function dansBoite(cible: EventTarget | null, boite: HTMLElement): boolean {
	const noeud = cible as Node | null;
	return noeud !== null && typeof noeud.nodeType === "number" && boite.contains(noeud);
}

/**
 * Le panneau de couleurs s'il est ouvert, remis en placement bas pour la mesure (une écriture de
 * classe dans la lecture, nécessaire : le rectangle mesuré doit être celui du placement bas —
 * le côté est re-tranché à l'écriture du cycle).
 */
function panneauOuvert(rangée: HTMLElement): HTMLElement | null {
	const panneau = rangée.querySelector<HTMLElement>(".nf-toolbar__palette");
	if (!panneau || panneau.hidden) return null;
	panneau.classList.remove("nf-toolbar__palette--haut");
	return panneau;
}

/** Tranche le côté du panneau ouvert (géométrie pure {@link côtéPalette}) et pose la classe qui le place. */
function poserCôtéPalette(panneau: HTMLElement, rangée: HTMLElement, éditeur: { top: number; height: number }): void {
	const rangéeRect = rangée.getBoundingClientRect();
	const panneauRect = panneau.getBoundingClientRect();
	// L'écart rangée→panneau est mesuré, pas déduit du CSS : il vaut ce que le thème pose vraiment.
	const écart = panneauRect.top - rangéeRect.bottom;
	const côté = côtéPalette(
		panneauRect.bottom - éditeur.top,
		rangéeRect.top - écart - panneauRect.height - éditeur.top,
		éditeur.height,
	);
	panneau.classList.toggle("nf-toolbar__palette--haut", côté === "haut");
}

/** Dessine l'état : ouvre, replace ou ferme la toolbar au fil des transactions. */
class VueToolbar implements PluginValue {
	private readonly view: EditorView;
	private boite: Boite | null = null;
	private readonly surPression = (evenement: Event): void => {
		// Une pression hors de la toolbar ferme (clic ailleurs, début d'une nouvelle sélection) ;
		// une pression dedans est laissée aux boutons (le mousedown de la toolbar est annulé).
		if (this.boite !== null && !dansBoite(evenement.target, this.boite.el)) this.cacher();
	};

	constructor(view: EditorView) {
		this.view = view;
		// En capture : avant les gestionnaires de l'éditeur et de tout autre plugin.
		view.dom.ownerDocument.addEventListener("mousedown", this.surPression, true);
	}

	update(miseAJour: ViewUpdate): void {
		if (!miseAJour.state.facet(FACET_TOOLBAR).activees) {
			this.cacher();
			return;
		}
		if (miseAJour.docChanged) {
			// Une frappe, une application, un dépôt : le texte a bougé, la barre est périmée.
			this.cacher();
			return;
		}
		if (miseAJour.selectionSet) {
			// La dernière transaction qui a posé la sélection décide : au pointeur (`select.pointer`,
			// l'événement que CodeMirror pose sur une sélection à la souris) la barre s'ouvre —
			// sélection non vide et autorisée ; à toute autre origine (clavier, caret) elle se ferme.
			let auPointeur = false;
			for (const tr of miseAJour.transactions) {
				if (tr.selection) auPointeur = tr.isUserEvent("select.pointer");
			}
			if (auPointeur) this.afficher();
			else this.cacher();
			return;
		}
		// Défilement, redimensionnement, tout autre mise à jour : la barre reste collée à sa sélection.
		if (this.boite !== null) this.repositionner();
	}

	destroy(): void {
		this.view.dom.ownerDocument.removeEventListener("mousedown", this.surPression, true);
		this.cacher();
	}

	/** Échap avec le focus dans l'éditeur : la barre se ferme, la touche reste à l'éditeur. Public : appelé par les `eventHandlers` du plugin (CM lie `this`). */
	touche(evenement: KeyboardEvent): void {
		if (this.boite !== null && evenement.key === "Escape") this.cacher();
	}

	/** L'éditeur perd le focus (autre note, autre panneau) : la sélection n'est plus servie. Public : idem. */
	perduFocus(): void {
		this.cacher();
	}

	/** Ouvre (ou replace) la toolbar sur la sélection courante, si elle a le droit d'être servie. */
	private afficher(): void {
		const { main, ranges } = this.view.state.selection;
		if (ranges.length !== 1 || main.empty) {
			this.cacher();
			return;
		}
		const plage = { de: main.from, à: main.to };
		const déjàOuverte = this.boite;
		if (déjàOuverte && déjàOuverte.plage.de === plage.de && déjàOuverte.plage.à === plage.à) return;
		// Une seule lecture d'arbre par affichage, à la position de la sélection.
		if (!miseEnFormePossible(adapterArbre(this.view.state)(plage.de))) {
			this.cacher();
			return;
		}
		if (déjàOuverte) {
			// Même document d'élément, nouvelle plage : la barre est déjà là, elle suivra à la mesure.
			this.boite = { el: déjàOuverte.el, plage };
		} else {
			this.boite = this.construire(plage);
		}
		this.repositionner();
	}

	/** Construit la toolbar dans le document de l'éditeur (popout compris) et la pose dans le corps. */
	private construire(plage: { de: number; à: number }): Boite {
		const doc = this.view.dom.ownerDocument;
		const el = doc.createElement("div");
		el.id = `nf-toolbar-${++compteurBoites}`;
		el.className = "nf-toolbar";
		el.setAttribute("role", "toolbar");
		el.setAttribute("aria-label", t("toolbar.titre"));
		for (const def of BOUTONS) {
			const bouton = doc.createElement("button");
			bouton.type = "button";
			bouton.className = `nf-toolbar__bouton ${def.classe}`;
			bouton.setAttribute("aria-label", t(def.cle));
			bouton.title = t(def.cle);
			// La toolbar ne prend jamais le focus (tabindex −1) : l'utilisateur continue de taper.
			bouton.tabIndex = -1;
			setIcon(bouton, def.icone);
			bouton.addEventListener("click", (evenement) => {
				evenement.preventDefault();
				evenement.stopPropagation();
				this.appliquer(def);
			});
			el.appendChild(bouton);
		}
		el.appendChild(this.boutonCouleur(doc));
		el.appendChild(this.palette(doc));
		// Annulé : cliquer dans la barre (bouton, écart, bord) ne déplace ni le focus ni la sélection.
		el.addEventListener("mousedown", (evenement) => evenement.preventDefault());
		doc.body.appendChild(el);
		return { el, plage };
	}

	/** Le sixième bouton : la palette des 19 couleurs (comme le sélecteur de Notion). */
	private boutonCouleur(doc: Document): HTMLButtonElement {
		const bouton = doc.createElement("button");
		bouton.type = "button";
		bouton.className = "nf-toolbar__bouton nf-toolbar__couleur";
		bouton.setAttribute("aria-label", t("toolbar.couleur"));
		bouton.title = t("toolbar.couleur");
		bouton.tabIndex = -1;
		setIcon(bouton, "palette");
		bouton.addEventListener("click", (evenement) => {
			evenement.preventDefault();
			evenement.stopPropagation();
			this.basculerPalette();
		});
		return bouton;
	}

	/** Le panneau des 19 couleurs : un point de palette et le libellé français par entrée. */
	private palette(doc: Document): HTMLElement {
		const panneau = doc.createElement("div");
		panneau.className = "nf-toolbar__palette";
		panneau.hidden = true;
		panneau.setAttribute("role", "menu");
		panneau.setAttribute("aria-label", t("couleurs.titre"));
		for (const cle of Object.keys(CLASSES_COULEURS) as CléCouleur[]) {
			const item = doc.createElement("button");
			item.type = "button";
			item.tabIndex = -1;
			item.className = "nf-toolbar__couleur-item";
			item.setAttribute("role", "menuitem");
			const libelle = t(`couleurs.${cle}`);
			item.setAttribute("aria-label", libelle);
			item.title = libelle;
			const point = doc.createElement("span");
			point.className = "nf-toolbar__couleur-point";
			// `default` n'a pas de palette : un point vide (héritage), les autres portent leur couleur.
			if (cle !== "default") point.style.background = `var(--nf-palette-${cle})`;
			item.append(point, doc.createTextNode(libelle));
			item.addEventListener("click", (evenement) => {
				evenement.preventDefault();
				evenement.stopPropagation();
				this.appliquerCouleur(cle);
			});
			panneau.appendChild(item);
		}
		return panneau;
	}

	/**
	 * Ouvre ou ferme la palette ; l'ouvrir referme l'autre état, la fermeture de la toolbar la
	 * retire. Le côté d'ouverture (bas, ou au-dessus quand la rangée est posée bas) est tranché
	 * par la mesure du cycle qui suit — {@link repositionner} le re-tranche à chaque défilement.
	 */
	private basculerPalette(): void {
		const panneau = this.boite?.el.querySelector<HTMLElement>(".nf-toolbar__palette");
		if (!panneau) return;
		panneau.hidden = !panneau.hidden;
		if (panneau.hidden) {
			panneau.classList.remove("nf-toolbar__palette--haut");
			return;
		}
		this.repositionner();
	}

	/**
	 * La couleur du bouton cliqué se pose en fin de **dernière ligne du bloc atomique** servi par la
	 * toolbar (bloc de la tête de sélection ; une ligne seule en repli). Le document change : la
	 * mise à jour ferme toolbar et palette (choix v1, noté au rapport).
	 */
	private appliquerCouleur(cle: CléCouleur): void {
		const { state } = this.view;
		const arbre = adapterArbre(state);
		const doc = state.doc;
		const pos = state.selection.main.head;
		const bloc = blocAtomique(arbre(pos), doc, arbre);
		const ligne = doc.line(bloc?.ligneFin ?? doc.lineAt(pos).number);
		this.view.dispatch({
			changes: { from: ligne.from, to: ligne.to, insert: poserMarqueur(ligne.text, cle) },
			userEvent: EVENEMENT_APPLICATION,
		});
	}

	/** Applique le plan du bouton sur la plage servie ; le document change, la mise à jour ferme. */
	private appliquer(def: DefBouton): void {
		const boite = this.boite;
		if (!boite) return;
		const { doc } = this.view.state;
		const ligneDe = doc.lineAt(boite.plage.de);
		const ligneÀ = doc.lineAt(boite.plage.à);
		const contexte: ContexteSelection = {
			de: boite.plage.de,
			texte: doc.sliceString(boite.plage.de, boite.plage.à),
			// Bornées à la ligne : la bascule ne regarde que les marqueurs d'à côté (un lien à cheval
			// sur deux lignes n'est pas un lien à défaire).
			avant: doc.sliceString(ligneDe.from, boite.plage.de),
			après: doc.sliceString(boite.plage.à, ligneÀ.to),
		};
		const plan = def.planifier(contexte);
		if (!plan) {
			this.cacher();
			return;
		}
		this.view.dispatch({
			changes: { from: plan.de, to: plan.à, insert: plan.texte },
			selection: { anchor: plan.caretDe, head: plan.caretÀ },
			userEvent: EVENEMENT_APPLICATION,
		});
	}

	/** Recolle la toolbar à sa sélection (défilement, redimensionnement). Sélection rendue nulle part : ferme. */
	private repositionner(): void {
		const boite = this.boite;
		if (!boite) return;
		this.view.requestMeasure({
			key: CLE_MESURE,
			read: (vue) => ({
				de: vue.coordsAtPos(boite.plage.de),
				à: vue.coordsAtPos(boite.plage.à),
				éditeur: vue.scrollDOM.getBoundingClientRect(),
				largeurToolbar: boite.el.offsetWidth,
				palette: panneauOuvert(boite.el),
			}),
			write: (mesure) => {
				if (this.boite !== boite) return; // fermée entre la demande et la mesure
				if (mesure.de === null || mesure.à === null) {
					this.cacher(); // la sélection n'est plus rendue (hors de la zone visible)
					return;
				}
				// Rectangle englobant la sélection (première et dernière extrémité rendues), ramené au
				// repère de la zone visible de l'éditeur — celui qu'attend la géométrie pure.
				const rect = {
					top: Math.min(mesure.de.top, mesure.à.top) - mesure.éditeur.top,
					bottom: Math.max(mesure.de.bottom, mesure.à.bottom) - mesure.éditeur.top,
					left: Math.min(mesure.de.left, mesure.à.left) - mesure.éditeur.left,
					right: Math.max(mesure.de.right, mesure.à.right) - mesure.éditeur.left,
					largeur:
						Math.max(mesure.de.right, mesure.à.right) - Math.min(mesure.de.left, mesure.à.left),
				};
				const position = positionToolbar(rect, mesure.éditeur.height, mesure.largeurToolbar, mesure.éditeur.width);
				boite.el.style.top = `${mesure.éditeur.top + position.top}px`;
				boite.el.style.left = `${mesure.éditeur.left + position.left}px`;
				// Le panneau ouvert suit la rangée : son côté est re-tranché sur les mêmes mesures.
				if (mesure.palette) poserCôtéPalette(mesure.palette, boite.el, mesure.éditeur);
			},
		});
	}

	/** Retire la toolbar du document. Peut être appelée plusieurs fois. */
	private cacher(): void {
		this.boite?.el.remove();
		this.boite = null;
	}
}

let compteurBoites = 0;

const PLUGIN_TOOLBAR: Extension = ViewPlugin.fromClass(VueToolbar, {
	eventHandlers: {
		keydown(evenement) {
			this.touche(evenement);
			return false;
		},
		blur() {
			this.perduFocus();
		},
	},
});

/** Extension complète de la toolbar pour ces réglages : le réglage lu, la vue qui l'affiche. */
export function creerExtensionToolbar(reglages: ReglagesToolbar): Extension {
	return [FACET_TOOLBAR.of(reglages), PLUGIN_TOOLBAR];
}
