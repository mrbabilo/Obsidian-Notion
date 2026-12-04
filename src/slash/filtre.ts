/*!
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Source code of this file (Notion Flow, Obsidian plugin) / code source disponible :
 * https://github.com/mrbabilo/Obsidian-Notion (src/slash/filtre.ts, NOTICE-MPL.md).
 *
 * TypeScript port of an algorithm from appflowy-editor (selection_menu_widget.dart),
 * (c) AppFlowy-IO, modified: https://github.com/AppFlowy-IO/appflowy-editor/blob/main/lib/src/editor/selection_menu/selection_menu_widget.dart
 */

/*
 * Portage TypeScript d'un algorithme de appflowy-editor
 * (lib/src/editor/selection_menu/selection_menu_widget.dart, setter `keyword`,
 * https://github.com/AppFlowy-IO/appflowy-editor), © AppFlowy-IO, modifié.
 * Fichier repris sous la licence MPL-2.0 (appflowy-editor est publié sous double licence
 * AGPL-3.0 ou MPL-2.0). Origine précise, liste des modifications : NOTICE-MPL.md.
 *
 * Le premier commentaire de ce fichier commence par « /*! » : esbuild conserve alors la notice dans
 * `main.js` minifié (`legalComments: "inline"`, vérifié par tests/licences.test.ts). Ne pas le
 * transformer en commentaire ordinaire.
 *
 * Ce qui est repris de l'original (la logique, pas la syntaxe) :
 *  - le filtrage par sous-chaîne : un item reste visible si l'un de ses mots (nom + mots-clés) contient la saisie ;
 *  - `maxKeywordLength` : longueur du plus long de ces mots qui contient la saisie (0 s'il n'y en a aucun) ;
 *  - la condition de sortie `saisie.length >= maxKeywordLength + 2`, sauf si la tolérance est active
 *    et que `_searchCounter < 2` ;
 *  - `_searchCounter` : nombre de saisies consécutives sans aucun résultat, remis à zéro dès qu'une
 *    saisie en donne ; la touche retour arrière le décrémente d'un cran avant le nouveau filtrage.
 *
 * Écarts avec l'original :
 *  - la comparaison ignore les accents et la casse, sur les deux côtés (l'original ne passe que la saisie
 *    en minuscules et suppose les mots-clés déjà en minuscules) ; « œ » et « æ » se développent en « oe » et « ae » ;
 *  - la saisie est rognée de ses espaces de début et de fin ;
 *  - `allKeywords = keywords + [name.toLowerCase()]` devient « label + motsCles » ;
 *  - l'option `deleteSlashByDefault` (qui conditionne la tolérance dans l'original) devient `tolerance`,
 *    vraie par défaut dans `filtrerAvecEtat`/`creerFiltre` ; `filtrerItems`, sans mémoire, n'en a pas ;
 *  - le compteur est un état explicite, passé et renvoyé (fonction pure) au lieu d'un champ du widget ;
 *  - la décrémentation du compteur au retour arrière, faite dans le gestionnaire de touches de l'original,
 *    est déduite ici d'une saisie plus courte que la précédente ;
 *  - `onExit()` / `setState` deviennent un résultat `{visibles, fermer}` : aucune interface ici ;
 *  - AJOUT sans équivalent dans l'original : le classement des résultats par score (voir plus bas),
 *    écrit pour ce plugin (idée d'un score de recherche approchée vue dans AFFiNE, code non repris).
 *    Il est dans ce fichier, donc couvert par la même licence MPL-2.0.
 */

import type { ItemMenu } from "./types";

/** `_searchCounter < 2` : saisies consécutives sans résultat tolérées avant la fermeture. */
const TOLERANCE_SANS_RESULTAT = 2;

/** `maxKeywordLength + 2` : marge (en caractères) entre la saisie et le plus long mot qui la contient. */
const MARGE_FERMETURE = 2;

/** Résultat d'un filtrage. */
export interface ResultatFiltre<T extends ItemMenu = ItemMenu> {
	/** Items à afficher, classés par pertinence (ordre du catalogue si la saisie est vide). */
	visibles: T[];
	/** Vrai si le menu doit se fermer (plus rien ne peut correspondre à ce que tape l'utilisateur). */
	fermer: boolean;
}

/** Mémoire du filtre entre deux saisies : l'équivalent de `_searchCounter` de l'original. */
export interface EtatFiltre {
	/** Saisies consécutives sans résultat. */
	readonly compteur: number;
	/** Longueur de la saisie normalisée précédente, pour reconnaître un retour arrière. */
	readonly longueur: number;
}

/** État d'un menu qui vient de s'ouvrir. */
export const ETAT_FILTRE_INITIAL: EtatFiltre = Object.freeze({ compteur: 0, longueur: 0 });

export interface OptionsFiltre {
	/** Tolérer {@link TOLERANCE_SANS_RESULTAT} saisies sans résultat avant de fermer. Vrai par défaut. */
	tolerance?: boolean;
}

/**
 * Texte comparable : sans accents, en minuscules, sans espaces autour. Ne lève jamais.
 * L'ordre compte : la casse est ramenée avant le retrait des diacritiques (« İ » devient « i » + point suscrit).
 */
export function normaliser(texte: string): string {
	return String(texte ?? "")
		.normalize("NFD")
		.toLowerCase()
		.replace(/\p{M}/gu, "")
		.replace(/œ/g, "oe")
		.replace(/æ/g, "ae")
		.trim();
}

