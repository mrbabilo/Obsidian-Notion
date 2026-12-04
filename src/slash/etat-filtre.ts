/**
 * État filtré du menu slash : le menu ouvert joue aussi le rôle de menu « Transformer en »
 * (étude UI Notion, `docs/audits/etude-ui-notion.md`, § Menu slash). Module pur : aucun accès à
 * Obsidian ni à CodeMirror ; le popover (tâche 8b) se contente d'afficher le résultat.
 *
 * - {@link typeCourant} : le type du bloc où se trouve le curseur, parmi ceux que le catalogue sait
 *   produire (`TypeCourant`). `null` si le bloc est refusé par la whitelist, ou si le menu n'a rien
 *   qui corresponde (titre de niveau 4 à 6, suite d'un item de liste…) : pas de coche alors.
 * - {@link annoterItems} : le catalogue prêt à afficher — coche ✓ sur l'item du type courant,
 *   sous-libellé « Transformer en » pour les items qui savent transformer la ligne, nom du groupe
 *   pour les autres.
 *
 * ── Comment le type d'une ligne est lu ─────────────────────────────────────────────────────────
 * L'arbre (adaptateur `src/arbre/adaptateur.ts`) dit le **type de bloc** : titre, liste, callout,
 * citation, paragraphe. Il ne connaît ni le niveau d'un titre, ni le genre d'une liste (puces,
 * numérotée, tâche), ni le repli d'un callout : la **ligne** fournit ce détail. L'arbre prime :
 * une ligne qu'il n'annonce pas comme titre n'en est pas un (un `#tag` reste du texte).
 *
 * Quand des conteneurs se cumulent (une liste dans un callout…), le type le plus caractéristique
 * de la ligne gagne : titre, puis liste, puis callout ou citation, puis paragraphe.
 */
import type { NoeudSyntaxe } from "../arbre/adaptateur";
import type { ItemAnnote, ItemCatalogue, TypeCourant } from "./types";
import { blocAutorisé } from "./whitelist";

/** Titre « ATX » (`## Titre`) ; le préfixe tolère l'indentation et les `>` d'une citation. */
const TITRE_ATX = /^[ \t>]*(#{1,6})(?:[ \t]|$)/;
/** Marqueur d'item en tête de ligne : puce (`-`, `*`, `+`) ou numéro (`1.`, `1)`). */
const MARQUEUR_LISTE = /^[ \t>]*([-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
/** Case à cocher suivant le marqueur : `- [ ]`, `- [x]`, `- [!]`… */
const TACHE = /^[ \t>]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[[^\]]\](?:[ \t]|$)/;
/**
 * En-tête d'un callout **repliable** — `-` (replié) ou `+` (déplié), collé juste après le type — :
 * un « menu dépliant » du catalogue. Un callout sans marqueur n'est pas repliable.
 */
const CALLOUT_REPLIABLE = /^[ \t>]*>\s*\[![^\]]*\][+-]/;
/** Titres 1 à 3, indexés par niveau ; au-delà, le menu ne propose rien. */
const TITRES: readonly TypeCourant[] = ["titre1", "titre2", "titre3"];

/** Noms d'un nœud et de tous ses descendants. Parcours itératif : une chaîne très profonde ne doit pas faire déborder la pile. */
function nomsDe(noeud: NoeudSyntaxe): ReadonlySet<string> {
	const noms = new Set<string>();
	const pile: NoeudSyntaxe[] = [noeud];
	for (let n = pile.pop(); n !== undefined; n = pile.pop()) {
		noms.add(n.nom);
		for (const enfant of n.enfants) pile.push(enfant);
	}
	return noms;
}

/**
 * Type du bloc courant, pour la coche ✓ du menu. `noeud` est la chaîne d'ancêtres de la position
 * du curseur (adaptateur) et `ligne` le texte de sa ligne. Ne lève jamais.
 *
 * Une ligne du corps d'un callout (`> corps`) compte pour le callout : pour Obsidian, ces lignes
 * sont de simples citations, que l'adaptateur rattache au callout ; le bloc courant est donc le
 * callout, pas un paragraphe. Seule l'en-tête dit si le callout est repliable (« menu dépliant ») :
 * dans le corps d'un callout replié, la coche reste donc sur « Encadré ».
 */
export function typeCourant(noeud: NoeudSyntaxe, ligne: string): TypeCourant | null {
	// Un bloc où le menu n'a pas le droit de s'ouvrir n'a pas de type courant.
	if (!blocAutorisé(noeud)) return null;
	const noms = nomsDe(noeud);

	if (noms.has("titre")) {
		const niveau = TITRE_ATX.exec(ligne)?.[1]?.length ?? 0;
		return TITRES[niveau - 1] ?? null;
	}
	if (noms.has("liste")) {
		if (TACHE.test(ligne)) return "todo";
		const marqueur = MARQUEUR_LISTE.exec(ligne)?.[1];
		if (marqueur === undefined) return null;
		return /^\d/.test(marqueur) ? "numerotee" : "puces";
	}
	if (noms.has("callout")) return CALLOUT_REPLIABLE.test(ligne) ? "toggle" : "callout";
	if (noms.has("citation")) return "citation";
	return noms.has("paragraphe") ? "paragraphe" : null;
}

/**
 * Annote les items à afficher pour le bloc courant : coche ✓ sur l'item de son type, sous-libellé
 * « Transformer en » si l'item sait transformer la ligne, sinon son groupe. Renvoie de nouveaux
 * objets (les items reçus ne sont pas modifiés) ; un type courant `null` ne coche rien.
 */
export function annoterItems<T extends ItemCatalogue>(
	items: readonly T[],
	courant: TypeCourant | null,
): ItemAnnote<T>[] {
	return items.map((item) => ({
		...item,
		// Deux `null` ne font pas une coche : sans type courant, rien n'est coché.
		coche: courant !== null && item.type === courant,
		sousLibelle: item.categorieTransformer ?? item.groupe,
	}));
}
