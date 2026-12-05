/**
 * Plans purs des boutons de la toolbar de sélection : envelopper ou déballer une sélection avec un
 * marqueur markdown, ou en faire (ou défaire) un lien. L'API publique d'Obsidian (1.16.0) n'expose
 * pas de commandes de mise en forme sur `Editor` (`toggleBold` & cie sont absents de `obsidian.d.ts`)
 * : la toolbar écrit donc les transactions elle-même, à partir de ces plans purs et testés.
 *
 * Le basculement suit la même règle pour tous les marqueurs : les marqueurs **sélectionnés avec** le
 * texte ou **juste autour** de lui sont retirés, sinon ils sont ajoutés. Les cas plus profonds
 * (marqueurs imbriqués de longueurs différentes, chevauchements partiels) sont enveloppés tels
 * quels : la v1 reste simple, le markdown reste éditable à la main.
 *
 * Le lien de la v1 est volontairement sans champ de saisie (prévu en v1.x, comme dans Notion) :
 * l'adresse provisoire `https://` est insérée **sélectionnée**, l'utilisateur la remplace en
 * tapant. Une sélection qui est déjà le texte d'un lien est déliée (les crochets, parenthèses et
 * l'adresse sont retirés, le texte reste).
 */

/** Marque du lien : ouverture et fermeture insérées autour du texte de la sélection. */
export const MARQUE_LIEN = { ouverture: "[", fermeture: "](https://)" } as const;

/** Séparateur entre le texte du lien et son adresse : `](` — le caret du texte avance de sa longueur. */
const SEPARATEUR_LIEN = "](";

/** Adresse provisoire d'un nouveau lien, sélectionnée après l'insertion pour être remplacée. */
const ADRESSE_PROVISOIRE = "https://";

/** Plan d'une transaction de mise en forme : bornes du remplacement, texte, sélection résultante. */
export interface PlanFormat {
	/** Début du remplacement dans le document (celui des marqueurs à retirer le cas échéant). */
	de: number;
	/** Fin du remplacement (exclue). */
	à: number;
	/** Texte à poser entre `de` et `à`. */
	texte: string;
	/** Sélection après application (positions dans le nouveau document). */
	caretDe: number;
	caretÀ: number;
}

/** Contexte d'une sélection : son début absolu, le texte autour, le texte sélectionné. */
export interface ContexteSelection {
	/** Texte juste avant la sélection (au moins la longueur de la marque). */
	avant: string;
	/** Texte sélectionné. */
	texte: string;
	/** Texte juste après la sélection (au moins la longueur de la marque). */
	après: string;
	/** Début absolu de la sélection dans le document. */
	de: number;
}

/**
 * Plan envelopper/déballer pour un marqueur markdown (`**`, `*`, `==`, `` ` ``). `null` pour une
 * sélection vide : un bouton ne fait rien sur du vide.
 */
export function planEnveloppement(contexte: ContexteSelection, marque: string): PlanFormat | null {
	const { avant, texte, après, de } = contexte;
	if (texte === "") return null;

	// Marqueurs sélectionnés avec le texte : `**mot**` → `mot`.
	if (texte.startsWith(marque) && texte.endsWith(marque) && texte.length >= 2 * marque.length) {
		const interne = texte.slice(marque.length, texte.length - marque.length);
		return { de, à: de + texte.length, texte: interne, caretDe: de, caretÀ: de + interne.length };
	}
	// Marqueurs juste autour de la sélection : `**⎪mot⎪**` → `mot`.
	if (avant.endsWith(marque) && après.startsWith(marque)) {
		const début = de - marque.length;
		const fin = de + texte.length + marque.length;
		return { de: début, à: fin, texte, caretDe: début, caretÀ: début + texte.length };
	}
	// Envelopper : la plage remplacée est la sélection même ; la sélection résultante couvre le texte
	// seul (dans le nouveau document), pour enchaîner (italique dans gras…).
	const enveloppé = marque + texte + marque;
	return {
		de,
		à: de + texte.length,
		texte: enveloppé,
		caretDe: de + marque.length,
		caretÀ: de + marque.length + texte.length,
	};
}

/**
 * Plan du lien : `[texte](https://)` avec l'adresse provisoire sélectionnée, ou déliage si la
 * sélection est déjà le texte d'un lien. `null` pour une sélection vide.
 */
export function planLien(contexte: ContexteSelection): PlanFormat | null {
	const { avant, texte, après, de } = contexte;
	if (texte === "") return null;

	// Texte d'un lien existant : `[⎪texte⎪](adresse)` → `texte`.
	const défaite = /^\]\([^()]*\)/.exec(après);
	if (avant.endsWith("[") && défaite) {
		const début = de - 1;
		const fin = de + texte.length + défaite[0].length;
		return { de: début, à: fin, texte, caretDe: début, caretÀ: début + texte.length };
	}
	const inséré = MARQUE_LIEN.ouverture + texte + MARQUE_LIEN.fermeture;
	const caretDe = de + MARQUE_LIEN.ouverture.length + texte.length + SEPARATEUR_LIEN.length;
	return { de, à: de + texte.length, texte: inséré, caretDe, caretÀ: caretDe + ADRESSE_PROVISOIRE.length };
}