/** Mots d'un texte déjà normalisé (coupure sur tout ce qui n'est ni lettre ni chiffre). */
function mots(texte: string): string[] {
	return texte.split(/[^\p{L}\p{N}]+/u).filter((mot) => mot !== "");
}

/**
 * Rang d'un texte pour une saisie : plus petit = meilleur. `null` si le texte ne contient pas la saisie.
 *  0 début du label · 1 début d'un mot-clé · 2 mot exact (label ou mot-clé) · 3 sous-chaîne au milieu.
 */
function rangDeTexte(texte: string, saisie: string, estLabel: boolean): number | null {
	if (!texte.includes(saisie)) return null;
	if (texte.startsWith(saisie)) return estLabel ? 0 : 1;
	if (mots(texte).includes(saisie)) return 2;
	return 3;
}

interface Evaluation<T> {
	visibles: T[];
	/** `maxKeywordLength` de l'original. */
	longueurMax: number;
}

/** Filtre et classe. `saisie` est déjà normalisée. */
function evaluer<T extends ItemMenu>(items: readonly T[], saisie: string): Evaluation<T> {
	if (saisie === "") return { visibles: [...items], longueurMax: 0 };

	let longueurMax = 0;
	const retenus: { item: T; rang: number }[] = [];
	for (const item of items) {
		let meilleur: number | null = null;
		const textes: [string, boolean][] = [[normaliser(item.label), true]];
		for (const motCle of item.motsCles ?? []) textes.push([normaliser(motCle), false]);
		for (const [texte, estLabel] of textes) {
			const rang = rangDeTexte(texte, saisie, estLabel);
			if (rang === null) continue;
			longueurMax = Math.max(longueurMax, texte.length);
			if (meilleur === null || rang < meilleur) meilleur = rang;
		}
		if (meilleur !== null) retenus.push({ item, rang: meilleur });
	}

	// À rang égal, l'ordre du catalogue : `Array.prototype.sort` est stable (garanti depuis ES2019, cible ES2021).
	retenus.sort((a, b) => a.rang - b.rang);
	return { visibles: retenus.map((r) => r.item), longueurMax };
}

/**
 * Filtre sans mémoire : à utiliser quand on n'a pas d'état à tenir. Comme `deleteSlashByDefault: false`
 * dans l'original, il ferme **dès** qu'aucun item ne correspond et que la saisie compte deux caractères ou plus.
 * Pour tolérer quelques frappes sans résultat pendant la saisie, voir {@link creerFiltre}.
 */
export function filtrerItems<T extends ItemMenu>(items: readonly T[], saisie: string): ResultatFiltre<T> {
	const { visibles, fermer } = filtrerAvecEtat(items, saisie, ETAT_FILTRE_INITIAL, { tolerance: false });
	return { visibles, fermer };
}

/**
 * Filtre pur avec compteur de tolérance : reçoit l'état précédent, renvoie le nouveau. Rejouer la même
 * saisie avec le même état redonne le même résultat. Le premier état est {@link ETAT_FILTRE_INITIAL}.
 */
export function filtrerAvecEtat<T extends ItemMenu>(
	items: readonly T[],
	saisie: string,
	etat: EtatFiltre,
	options: OptionsFiltre = {},
): ResultatFiltre<T> & { etat: EtatFiltre } {
	const tolerance = options.tolerance ?? true;
	const normalisee = normaliser(saisie);

	// Retour arrière : le compteur redescend d'un cran avant le nouveau filtrage (l'original le fait
	// dans le gestionnaire de la touche).
	let compteur = etat.compteur;
	if (normalisee.length < etat.longueur && compteur > 0) compteur -= 1;

	const { visibles, longueurMax } = evaluer(items, normalisee);
	const fermer = normalisee.length >= longueurMax + MARGE_FERMETURE && !(tolerance && compteur < TOLERANCE_SANS_RESULTAT);

	return {
		visibles,
		fermer,
		etat: { compteur: visibles.length === 0 ? compteur + 1 : 0, longueur: normalisee.length },
	};
}

/** Filtre qui retient son état entre deux saisies, pour un menu ouvert. */
export interface Filtre<T extends ItemMenu = ItemMenu> {
	/** À appeler avec la saisie entière après chaque frappe ou effacement. */
	filtrer(saisie: string): ResultatFiltre<T>;
	/** À l'ouverture du menu : repart d'un compteur neuf. */
	reinitialiser(): void;
}

/**
 * Enveloppe de {@link filtrerAvecEtat} : le compteur est gardé en fermeture, un filtre par menu ouvert.
 *
 * **Retour arrière déduit** : le filtre ne voit que la saisie entière, pas les touches. Toute saisie
 * plus courte que la précédente (longueur normalisée) est traitée comme un retour arrière et rend un
 * cran de tolérance. Cela inclut un remplacement par collage ou une sélection écrasée (« zzz » remplacé
 * par « q ») : la tolérance est alors un peu plus généreuse que dans l'original, sans conséquence
 * grave (le menu se ferme une frappe plus tard). T8a n'a rien à faire, sauf appeler `reinitialiser()`
 * à chaque ouverture du menu et passer la saisie entière après chaque modification.
 */
export function creerFiltre<T extends ItemMenu>(items: readonly T[], options: OptionsFiltre = {}): Filtre<T> {
	let etat = ETAT_FILTRE_INITIAL;
	return {
		filtrer(saisie) {
			const { visibles, fermer, etat: suivant } = filtrerAvecEtat(items, saisie, etat, options);
			etat = suivant;
			return { visibles, fermer };
		},
		reinitialiser() {
			etat = ETAT_FILTRE_INITIAL;
		},
	};
}
