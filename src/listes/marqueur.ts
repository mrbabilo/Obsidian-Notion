/**
 * Marqueur de puces personnalisées `%%puces: <valeur>%%` (tâche 16) — module **pur**.
 *
 * Les « puces personnalisées » de Notion (une liste dont chaque puce est un glyphe choisi) vivent
 * dans un commentaire Obsidian posé **en fin de première ligne de la liste** — même convention que
 * le marqueur de couleur `%%couleur: x%%` (tâche 13) : masqué nativement en lecture, masqué en
 * live preview par `Decoration.mark` (l'extension CM6, `extension.ts`), relu depuis le texte brut
 * de la section par le post-processeur (`postprocess.ts`).
 *
 * ── Syntaxe ──────────────────────────────────────────────────────────────────────────────────────
 * `%%puces: <valeur>%%` en **fin de ligne** (des espaces après sont tolérés). La valeur est :
 *  - un **preset nommé** (`etoile`, `fleche`, `chevron`, `carre`, `cercle` — `PRESETS_PUCES`),
 *    insensible à la casse ;
 *  - un **caractère direct** (emoji ou glyphe : `✦`, `🌟`, `♥♥`) — sans lettres, sans chiffres,
 *    sans blanc, au plus 8 points de code (un emoji à séquence ZWJ passe, un mot non).
 * Toute autre valeur (`%%puces: bonjour%%`, vide, un nombre) **n'est pas un marqueur** : la ligne
 * sort intacte, le commentaire reste un commentaire — refus par défaut des entrées non fiables
 * (SavoirIA, « Entrées non fiables » : liste blanche des presets, refus de l'inconnu). Le marqueur
 * en **milieu de ligne** n'en est pas un, et un faux (`%%puces: …%%` suivi de texte) ne masque pas
 * un vrai après lui.
 *
 * ── Le style rendu ───────────────────────────────────────────────────────────────────────────────
 * `lireStyleListe` rend le **caractère** (le preset nommé est résolu) ; `classeListe` le traduit en
 * classe CSS : `nf-liste--{preset}` pour un preset, `nf-liste--perso` pour un caractère direct —
 * dans ce cas le caractère voyage en variable CSS `--nf-puce` (pose par l'extension et le
 * post-processeur, jamais interpolé dans une règle : valeur quotée, aucun échappement possible).
 *
 * ── Une liste dans une citation (callout) ────────────────────────────────────────────────────────
 * Divergence assumée entre les deux routes (relecture T16, M2) : en live preview, `blocAtomique`
 * (T9) rend le **bloc citation** de premier niveau entier — la classe couvre toutes les lignes du
 * quote, même une autre liste du même quote (cohérent avec `%%couleur%%`, T13) ; en lecture,
 * l'élément de section est le `blockquote` (hors `ul`/`ol`) : le post-processeur ne pose rien.
 */

/** Les presets nommés du design (§ « listes à puces personnalisées ») : clé → caractère de puce. */
export const PRESETS_PUCES = {
	etoile: "✦",
	fleche: "▸",
	chevron: "›",
	carre: "▪",
	cercle: "○",
} as const;

/** Ce que la recherche d'un marqueur trouve : le style (caractère), sa plage dans la ligne, la ligne nette. */
interface Trouvé {
	style: string;
	/** Bornes du marqueur `%%…%%` dans la ligne (les espaces finales n'en font pas partie). */
	de: number;
	à: number;
	ligneNette: string;
}

/**
 * Le marqueur en fin de ligne : `%%puces:` + valeur + `%%`, des espaces après tolérés. La valeur ne
 * contient pas de `%` (les commentaires Obsidian ne s'imbriquent pas) ; la casse de la balise est
 * absorbée plus bas. Testé avec `exec` en boucle : seul le marqueur **suivi de rien que du blanc**
 * compte — même convention que `%%couleur%%` (tâche 13).
 */
const MOTIF = /%%puces:\s*([^%]+?)\s*%%/gi;

/** Un caractère direct : non vide, sans lettre ni chiffre ni blanc, au plus 8 points de code. */
function estCaractèreDirect(valeur: string): boolean {
	return valeur !== "" && [...valeur].length <= 8 && !/[\p{L}\p{N}\s]/u.test(valeur);
}

/** Cherche le marqueur de fin de ligne ; `null` s'il n'y en a pas (ou pas de valeur admise). */
function trouver(ligne: string): Trouvé | null {
	MOTIF.lastIndex = 0;
	for (let m = MOTIF.exec(ligne); m !== null; m = MOTIF.exec(ligne)) {
		const reste = ligne.slice(m.index + m[0].length);
		if (reste.trim() !== "") continue; // du contenu après : ce n'est pas un marqueur de fin de ligne
		const brut = (m[1] ?? "").trim();
		const cle = brut.toLowerCase();
		// Un preset par son nom ; sinon un caractère direct ; sinon ce n'est pas un marqueur.
		if (Object.hasOwn(PRESETS_PUCES, cle)) {
			const style = PRESETS_PUCES[cle as keyof typeof PRESETS_PUCES];
			return { style, de: m.index, à: m.index + m[0].length, ligneNette: ligne.slice(0, m.index).trimEnd() };
		}
		if (estCaractèreDirect(brut)) {
			return { style: brut, de: m.index, à: m.index + m[0].length, ligneNette: ligne.slice(0, m.index).trimEnd() };
		}
	}
	return null;
}

