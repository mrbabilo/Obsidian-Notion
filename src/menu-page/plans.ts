/**
 * Plans purs des actions de page : ce que « Dupliquer » calcule sans toucher au coffre. Le même
 * découpage que `src/poignees/actions.ts` : le plan est pur, le geste (`gestes.ts`) l'exécute.
 */

/**
 * Le chemin de la copie d'une note : même dossier, même extension, suffixe « (copie) », puis
 * « (copie 2) », « (copie 3) »… au premier suffixe libre parmi `existants` (chemins complets).
 * Un fichier sans extension (« Makefile ») ou à nom caché (« .env ») garde son nom entier comme
 * base (le dernier point en début de nom n'ouvre pas une extension).
 */
export function nomCopie(chemin: string, existants: readonly string[]): string {
	const slash = chemin.lastIndexOf("/");
	const dossier = slash === -1 ? "" : chemin.slice(0, slash + 1);
	const nom = slash === -1 ? chemin : chemin.slice(slash + 1);
	const point = nom.lastIndexOf(".");
	const base = point <= 0 ? nom : nom.slice(0, point);
	const extension = point <= 0 ? "" : nom.slice(point);
	for (let n = 1; ; n += 1) {
		const suffixe = n === 1 ? " (copie)" : ` (copie ${n})`;
		const candidat = `${dossier}${base}${suffixe}${extension}`;
		if (!existants.includes(candidat)) return candidat;
	}
}
