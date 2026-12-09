/**
 * Géométrie de la toolbar de sélection, écrite à partir de l'idée seule décrite par l'étude UI
 * Notion (« petite barre au-dessus de la sélection, en dessous si la sélection touche le haut ») :
 * **aucune ligne de code n'est portée** d'un cœur tiers (relecture M3, idées seules AppFlowy AGPL).
 *
 * Module pur : des nombres entrent, des nombres sortent ; aucun accès au DOM ni à CodeMirror.
 *
 * ── Convention de repère ────────────────────────────────────────────────────────────────────────
 * `rect` et le résultat sont en coordonnées **relatives à la zone visible de l'éditeur** (0 = coin
 * haut gauche du `scrollDOM`) : la toolbar ne quitte jamais ce que l'utilisateur voit — c'est « la
 * fenêtre » de la spécification. L'extension re-additionne l'origine du scrollDOM avant d'écrire le
 * style `position: fixed`.
 *
 * ── Règles ───────────────────────────────────────────────────────────────────────────────────────
 *  - **au-dessus** : le bas de la toolbar s'arrête à `MARGE` au-dessus du haut de la sélection ;
 *  - **en dessous** quand il n'y a pas la place au-dessus (sélection qui touche le haut) ;
 *  - si aucun côté ne peut la contenir (éditeur plus petit que la toolbar), elle se place du côté
 *    le plus spacieux puis est ramenée dans la zone : elle ne sort jamais, elle peut chevaucher ;
 *  - **clamp latéral** : centrée sur la sélection, ramenée à `MARGE_LATERALE` des bords.
 */

/** Marge verticale entre la sélection et la toolbar, en pixels. */
export const MARGE = 8;

/**
 * Hauteur de conception de la toolbar (une rangée de boutons), en pixels. Sert à décider du côté :
 * le placement réel suit la hauteur mesurée du DOM — si la toolbar réelle est plus haute, l'écart
 * visuel varie de quelques pixels, sans jamais la faire sortir de la zone (les bornes sont rappelées
 * après le choix du côté).
 */
export const HAUTEUR_TOOLBAR = 32;

/** Marge latérale minimale entre la toolbar et les bords de la zone visible, en pixels. */
export const MARGE_LATERALE = 8;

/** Rectangle de la sélection (coordonnées relatives à la zone visible de l'éditeur). */
export interface RectSelection {
	top: number;
	left: number;
	bottom: number;
	right: number;
	/** Largeur de la sélection ; absente (sélection d'un seul point) : centrage sur `left`. */
	largeur?: number;
}

function borne(valeur: number, minimum: number, maximum: number): number {
	return Math.min(Math.max(valeur, minimum), maximum);
}

/**
 * Position (coin haut gauche, relatif à la zone visible de l'éditeur) de la toolbar pour la
 * sélection `rect`, dans une zone visible de `hauteurEditor` × `largeurEditor` pixels.
 */
export function positionToolbar(
	rect: RectSelection,
	hauteurEditor: number,
	largeurToolbar: number,
	largeurEditor: number,
): { top: number; left: number } {
	const espaceHaut = rect.top - MARGE - HAUTEUR_TOOLBAR;
	const espaceBas = hauteurEditor - rect.bottom - MARGE - HAUTEUR_TOOLBAR;
	// Au-dessus par défaut ; en dessous si le haut ne suffit pas et que le bas est plus accueillant
	// (égalité de deux manques : le dessus gagne, comme le dessous n'apporterait rien de mieux).
	const auDessus = espaceHaut >= 0 || espaceHaut >= espaceBas;
	const crête = Math.max(MARGE, hauteurEditor - HAUTEUR_TOOLBAR - MARGE);
	const top = auDessus ? rect.top - MARGE - HAUTEUR_TOOLBAR : rect.bottom + MARGE;
	const centre = rect.left + (rect.largeur ?? 0) / 2 - largeurToolbar / 2;
	const leftPlancher = MARGE_LATERALE;
	// Toolbar plus large que la fenêtre : le plafond naturel serait négatif — elle est calée à la
	// marge gauche et déborde à droite (jamais de position négative ; ne se voit qu'aux très petits
	// panneaux, cas épinglé par un test).
	const leftPlafond = Math.max(leftPlancher, largeurEditor - largeurToolbar - MARGE_LATERALE);
	return { top: borne(top, MARGE, crête), left: borne(centre, leftPlancher, leftPlafond) };
}

// ── Panneau de couleurs ─────────────────────────────────────────────────────────────────────────

/** Côté d'ouverture du panneau de couleurs de la toolbar : « bas » sous la rangée, « haut » au-dessus. */
export type CôtéPalette = "bas" | "haut";

/**
 * Côté du panneau pour une rangée posée dans une zone visible de `hauteurEditor` pixels (mêmes
 * conventions que {@link positionToolbar} : coordonnées relatives à la zone). `basPanneau` est la
 * position que prendrait le **bas** du panneau ouvert vers le bas, `hautPanneau` celle que prendrait
 * son **haut** ouvert vers le haut. Vers le bas par défaut ; au-dessus seulement s'il déborde du
 * bas **et** tient au-dessus ; sinon vers le bas (un éditeur trop petit ne le pousse pas hors d'un
 * côté plutôt que de l'autre : rien de pire qu'avant le clamp, épinglé en réel le 2026-12-09).
 */
export function côtéPalette(basPanneau: number, hautPanneau: number, hauteurEditor: number): CôtéPalette {
	if (basPanneau <= hauteurEditor - MARGE) return "bas";
	return hautPanneau >= MARGE ? "haut" : "bas";
}
