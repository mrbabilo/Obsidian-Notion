/**
 * Déplacement atomique d'un bloc de premier niveau (le drag, tâche 10). Module pur : ni DOM, ni
 * Obsidian, ni CodeMirror — le document reçu n'expose que ses lignes (`DocumentLignes`, que le
 * `Text` de CodeMirror fournit tel quel), le bloc que sa plage de lignes (`BlocAtomique`, produit
 * par `blocAtomique`). Le même calcul sert au test et à l'extension.
 *
 * ── Ce que le déplacement ne perd jamais ──────────────────────────────────────────────────────
 *  - le bloc est déplacé **entier** (toutes ses lignes, y compris quand le live preview le rend
 *    par un widget : la plage est celle de la fence, du tableau ou du callout) ;
 *  - **une** ligne vide accompagne le bloc — celle du dessous de préférence, sinon celle du
 *    dessus, comme `planSuppression` ; à la destination, elle n'est restituée que si une jonction
 *    en manque : là où la séparation existe déjà (bloc posé au-dessus d'une ligne vide, bord de
 *    document déjà séparé), on n'empile pas les blancs ;
 *  - **le saut final du document survit à tout déplacement** : sa dernière ligne (vide) est mise
 *    de côté et rendue à la fin, jamais prise pour la ligne vide associée — déposer le dernier
 *    bloc sur lui-même redonne le texte exact et le plan est `null` (no-op complet) ;
 *  - le document sans saut de ligne final n'en gagne pas : le bloc déposé en fin de document
 *    devient la dernière ligne, sans ligne vide superflue ;
 *  - les voisins ne bougent pas : seul le bloc et sa ligne vide associée quittent leur place.
 *
 * ── Les cibles sont des plages de lignes ─────────────────────────────────────────────────────
 * {@link calculerCible} lit des mesures de blocs (bord supérieur et inférieur de chaque bloc,
 * jamais `posAtCoords`, qui à travers un widget remplacé renverrait une borne du widget et non
 * une ligne du document) et renvoie le numéro de la ligne **avant laquelle** insérer :
 *  - le pointeur dans la moitié **haute** d'un bloc → insérer avant lui (sa première ligne) ;
 *  - la moitié **basse** (moitié exacte incluse) → insérer après lui (la ligne qui suit sa
 *    dernière, la ligne vide suivie comprise) — la ligne de dépôt de Notion apparaît ainsi
 *    toujours **entre deux blocs** ;
 *  - au-dessus de tout → avant le premier bloc ; au-dessous de tout → après le dernier.
 * Déposer à sa propre place donne un document identique : {@link planDeplacement} renvoie alors
 * `null` et l'extension évite la transaction.
 *
 * Le caret du plan va au **début du bloc déplacé** dans le document résultat : l'équivalent, dans
 * le nouveau document, de la position tenue avant le déplacement (comme Notion, qui place le
 * curseur dans le bloc déposé).
 */
import type { PlanAction } from "./actions";
import type { BlocAtomique, DocumentLignes } from "./bloc-atomique";

/** Part de la hauteur d'un bloc au-delà de laquelle on insère après lui (la moitié). */
const SEUIL_MOITIE = 0.5;

/** Mesure d'un bloc : sa plage de lignes et son étendue verticale (coordonnées du viewport). */
export interface BlocMesuré {
	/** Numéro (à partir de 1) de la première ligne du bloc. */
	readonly ligneDebut: number;
	/** Numéro de la dernière ligne du bloc. */
	readonly ligneFin: number;
	/** Bord supérieur du bloc (première ligne comprise). */
	readonly haut: number;
	/** Bord inférieur (le bloc suivant commence là : blocs et lignes vides pavent le document). */
	readonly bas: number;
}

/** Ligne de blancs seulement. */
function estVide(ligne: string): boolean {
	return ligne.trim() === "";
}

/**
 * Le plan du déplacement : le document résultat (une seule écriture, du début à la fin — le
 * document d'une note est petit et l'annulation reste une seule étape) et le caret au début du
 * bloc déplacé. `cibleLigne` est le numéro de la ligne **avant laquelle** insérer (1-based) ;
 * `doc.lines + 1` (ou plus) signifie « à la fin du document ». Renvoie `null` quand le dépôt ne
 * change rien (bloc à sa place, cible hors du document, bloc hors du document).
 */
