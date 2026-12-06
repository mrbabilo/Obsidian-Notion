/**
 * Marqueur de couleur de bloc `%%couleur: <clé>%%` (tâche 13) — module **pur**.
 *
 * La « couleur de bloc » de Notion (19 valeurs : couleurs pleines et `_background`, inventaire
 * § blocs perdus) devient un commentaire Obsidian posé **en fin de bloc** — en pratique en fin de
 * sa dernière ligne. Le marqueur est masqué nativement en lecture (les `%%…%%` ne rendent rien) ;
 * en live preview, l'extension CM6 (`extension.ts`) le masque par `Decoration.mark` et colore les
 * lignes du bloc ; le post-processeur de lecture (`postprocess.ts`) relit la couleur depuis le
 * texte brut de la section (`ctx.getSectionInfo`), seule source de vérité rendue.
 *
 * ── Syntaxe ──────────────────────────────────────────────────────────────────────────────────────
 * `%%couleur: <clé>%%` en **fin de ligne** (des espaces après sont tolérés) ; la balise et la clé
 * sont insensibles à la casse, la clé rendue **canonique**. Une balise hors palette
 * (`%%couleur: chartreuse%%`) ou un marqueur en milieu de ligne ne sont pas des marqueurs : la
 * ligne est rendue intacte, la clé `null` — un commentaire utilisateur `%%…%%` déjà présent n'est
 * jamais confondu (seule la balise `couleur:` compte).
 *
 * ── La couleur par défaut ────────────────────────────────────────────────────────────────────────
 * `default` n'est pas une couleur : `poserMarqueur(ligne, "default")` **retire** le marqueur
 * (retour à l'héritage, comme « Default » dans le sélecteur de Notion).
 */

/** Les 19 clés de la palette (celles de l'API Notion) et la classe CSS de chacune. */
export const CLASSES_COULEURS = {
	default: "nf-c-default",
	gray: "nf-c-gray",
	brown: "nf-c-brown",
	orange: "nf-c-orange",
	yellow: "nf-c-yellow",
	green: "nf-c-green",
	blue: "nf-c-blue",
	purple: "nf-c-purple",
	pink: "nf-c-pink",
	red: "nf-c-red",
	gray_background: "nf-c-fond-gris",
	brown_background: "nf-c-fond-brun",
	orange_background: "nf-c-fond-orange",
	yellow_background: "nf-c-fond-jaune",
	green_background: "nf-c-fond-vert",
	blue_background: "nf-c-fond-bleu",
	purple_background: "nf-c-fond-violet",
	pink_background: "nf-c-fond-rose",
	red_background: "nf-c-fond-rouge",
} as const;

/** Une clé de la palette (les 19 de `CLASSES_COULEURS`). */
export type CléCouleur = keyof typeof CLASSES_COULEURS;

const CLES: ReadonlySet<string> = new Set(Object.keys(CLASSES_COULEURS));

/**
 * Le marqueur en fin de ligne : `%%couleur:` + clé + `%%`, des espaces après tolérés. La clé ne
 * contient que lettres minuscules et `_` (les clés de la palette) ; la casse est absorbée plus bas.
 * Testé avec `exec` en boucle : seul le marqueur **suivi de rien que du blanc** compte, donc un
 * marqueur au milieu de la ligne n'en est pas un, et un faux ne masque pas le vrai après lui.
 */
const MOTIF = /%%couleur:\s*([a-z_]+)\s*%%/gi;

/** Ce que la recherche d'un marqueur trouve : la clé canonique, sa plage dans la ligne, la ligne nette. */
interface Trouvé {
	cle: CléCouleur;
	/** Bornes du marqueur `%%…%%` dans la ligne (les espaces finales n'en font pas partie). */
	de: number;
	à: number;
	ligneNette: string;
}

/** Cherche le marqueur de fin de ligne ; `null` s'il n'y en a pas (ou pas de clé de la palette). */
function trouver(ligne: string): Trouvé | null {
	MOTIF.lastIndex = 0;
	for (let m = MOTIF.exec(ligne); m !== null; m = MOTIF.exec(ligne)) {
		const reste = ligne.slice(m.index + m[0].length);
		if (reste.trim() !== "") continue; // du contenu après : ce n'est pas un marqueur de fin de bloc
		const cle = (m[1] ?? "").toLowerCase();
		if (!CLES.has(cle)) continue; // clé hors palette : un commentaire comme un autre, on continue
		const ligneNette = ligne.slice(0, m.index).trimEnd();
		return { cle: cle as CléCouleur, de: m.index, à: m.index + m[0].length, ligneNette };
	}
	return null;
}

/** Le résultat de lecture d'une ligne : la couleur canonique (`null` sans marqueur) et la ligne sans lui. */
export interface LectureMarqueur {
	couleur: CléCouleur | null;
	ligneNette: string;
}

/** Lit le marqueur d'une ligne. Pur : jamais d'exception, une ligne inconnue sort inchangée. */
export function lireMarqueur(ligne: string): LectureMarqueur {
	const trouvé = trouver(ligne);
	if (trouvé === null) return { couleur: null, ligneNette: ligne };
	return { couleur: trouvé.cle, ligneNette: trouvé.ligneNette };
}

/**
 * Pose le marqueur de `couleur` en fin de ligne, en **remplaçant** un marqueur existant (jamais
 * deux marqueurs). `default` retire tout marqueur : c'est le retour à l'héritage.
 */
export function poserMarqueur(ligne: string, couleur: CléCouleur): string {
	const { ligneNette } = lireMarqueur(ligne);
	if (couleur === "default") return ligneNette;
	return ligneNette === "" ? `%%couleur: ${couleur}%%` : `${ligneNette} %%couleur: ${couleur}%%`;
}

/**
 * La plage **du marqueur** dans le document : `offsetLigne` (début de la ligne dans le document)
 * plus ses bornes dans la ligne. C'est la plage que masque la `Decoration.mark` de l'extension
 * (relecture n° 2, B1 : un `Decoration.mark`, jamais une `LineDecoration` qui ne peut masquer
 * qu'une ligne entière). `null` sans marqueur.
 */
export function plageMarqueur(ligne: string, offsetLigne: number): { de: number; à: number } | null {
	const trouvé = trouver(ligne);
	if (trouvé === null) return null;
	return { de: offsetLigne + trouvé.de, à: offsetLigne + trouvé.à };
}
