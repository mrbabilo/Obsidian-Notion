/**
 * Extension CodeMirror 6 des couleurs de bloc (tâche 13).
 *
 * ── Ce que fait l'extension ──────────────────────────────────────────────────────────────────────
 * Pour chaque ligne visible portant un marqueur `%%couleur: x%%` (module pur `marqueur.ts`) :
 *  - la **classe `nf-c-*`** est posée sur les lignes du **bloc atomique porteur** (le bloc du
 *    plugin : une ligne de paragraphe, un item de liste entier, une citation) — la couleur suit le
 *    bloc, comme Notion ; en repli (bloc introuvable), la seule ligne du marqueur ;
 *  - le **marqueur est masqué** par `Decoration.mark({ class: "nf-marqueur-masque" })` + CSS
 *    `display: none` — jamais par une `LineDecoration`, qui ne peut masquer qu'une ligne entière
 *    (relecture n° 2, B1). Le marqueur **réapparaît quand la sélection le touche**, prédicat de la
 *    6b : `selection.ranges.some(r => r.from <= à && r.to >= de)`.
 *
 * ── Ce que l'extension ne fait pas ───────────────────────────────────────────────────────────────
 * En lecture, le post-processeur (`postprocess.ts`) fait le travail depuis le texte de section ;
 * en live preview, Obsidian rend lui-même nos blocs stylés (route native de la 6a) : aucune
 * décoration à poser dans leurs widgets. Le marqueur n'est ni posé ni retiré ici — les entrées
 * « Couleur » (toolbar, menu « … ») écrivent les transactions ; cette extension ne fait que lire
 * le document courant.
 *
 * ── État ─────────────────────────────────────────────────────────────────────────────────────────
 * Aucun état par chemin de fichier à tenir : les décorations se **dérivent** du document et de la
 * sélection à chaque mise à jour (doc, sélection ou fenêtre visible changée) — changer de fichier
 * dans un volet change `doc`, donc reconstruit tout, sans cache à invalider. La comparaison
 * `eq()` de la discipline 6b est inutile : l'ensemble est neuf à chaque reconstruction et jamais
 * comparé à un ancien.
 */
import { type Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type PluginValue, type ViewUpdate } from "@codemirror/view";
import { adapterArbre, type NoeudSyntaxe } from "../arbre/adaptateur";
import { blocAtomique } from "../poignees/bloc-atomique";
import { CLASSES_COULEURS, lireMarqueur, plageMarqueur } from "./marqueur";

/** Blocs où un marqueur ne colore rien : ni code, ni frontmatter, ni math, ni dérive d'Obsidian. */
const REFUSÉS: ReadonlySet<string> = new Set(["code", "frontmatter", "math", "inconnu"]);

/** Vrai si un nœud refusé se trouve dans la chaîne du bloc porteur. Les **jetons** en ligne
 * (`inline-code`, `$math$` — l'adaptateur les nomme « code » et « math » avec `jeton: true`) sont
 * ignorés : ils décrivent une étendue de texte, pas la nature du bloc — un paragraphe qui commence
 * par du code en ligne reste un paragraphe à colorer (relecture T13, Important 2). */
function blocAutorisé(racine: NoeudSyntaxe): boolean {
	const pile: NoeudSyntaxe[] = [racine];
	for (let n = pile.pop(); n !== undefined; n = pile.pop()) {
		if (n.jeton !== true && REFUSÉS.has(n.nom)) return false;
		for (const enfant of n.enfants) pile.push(enfant);
	}
	return true;
}

/** Construit les décorations des marqueurs visibles : classes de lignes du bloc + masque du marqueur. */
function construire(vue: EditorView): DecorationSet {
	const arbre = adapterArbre(vue.state);
	const doc = vue.state.doc;
	const selection = vue.state.selection;
	const éléments: { de: number; à: number; déco: Decoration }[] = [];

	for (const { from, to } of vue.visibleRanges) {
		for (let pos = from; pos <= to; ) {
			const ligne = doc.lineAt(pos);
			const lecture = lireMarqueur(ligne.text);
			if (lecture.couleur !== null) {
				const noeud = arbre(ligne.from);
				if (blocAutorisé(noeud)) {
					const classe = CLASSES_COULEURS[lecture.couleur];
					// Les lignes du bloc atomique porteur ; en repli (bloc introuvable), la seule ligne.
					const bloc = blocAtomique(noeud, doc, arbre);
					const début = bloc?.ligneDebut ?? ligne.number;
					const fin = bloc?.ligneFin ?? ligne.number;
					for (let numero = début; numero <= fin; numero++) {
						const l = doc.line(numero);
						éléments.push({ de: l.from, à: l.from, déco: Decoration.line({ class: classe }) });
					}
					const plage = plageMarqueur(ligne.text, ligne.from);
					if (plage !== null && !selection.ranges.some((r) => r.from <= plage.à && r.to >= plage.de)) {
						éléments.push({ de: plage.de, à: plage.à, déco: Decoration.mark({ class: "nf-marqueur-masque" }) });
					}
				}
			}
			pos = ligne.to + 1;
		}
	}
	return Decoration.set(
		éléments.map(({ de, à, déco }) => déco.range(de, à)),
		true,
	);
}

/** Plugin de vue : reconstruit les décorations quand le document, la sélection ou la fenêtre bouge. */
const PLUGIN_COULEURS = ViewPlugin.fromClass(
	class implements PluginValue {
		decorations: DecorationSet;

		constructor(view: EditorView) {
			this.decorations = construire(view);
		}

		update(miseAJour: ViewUpdate): void {
			if (miseAJour.docChanged || miseAJour.selectionSet || miseAJour.viewportChanged) {
				this.decorations = construire(miseAJour.view);
			}
		}
	},
	{ decorations: (v) => v.decorations },
);

/** L'extension des couleurs de bloc : sans réglage en v1 (toujours active). */
export function creerExtensionCouleurs(): Extension {
	return PLUGIN_COULEURS;
}
