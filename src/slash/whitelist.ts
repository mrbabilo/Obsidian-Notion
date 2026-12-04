/**
 * Où le menu slash a-t-il le droit de s'ouvrir ? Module pur : aucun accès à Obsidian ni à CodeMirror.
 *
 * Deux contrôles indépendants, à combiner (`positionAutorisee`) — l'un ne remplace pas l'autre :
 *  1. `blocAutorisé` : sur la **chaîne d'ancêtres** de la position (adaptateur `src/arbre/adaptateur.ts`),
 *     liste blanche récursive ;
 *  2. `positionDansFence` / `positionDansFrontmatter` : contrôle **textuel**, qui ne dépend pas des noms
 *     de nœuds d'Obsidian. Si ces noms dérivent (nouvelle version) ou si l'arbre est en retard, un code
 *     block reste refusé.
 *
 * Principe : tout ce qui n'est pas explicitement reconnu comme un bloc de texte est refusé (`inconnu`,
 * arbre pas encore analysé, nom jamais vu).
 */
import { detecterFences } from "../blocs/fences";
import type { NoeudSyntaxe } from "../arbre/adaptateur";

/** Blocs de texte où le slash peut s'ouvrir. Le callout et la citation sont des conteneurs de texte. */
const BLOCS_TEXTE: ReadonlySet<string> = new Set(["paragraphe", "titre", "liste", "citation", "callout"]);

/** Nœuds neutres : ils n'autorisent rien seuls, mais ne refusent pas non plus. */
const NEUTRES: ReadonlySet<string> = new Set(["document", "inline"]);

/**
 * Le slash peut-il s'ouvrir à la position décrite par cette chaîne d'ancêtres ?
 *
 * Oui si **tous** les nœuds du sous-arbre sont des blocs de texte ou des nœuds neutres, et qu'il y a au
 * moins un bloc de texte. Refuse donc : code (fence ou indenté), tableau, math, frontmatter, séparateur,
 * `inconnu` et tout nom jamais vu — y compris un code **dans** un callout, une liste ou une citation.
 *
 * L'adaptateur renvoie une chaîne (un enfant par niveau) : « descendant de X » = « X dans la chaîne ».
 * Un arbre ramifié est traité de façon conservatrice : un seul nœud interdit n'importe où suffit à refuser.
 */
export function blocAutorisé(noeud: NoeudSyntaxe): boolean {
	let texte = false;
	// Parcours itératif : une chaîne profonde (listes imbriquées, citations) ne doit pas faire déborder la pile.
	const pile: NoeudSyntaxe[] = [noeud];
	for (let n = pile.pop(); n !== undefined; n = pile.pop()) {
		if (BLOCS_TEXTE.has(n.nom)) texte = true;
		else if (!NEUTRES.has(n.nom)) return false;
		for (const enfant of n.enfants) pile.push(enfant);
	}
	return texte;
}

/**
 * Vrai si `pos` est dans une fence de code (de l'ouverture à la fermeture comprises), quel qu'en soit le
 * langage — y compris un bloc stylé, dont la source n'est pas du texte libre. Une fence non fermée court
 * jusqu'à la fin du document (ou du callout). Contrôle **textuel** : indépendant de l'arbre d'Obsidian.
 *
 * Coût : une passe du document entier (`detecterFences`). À appeler à l'ouverture du menu, pas à
 * chaque frappe.
 */
export function positionDansFence(doc: string, pos: number): boolean {
	if (!Number.isFinite(pos)) return false;
	return detecterFences(doc, "tous").some((fence) => fence.de <= pos && pos <= fence.a);
}

/**
 * Vrai si `pos` est dans le frontmatter YAML : le document commence par une ligne `---` et le bloc est
 * fermé par une autre ligne `---` (même définition qu'Obsidian : sans fermeture, ce n'est pas un frontmatter).
 */
export function positionDansFrontmatter(doc: string, pos: number): boolean {
	if (!Number.isFinite(pos)) return false;
	if (!doc.startsWith("---\n") && !doc.startsWith("---\r\n")) return false;
	let debut = doc.indexOf("\n") + 1;
	while (debut <= doc.length) {
		const saut = doc.indexOf("\n", debut);
		const fin = saut === -1 ? doc.length : saut;
		const texte = doc.slice(debut, fin).replace(/\r$/, "");
		if (texte === "---") return pos <= fin;
		if (saut === -1) return false;
		debut = saut + 1;
	}
	return false;
}

/**
 * Décision finale du menu slash : la chaîne d'ancêtres l'autorise **et** le texte ne place pas la
 * position dans une fence ou le frontmatter. Refuse par défaut : une position invalide (non
 * entière, hors du document) n'autorise rien.
 */
export function positionAutorisee(noeud: NoeudSyntaxe, doc: string, pos: number): boolean {
	if (!Number.isInteger(pos) || pos < 0 || pos > doc.length) return false;
	return blocAutorisé(noeud) && !positionDansFence(doc, pos) && !positionDansFrontmatter(doc, pos);
}
