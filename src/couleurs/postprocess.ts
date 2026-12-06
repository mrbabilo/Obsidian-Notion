/**
 * Lecture des couleurs de bloc (tâche 13) : poser la classe `nf-c-*` sur l'élément rendu.
 *
 * En lecture, Obsidian masque nativement les commentaires `%%…%%` : le marqueur n'existe **pas**
 * dans le HTML rendu (relecture I3). La seule source de vérité est le **texte brut de la
 * section** — `ctx.getSectionInfo(el).text` — que le post-processeur (ci-dessous) fournit à la
 * fonction pure `appliquerCouleurLecture`. La couleur lue est celle de la **dernière ligne non
 * vide** de la section : le marqueur vit en fin de bloc (voir `marqueur.ts`).
 */
import { CLASSES_COULEURS, lireMarqueur, type CléCouleur } from "./marqueur";

/** Ce que `MarkdownPostProcessorContext.getSectionInfo` rend quand il connaît la section. */
interface InfoSection {
	/** Le texte peut manquer (sections sans source connue, `SectionCache.text` est facultatif). */
	text?: string;
}

/** Le minimum du contexte d'Obsidian utilisé ici (le même contrat que `MarkdownPostProcessorContext`). */
export interface ContexteSection {
	getSectionInfo(el: HTMLElement): InfoSection | null;
}

/**
 * Pose la classe `nf-c-*` lue sur `el` et le rend. Pur et idempotent : les classes `nf-c-*`
 * précédentes sont retirées avant la pose (une section re-rendue ne cumule pas), une section
 * sans marqueur sort **inchangée**, jamais d'exception.
 */
export function appliquerCouleurLecture(el: HTMLElement, texteSection: string): HTMLElement {
	const lignes = texteSection.split("\n");
	let dernière = "";
	for (let i = lignes.length - 1; i >= 0; i--) {
		const ligne = lignes[i] ?? "";
		if (ligne.trim() !== "") {
			dernière = ligne;
			break;
		}
	}
	if (dernière === "") return el;
	const { couleur } = lireMarqueur(dernière);
	if (couleur === null) return el;
	for (const classe of [...el.classList]) {
		if (classe.startsWith("nf-c-")) el.classList.remove(classe);
	}
	el.classList.add(CLASSES_COULEURS[couleur as CléCouleur]);
	return el;
}

/**
 * Le post-processeur de lecture : branche `appliquerCouleurLecture` sur le contexte d'Obsidian.
 * `getSectionInfo` rend `null` quand la section n'a pas de source connue (aperçus, transclusions) :
 * rien n'est posé, jamais d'exception. L'enregistrement vit dans `main.ts`
 * (`registerMarkdownPostProcessor` — aucun conflit possible, contrairement aux langages de bloc).
 */
export function creerPostProcesseurCouleurs(): (el: HTMLElement, ctx: ContexteSection) => void {
	return (el, ctx) => {
		const info = ctx.getSectionInfo(el);
		if (info?.text !== undefined) appliquerCouleurLecture(el, info.text);
	};
}
