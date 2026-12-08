/**
 * Lecture des puces personnalisées (tâche 16) : poser la classe `nf-liste--{preset}` sur l'élément
 * `ul`/`ol` rendu.
 *
 * En lecture, Obsidian masque nativement les commentaires `%%…%%` : le marqueur n'existe **pas**
 * dans le HTML rendu (relecture I3 des couleurs). La seule source de vérité est le **texte brut de
 * la section** — `ctx.getSectionInfo(el).text` — que le post-processeur (ci-dessous) fournit à la
 * fonction pure `appliquerPucesLecture`. La section d'une liste commence par son premier item : le
 * marqueur ne vaut que sur la **première ligne non vide** de la section — un marqueur plus bas est
 * ignoré, comme en live preview (`plageListe`, première ligne du bloc).
 *
 * La classe `nf-liste--perso` (caractère hors preset) voyage avec la variable CSS `--nf-puce`,
 * posée via `style.setProperty` avec une valeur **quotée** (`JSON.stringify`) : aucune donnée du
 * document ne peut s'échapper vers le sélecteur (entrées non fiables, SavoirIA).
 */
import { classeListe, lireStyleListe } from "./marqueur";

/** Ce que `MarkdownPostProcessorContext.getSectionInfo` rend quand il connaît la section. */
interface InfoSection {
	/** Le texte peut manquer (sections sans source connue, `SectionCache.text` est facultatif). */
	text?: string;
}

/** Le minimum du contexte d'Obsidian utilisé ici (le même contrat que `MarkdownPostProcessorContext`). */
export interface ContexteSection {
	getSectionInfo(el: HTMLElement): InfoSection | null;
}

/** Les classes posées par ce post-processeur (seules celles-ci sont retirées au re-rendu). */
function estClasseListe(classe: string): boolean {
	return classe.startsWith("nf-liste--");
}

/**
 * Pose la classe `nf-liste--*` lue sur `el` et le rend. Pur et idempotent : les classes
 * `nf-liste--*` précédentes sont retirées avant la pose (une section re-rendue ne cumule pas), une
 * section sans marqueur **première ligne** sort **inchangée**, jamais d'exception. La classe ne se
 * pose que sur un `ul`/`ol` (refus par défaut ailleurs : un marqueur dans un paragraphe ne décore
 * rien). Le nettoyage ne couvre que le chemin où un style est posé : si le marqueur est **retiré**
 * du texte entre deux rendus, c'est le re-rendu d'Obsidian — qui reconstruit l'élément — qui fait
 * disparaître la classe, comme pour les couleurs (T13) ; ce module ne nettoie pas un élément sans
 * marqueur.
 */
export function appliquerPucesLecture(el: HTMLElement, texteSection: string): HTMLElement {
	const balise = el.tagName.toUpperCase();
	if (balise !== "UL" && balise !== "OL") return el;
	for (const ligne of texteSection.split("\n")) {
		if (ligne.trim() === "") continue; // lignes d'amorce (blancs) : la première non vide est la première de la liste
		const { style } = lireStyleListe(ligne);
		if (style === null) return el; // pas de marqueur (ou refusé) sur la première ligne : inchangé
		for (const classe of [...el.classList]) {
			if (estClasseListe(classe)) el.classList.remove(classe);
		}
		el.classList.add(classeListe(style));
		if (classeListe(style) === "nf-liste--perso") {
			el.style.setProperty("--nf-puce", JSON.stringify(style + " "));
		} else {
			el.style.removeProperty("--nf-puce"); // retour de perso vers un preset : la variable inline ne traîne pas
		}
		return el;
	}
	return el;
}

/**
 * Le post-processeur de lecture : branche `appliquerPucesLecture` sur le contexte d'Obsidian.
 * `getSectionInfo` rend `null` quand la section n'a pas de source connue (aperçus, transclusions) :
 * rien n'est posé, jamais d'exception. L'enregistrement vit dans `main.ts`
 * (`registerMarkdownPostProcessor` — aucun conflit possible, contrairement aux langages de bloc).
 */
export function creerPostProcesseurPuces(): (el: HTMLElement, ctx: ContexteSection) => void {
	return (el, ctx) => {
		const info = ctx.getSectionInfo(el);
		if (info?.text !== undefined) appliquerPucesLecture(el, info.text);
	};
}
