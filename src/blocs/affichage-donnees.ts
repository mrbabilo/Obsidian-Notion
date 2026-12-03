import { t } from "../i18n";

/*
 * Mise à jour **en place** de l'affichage d'une progression ou d'une évaluation.
 *
 * Ces fonctions ne créent aucun élément : elles reflètent une valeur dans le DOM produit par
 * `creerElementBloc` (rendu initial) puis par la liaison aux données (rafraîchissement quand la
 * propriété change, affichage optimiste d'un clic). Mettre à jour en place plutôt que reconstruire
 * garde le focus clavier sur l'étoile qui vient d'être activée.
 */

/** Valeur d'une progression bornée à [0, 100]. */
export function progressionBornee(brute: number): number {
	return Math.min(100, Math.max(0, brute));
}

/** Note entière bornée à [0, max]. */
export function noteBornee(brute: number, max: number): number {
	return Math.min(max, Math.max(0, Math.round(brute)));
}

/** Reflète une progression (0–100) ou son absence (`null`) dans un `.nf-progress`. */
export function majProgression(racine: HTMLElement, valeur: number | null): void {
	const piste = racine.querySelector<HTMLElement>(".nf-progress__piste");
	const remplissage = racine.querySelector<HTMLElement>(".nf-progress__remplissage");
	const texte = racine.querySelector<HTMLElement>(".nf-progress__valeur");
	racine.classList.toggle("nf-progress--vide", valeur === null);
	if (!piste || !remplissage || !texte) return;
	if (valeur === null) {
		remplissage.style.width = "0%";
		piste.removeAttribute("aria-valuenow");
		piste.setAttribute("aria-valuetext", t("bloc.progress.vide"));
		texte.textContent = t("bloc.progress.vide");
		return;
	}
	const borne = progressionBornee(valeur);
	remplissage.style.width = `${borne}%`;
	piste.setAttribute("aria-valuenow", String(Math.round(borne)));
	piste.removeAttribute("aria-valuetext");
	texte.textContent = `${Math.round(borne)} %`;
}

/**
 * Reflète une note (`null` = pas de note) dans un `.nf-rating`. La valeur peut être décimale ou hors
 * bornes : elle est arrondie et bornée à [0, `max`] pour l'affichage.
 *
 * Si le bloc est interactif (`role="radiogroup"`), l'étoile de la note est `aria-checked` et le
 * point d'entrée clavier (`tabindex="0"`) est l'étoile cochée, ou la première sans note.
 */
export function majEvaluation(racine: HTMLElement, brute: number | null, max: number): void {
	const note = brute === null ? null : noteBornee(brute, max);
	const interactif = racine.getAttribute("role") === "radiogroup";
	racine.classList.toggle("nf-rating--vide", note === null);
	if (!interactif) {
		racine.setAttribute(
			"aria-label",
			note === null ? t("bloc.rating.vide") : t("bloc.rating.libelle", { valeur: note, max }),
		);
	}
	const entree = note !== null && note > 0 ? note : 1;
	racine.querySelectorAll<HTMLElement>(".nf-rating__etoile").forEach((etoile, index) => {
		const rang = index + 1;
		const pleine = note !== null && rang <= note;
		etoile.classList.toggle("nf-rating__etoile--pleine", pleine);
		etoile.textContent = pleine ? "★" : "☆";
		if (interactif) {
			etoile.setAttribute("aria-checked", String(note !== null && rang === note));
			etoile.tabIndex = rang === entree ? 0 : -1;
		}
	});
}