export function planDeplacement(doc: DocumentLignes, bloc: BlocAtomique, cibleLigne: number): PlanAction | null {
	const total = doc.lines;
	if (cibleLigne < 1 || cibleLigne > total + 1) return null;
	const debut = bloc.ligneDebut;
	const fin = bloc.ligneFin;
	if (debut < 1 || fin > total || debut > fin) return null;

	// Les lignes du document, index 0-based.
	const lignes: string[] = [];
	for (let n = 1; n <= total; n++) lignes.push(doc.line(n).text);

	// Le saut final du document (sa dernière ligne, vide) ne participe pas au déplacement : mis
	// de côté, il est rendu à la fin du résultat, quel que soit le déplacement. Sinon il risque
	// d'être pris pour la ligne vide associée du dernier bloc — et déposer ce bloc sur lui-même
	// « déplacerait » le texte en rognant le saut. Rendu tel quel, un dépôt sans effet redonne
	// exactement le texte d'origine et le plan devient `null` (ni indicateur ni transaction).
	const sautFinal = fin < total && estVide(lignes[total - 1]!);
	const corps = sautFinal ? total - 1 : total;

	// La ligne vide associée : celle du dessous de préférence, sinon celle du dessus — dans le
	// corps du document, jamais le saut final (mis de côté à part).
	const indexVide = fin < corps && estVide(lignes[fin]!) ? fin : debut > 1 && estVide(lignes[debut - 2]!) ? debut - 2 : null;

	// Retrait du bloc et de sa ligne vide associée. Le reste est le corps du document : le saut
	// final, mis de côté, n'en fait pas partie (il est rendu à part, à la fin du résultat).
	const retirés = new Set<number>();
	for (let n = debut - 1; n <= fin - 1; n++) retirés.add(n);
	if (indexVide !== null) retirés.add(indexVide);
	const reste: string[] = [];
	for (let i = 0; i < corps; i++) if (!retirés.has(i)) reste.push(lignes[i]!);

	// Indice d'insertion dans `reste` : chaque ligne retirée avant lui décale d'un. Une cible
	// au-delà du corps (la ligne du saut final, fin du document) insère à la fin du corps.
	let indice = cibleLigne <= corps ? cibleLigne - 1 : corps;
	let décalage = 0;
	for (const r of retirés) if (r < indice) décalage++;
	indice -= décalage;

	// Jonctions : la ligne restituée ne va que là où la séparation manque (dessous de préférence,
	// cohérent avec la préférence du dessous dans le retrait).
	const dessus = indice > 0 ? reste[indice - 1] : undefined;
	const dessous = indice < reste.length ? reste[indice] : undefined;
	const besoinDessous = dessous !== undefined && !estVide(dessous);
	const besoinDessus = dessus !== undefined && !estVide(dessus);
	const restituer = indexVide !== null;

	const lignesBloc = doc.sliceString(bloc.de, bloc.à).split("\n");
	const sortie: string[] = reste.slice(0, indice);
	if (restituer && besoinDessus && !besoinDessous) sortie.push("");
	sortie.push(...lignesBloc);
	if (restituer && besoinDessous) sortie.push("");
	sortie.push(...reste.slice(indice));
	if (sautFinal) sortie.push(lignes[total - 1]!); // le saut final, rendu à sa place (la fin)

	const texte = sortie.join("\n");
	if (texte === doc.sliceString(0)) return null;

	// Caret : début du bloc déplacé dans le document résultat.
	const indexBloc = indice + (restituer && besoinDessus && !besoinDessous ? 1 : 0);
	let caret = 0;
	for (let i = 0; i < indexBloc; i++) caret += sortie[i]!.length + 1;
	return { de: 0, à: doc.length, texte, caret };
}

/**
 * Le document après déplacement du bloc avant la ligne `cibleLigne` : le texte complet, prêt à
 * comparer (déposer à sa place renvoie le document à l'identique). L'extension passe par
 * {@link planDeplacement}, qui fournit en plus le caret.
 */
export function deplacerBloc(doc: DocumentLignes, bloc: BlocAtomique, cibleLigne: number): string {
	return planDeplacement(doc, bloc, cibleLigne)?.texte ?? doc.sliceString(0);
}

/**
 * La ligne d'insertion sous le pointeur, lue sur les mesures des blocs (jamais `posAtCoords`,
 * qui à travers un widget remplacé ne renvoie pas une ligne du document). Chaque bloc couvre
 * `[haut, bas[` ; le pointeur dans la moitié haute insère avant lui, dans la moitié basse
 * (moitié exacte incluse) après lui. Renvoie `null` si aucun bloc n'est mesuré.
 */
export function calculerCible(y: number, hauteurs: readonly BlocMesuré[]): number | null {
	const blocs = [...hauteurs].sort((a, b) => a.haut - b.haut);
	const premier = blocs[0];
	if (!premier) return null;
	if (y < premier.haut) return premier.ligneDebut;
	const dernier = blocs[blocs.length - 1]!;
	if (y >= dernier.bas) return dernier.ligneFin + 1;
	// Le dernier bloc dont le bord supérieur est au-dessus du pointeur (les mesures pavent le
	// document : le pointeur est dans sa plage).
	for (let i = blocs.length - 1; i >= 0; i--) {
		const blocCourant = blocs[i]!;
		if (y >= blocCourant.haut) {
			const moitié = blocCourant.haut + (blocCourant.bas - blocCourant.haut) * SEUIL_MOITIE;
			return y < moitié ? blocCourant.ligneDebut : blocCourant.ligneFin + 1;
		}
	}
	return premier.ligneDebut;
}
