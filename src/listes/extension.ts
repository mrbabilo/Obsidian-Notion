/**
 * Extension CodeMirror 6 des listes à puces personnalisées (tâche 16).
 *
 * ── Ce que fait l'extension ──────────────────────────────────────────────────────────────────────
 * Pour chaque ligne visible portant un marqueur `%%puces: <valeur>%%` (module pur `marqueur.ts`) :
 *  - la **classe `nf-liste--{preset}`** (ou `nf-liste--perso`) est posée sur **toutes les lignes de
 *    la liste** — la plage de `plageListe` (l'item marqué, ses sous-items, ses continuations et ses
 *    frères, modèle `blocAtomique` T9) — par `Decoration.line` de classe, valide ici (on colore des
 *    lignes, on ne masque rien par ligne) ;
 *  - pour un caractère hors preset (`nf-liste--perso`), le **caractère voyage en variable CSS
 *    `--nf-puce`** posée en attribut `style` de la ligne — valeur **quotée** (`JSON.stringify`),
 *    aucun échappement possible vers le sélecteur : les données du document ne sont pas fiables ;
 *  - le **marqueur est masqué** par `Decoration.mark({ class: "nf-marqueur-masque" })` + CSS
 *    `display: none` — même discipline que les couleurs (T13, relecture n° 2 B1 : jamais une
 *    `LineDecoration` pour masquer). Le marqueur **réapparaît quand la sélection le touche**,
 *    prédicat de la 6b : `selection.ranges.some(r => r.from <= à && r.to >= de)`.
 *
 * ── Ce que l'extension ne fait pas ───────────────────────────────────────────────────────────────
 * En lecture, le post-processeur (`postprocess.ts`) fait le travail depuis le texte de section.
 * Le marqueur n'est ni posé ni retiré ici — il s'écrit à la main dans la première ligne de la
 * liste ; cette extension ne fait que lire le document courant. Aucun état par chemin de fichier :
 * les décorations se dérivent du document et de la sélection à chaque mise à jour (même discipline
 * que les couleurs, T13), changer de fichier dans un volet change `doc` et reconstruit tout.
 */
import { type Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type PluginValue, type ViewUpdate } from "@codemirror/view";
import { adapterArbre } from "../arbre/adaptateur";
import { classeListe, lireStyleListe, plageListe, plageMarqueurListe } from "./marqueur";

/** Construit les décorations des marqueurs visibles : classes de lignes de la liste + masque du marqueur. */
function construire(vue: EditorView): DecorationSet {
	const arbre = adapterArbre(vue.state);
	const doc = vue.state.doc;
	const selection = vue.state.selection;
	const éléments: { de: number; à: number; déco: Decoration }[] = [];

	for (const { from, to } of vue.visibleRanges) {
		for (let pos = from; pos <= to; ) {
			const ligne = doc.lineAt(pos);
			const lecture = lireStyleListe(ligne.text);
			if (lecture.style !== null) {
				const bloc = plageListe(arbre(ligne.from), ligne.number, doc, arbre);
				if (bloc !== null) {
					const classe = classeListe(lecture.style);
					// Un caractère hors preset : la variable CSS porte le caractère (quoté, sans échappement).
					const attributs =
						classe === "nf-liste--perso" ? { style: `--nf-puce: ${JSON.stringify(lecture.style + " ")}` } : undefined;
					for (let numero = bloc.ligneDebut; numero <= bloc.ligneFin; numero++) {
						const l = doc.line(numero);
						éléments.push({ de: l.from, à: l.from, déco: Decoration.line({ class: classe, attributes: attributs }) });
					}
					const plage = plageMarqueurListe(ligne.text, ligne.from);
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
const PLUGIN_LISTES = ViewPlugin.fromClass(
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

/** L'extension des listes à puces personnalisées : sans réglage en v1 (toujours active). */
export function creerExtensionListes(): Extension {
	return PLUGIN_LISTES;
}
