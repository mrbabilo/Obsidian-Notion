/**
 * Panneau des propriétés replié (tâche 18).
 *
 * On ne réimplémente pas le panneau natif d'Obsidian (`panneau natif conservé`) : on pose une
 * classe sur le corps du document, et `styles.css` ramène sous cette classe la **variable
 * d'Obsidian** `--metadata-display-editing` à `none`. C'est la règle de l'hôte qui masque
 * `.metadata-container` en édition — aucune bataille de spécificité, aucun `!important`, et la
 * lecture (`--metadata-display-reading`) n'est pas touchée. La variable est déclarée par Obsidian
 * sur `body` : une classe sur le même élément la surclasse par spécificité.
 *
 * `racine` existe pour les tests et les fenêtres détachées ; en usage normal, c'est le corps.
 */
export const CLASSE_PANNEAU_REPLIE = "nf-proprietes-repliees";

/** Pose (`true`) ou retire (`false`) la classe du panneau replié. Idempotent. */
export function appliquerPanneauProprietes(replie: boolean, racine: HTMLElement = document.body): void {
	racine.classList.toggle(CLASSE_PANNEAU_REPLIE, replie);
}