/** Le résultat de lecture d'une ligne : le caractère de puce (`null` sans marqueur) et la ligne sans lui. */
export interface LectureListe {
	style: string | null;
	ligneNette: string;
}

/** Lit le marqueur d'une ligne. Pur : jamais d'exception, une ligne inconnue sort inchangée. */
export function lireStyleListe(ligne: string): LectureListe {
	const trouvé = trouver(ligne);
	if (trouvé === null) return { style: null, ligneNette: ligne };
	return { style: trouvé.style, ligneNette: trouvé.ligneNette };
}

/**
 * La plage **du marqueur** dans le document : `offsetLigne` (début de la ligne dans le document)
 * plus ses bornes dans la ligne. C'est la plage que masque la `Decoration.mark` de l'extension
 * (jamais une `LineDecoration`, qui ne peut masquer qu'une ligne entière — relecture n° 2, B1).
 * `null` sans marqueur.
 */
export function plageMarqueurListe(ligne: string, offsetLigne: number): { de: number; à: number } | null {
	const trouvé = trouver(ligne);
	if (trouvé === null) return null;
	return { de: offsetLigne + trouvé.de, à: offsetLigne + trouvé.à };
}

/** Classe de la ligne de liste pour un caractère de puce : le preset qui le porte, sinon « perso ». */
const CLASSES_PAR_CARACTÈRE: ReadonlyMap<string, string> = new Map(
	Object.entries(PRESETS_PUCES).map(([cle, caractere]) => [caractere, `nf-liste--${cle}`]),
);

/**
 * La classe CSS du style de puce : `nf-liste--{preset}` pour un preset, `nf-liste--perso` pour un
 * caractère direct (le caractère voyage alors en variable CSS `--nf-puce`, posée par l'extension
 * CM6 et le post-processeur — jamais interpolée dans une règle).
 */
export function classeListe(style: string): string {
	return CLASSES_PAR_CARACTÈRE.get(style) ?? "nf-liste--perso";
}

/* ── La plage de la liste ─────────────────────────────────────────────────────────────────────────
 * `plageListe` dit **quelles lignes** la puce colore : la liste entière (l'item marqué, ses
 * sous-items, ses continuations et ses items frères), jamais le paragraphe qui suit — la marche
 * est celle de `blocAtomique` (tâche 9), que l'on réutilise : l'arbre d'Obsidian est plat (un nœud
 * par ligne), l'étendue d'une liste ne se lit que dans les lignes voisines. Deux gardes s'y
 * ajoutent : la ligne marquée doit **être** une liste (l'adaptateur nomme « liste » ses lignes) et
 * être la **première ligne du bloc** — un marqueur posé plus bas dans la liste est ignoré, il ne
 * recolore pas le bloc depuis le milieu.
 */
import type { NoeudSyntaxe } from "../arbre/adaptateur";
import { blocAtomique, type BlocAtomique, type DocumentLignes, type LecteurArbre } from "../poignees/bloc-atomique";

/** Vrai si la chaîne de la ligne décrit une liste (l'adaptateur nomme « liste » toute ligne de liste). */
function chaîneEstListe(chaîne: NoeudSyntaxe): boolean {
	const pile: NoeudSyntaxe[] = [chaîne];
	for (let n = pile.pop(); n !== undefined; n = pile.pop()) {
		if (n.nom === "liste" && n.jeton !== true) return true;
		for (const enfant of n.enfants) pile.push(enfant);
	}
	return false;
}

/**
 * La plage de la liste portant le marqueur de la ligne `ligneMarquee` (numéro à partir de 1), lue
 * dans le document avec le lecteur d'arbre des lignes voisines — exactement les entrées que
 * l'extension CM6 reçoit. `null` quand rien ne s'applique : pas de marqueur lisible sur la ligne,
 * ligne hors d'une liste, bloc introuvable ou refusé (fence, HTML, ligne opaque), ou marqueur non
 * posé sur la première ligne de la liste. Pure, ne lève jamais.
 */
export function plageListe(
	noeud: NoeudSyntaxe,
	ligneMarquee: number,
	doc: DocumentLignes,
	arbre?: LecteurArbre,
): BlocAtomique | null {
	if (lireStyleListe(doc.line(ligneMarquee).text).style === null) return null;
	if (!chaîneEstListe(noeud)) return null;
	const bloc = blocAtomique(noeud, doc, arbre);
	if (bloc === null) return null;
	if (bloc.ligneDebut !== ligneMarquee) return null;
	return bloc;
}
