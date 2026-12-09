/**
 * Noms de fichiers de l'import Notion : une page porte un titre libre, le système de
 * fichiers non. Fonctions pures — tout réduit, jamais d'exception (même politique que
 * les réglages assainis du plugin).
 */

/** Titre de repli quand rien ne peut survivre à l'assainissement. */
export const TITRE_DEFAUT = "Sans titre";

/** Plafond de longueur : au-delà, macOS et Windows s'étouffent sur les chemins. */
const PLAFOND = 100;

/** Caractères interdits dans un nom de fichier (toutes plateformes confondues). */
const INTERDITS = /[/\\:*?"<>|]/g;

/**
 * Le nom de fichier à porter par la note importée : les caractères interdits deviennent
 * des espaces, les blancs sont réduits, les points finaux disparaissent (Windows refuse
 * un nom qui finit par un point), et un titre réduit à rien retombe sur le défaut.
 */
export function nomFichier(titre: string): string {
	const remplace = typeof titre === "string" ? titre.replace(INTERDITS, " ") : "";
	const reduit = remplace.replace(/\s+/g, " ").trim().replace(/\.+$/, "").trim();
	const coupe = reduit.slice(0, PLAFOND).trim();
	return coupe.length > 0 ? coupe : TITRE_DEFAUT;
}

/**
 * Le premier nom libre : « Note », puis « Note (2) », « Note (3) »… en reprenant au
 * premier suffixe libre (un trou dans la numérotation ne saute pas de suffixe).
 */
export function cheminUnique(base: string, pris: ReadonlySet<string>): string {
	if (!pris.has(base)) return base;
	let n = 2;
	while (pris.has(`${base} (${n})`)) n++;
	return `${base} (${n})`;
}
