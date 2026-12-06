/**
 * Table des matières d'une note (bloc ```toc) : conversion des titres du cache d'Obsidian en
 * entrées affichables.
 *
 * Module pur : une liste de titres entre, une liste d'entrées sort ; aucun accès au coffre ni au
 * DOM. Le rendu (`rendu.ts`) fournit les titres depuis `app.metadataCache.getFileCache(file)
 * .headings` — chaque `HeadingCache` est mappé fidèlement sur `TitreNote` (`level` → `niveau`,
 * `heading` → `texte`) ; les tests fournissent la même forme.
 *
 * ── Niveaux indentés ────────────────────────────────────────────────────────────────────────────
 * Le niveau affiché d'une entrée est sa **profondeur effective dans l'arbre des titres affichés** :
 * un h1 → niveau 1, un h2 sous un h1 → niveau 2… Un titre dont les parents sont absents est remonté
 * au premier niveau libre (un h2 sans h1 avant lui → niveau 1, un h3 sous un h1 → niveau 2) : la
 * table n'a jamais d'indentation « en l'air » qui ne correspond à rien.
 *
 * ── Numérotation ────────────────────────────────────────────────────────────────────────────────
 * Hiérarchique, sur l'arbre affiché : « 1. », « 1.1. », « 1.2.1. »… Un titre de niveau supérieur ou
 * égal remet à zéro les numéros des niveaux qu'il referme. En cas de saut (h3 sous un h1 sans h2),
 * le numéro suit l'indentation effective (« 1.1. »), jamais un zéro intercalaire (« 1.0.1. »).
 *
 * ── Cibles ──────────────────────────────────────────────────────────────────────────────────────
 * La cible d'une entrée est le **texte brut du titre**, tel quel, sans échappement : c'est ce
 * qu'Obsidian attend comme sous-chemin d'un lien « #Titre », et le rendu ouvre la cible par
 * `workspace.openLinkText("#" + cible, …)` (API de résolution, pas parseur de wikilink) — donc un
 * titre contenant « | » ou « [[…]] » reste résoluble, là où `[[#texte]]` écrit en Markdown serait
 * avalé par la syntaxe. Titres **vides** (blancs) : exclus. Titres **dupliqués** : chaque occurrence
 * reste listée (fidèle au document) et porte la même cible — Obsidian résout un sous-chemin de
 * titre vers sa **première occurrence**, comme une table des matières de Notion.
 */

/** Un titre de la note, vu depuis le cache d'Obsidian (`HeadingCache` mappé). */
export interface TitreNote {
	/** Niveau du titre, 1 à 6 (`#` à `######`). */
	niveau: number;
	/** Texte brut du titre (`heading` du cache). */
	texte: string;
}

/** Options d'affichage (les mêmes que la configuration du bloc, avec ses défauts). */
export interface OptionsToc {
	/** Niveau maximal de titres affiché (1–6) ; défaut : 3. */
	profondeur?: number;
	/** Numérotation hiérarchique (« 1. », « 1.1. »…) ; défaut : false. */
	numerotee?: boolean;
}

/** Une ligne de la table des matières. */
export interface EntreeToc {
	/** Profondeur effective dans l'arbre affiché (1 = premier niveau d'indentation). */
	niveau: number;
	/** Texte brut du titre (affiché). */
	texte: string;
	/** Ancre du titre : son texte tel quel (sous-chemin d'un lien « #Titre » pour Obsidian). */
	cible: string;
	/** Numérotation hiérarchique (« 1.1. »), présente seulement si l'option la demande. */
	numero?: string;
}

/** Niveau maximal affiché quand l'option ne le fixe pas. */
export const PROFONDEUR_TOC_PAR_DEFAUT = 3;

/**
 * Table des matières des titres `titres`, filtrée et hiérarchisée selon `options`. Pure et sans
 * surprise : aucun titre n'est inventé, aucune entrée hors des titres reçus, jamais d'exception.
 */
export function construireToc(titres: readonly TitreNote[], options: OptionsToc = {}): EntreeToc[] {
	const profondeur =
		typeof options.profondeur === "number" && Number.isInteger(options.profondeur) && options.profondeur > 0
			? options.profondeur
			: PROFONDEUR_TOC_PAR_DEFAUT;

	// Numéros des niveaux ouverts (compteurs[rang]) et niveau de titre de chaque rang ouvert.
	const compteurs: number[] = [];
	const niveauxOuverts: number[] = [];
	const entrees: EntreeToc[] = [];

	for (const titre of titres) {
		if (!Number.isInteger(titre.niveau) || titre.niveau < 1 || titre.niveau > profondeur) continue;
		const texte = titre.texte;
		if (typeof texte !== "string" || texte.trim() === "") continue;

		// Referme les niveaux ouverts dont ce titre est le parent ou le frère. Les compteurs ne
		// sont pas dépilés ici : le compteur d'un rang survit à la fermeture de son dernier frère
		// (le frère suivant continue la série) et la troncature à l'ouverture remet à zéro les
		// rangs enfants devenus obsolètes.
		while (niveauxOuverts.length > 0 && (niveauxOuverts[niveauxOuverts.length - 1] ?? 0) >= titre.niveau) {
			niveauxOuverts.pop();
		}
		// Ouvre (ou continue) le rang courant : sa profondeur effective est celle de l'arbre affiché.
		const rang = niveauxOuverts.length;
		niveauxOuverts[rang] = titre.niveau;
		niveauxOuverts.length = rang + 1;
		compteurs[rang] = (compteurs[rang] ?? 0) + 1;
		compteurs.length = rang + 1;

		const entree: EntreeToc = { niveau: rang + 1, texte, cible: texte };
		if (options.numerotee === true) entree.numero = compteurs.join(".") + ".";
		entrees.push(entree);
	}
	return entrees;
}
