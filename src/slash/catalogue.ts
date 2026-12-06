/**
 * Catalogue du menu slash : ce que le menu propose, dans l'ordre d'affichage.
 *
 * Module pur (aucun accès à Obsidian) ; les libellés viennent de `src/i18n.ts` (interface en français).
 * Les mots-clés (français et anglais usuels) ne sont pas affichés : ce sont des termes de recherche,
 * lus par `filtre.ts` (comparaison sans accents ni casse) — une seule forme par mot suffit.
 *
 * Correspondance avec Notion : docs/audits/etude-ui-notion.md § Menu slash (raccourci markdown à droite,
 * fusion insertion + « Transformer en » dans l'état filtré) et docs/audits/inventaire-blocs-notion.md
 * (le catalogue couvre les blocs **natifs d'Obsidian**, pas les blocs Notion sans équivalent).
 *
 * Groupes (dans l'ordre) : Titres (Texte + titres 1-3, comme le début des « blocs de base » de Notion),
 * Listes, Blocs stylés (les fences du plugin), Médias (image, code, lien — comme la section « Média » de
 * Notion), Divers.
 */
import { t } from "../i18n";
import type { ItemCatalogue, TypeCourant } from "./types";

/** Marque, dans un modèle, la position finale du curseur. */
export const MARQUEUR_CURSEUR = "$0";

/** Texte inséré (sans marqueur) et position du curseur dans ce texte. */
export interface ModeleResolu {
	texte: string;
	curseur: number;
}

/**
 * Retire le premier marqueur de curseur d'un modèle. Sans marqueur, le curseur est placé en fin de texte.
 * Un second `$0` reste dans le texte (il n'a pas de sens particulier).
 */
export function resoudreModele(modele: string): ModeleResolu {
	const i = modele.indexOf(MARQUEUR_CURSEUR);
	if (i === -1) return { texte: modele, curseur: modele.length };
	return { texte: modele.slice(0, i) + modele.slice(i + MARQUEUR_CURSEUR.length), curseur: i };
}

/** Champs communs à tous les items ; `groupe` et `categorieTransformer` sont posés par les fabriques. */
interface Donnees {
	id: string;
	label: string;
	motsCles: readonly string[];
	modele: string;
	raccourciMarkdown?: string;
}

/** Item d'insertion seule (non transformable). */
function insertion(groupe: string, d: Donnees): ItemCatalogue {
	return {
		id: d.id,
		label: d.label,
		motsCles: d.motsCles,
		groupe,
		type: null,
		modele: d.modele,
		...(d.raccourciMarkdown !== undefined && { raccourciMarkdown: d.raccourciMarkdown }),
	};
}

/** Item qui produit un type de bloc reconnaissable : il sert aussi à transformer la ligne courante. */
function transformation(groupe: string, type: TypeCourant, prefixeLigne: string, d: Donnees): ItemCatalogue {
	return {
		...insertion(groupe, d),
		type,
		prefixeLigne,
		categorieTransformer: t("slash.categorie.transformer"),
	};
}

/** Fence d'un bloc stylé : langage, puis corps (lignes YAML), le marqueur de curseur étant dans le corps. Encadrée de sauts de ligne (voir `construireCatalogue`). */
function fence(langage: string, ...corps: string[]): string {
	return "\n" + ["```" + langage, ...corps, "```"].join("\n") + "\n";
}

/**
 * Construit le catalogue (un tableau neuf à chaque appel : le libellé dépend de la langue courante).
 *
 * Les modèles des blocs stylés sont **pré-remplis avec des champs valides** pour `parseBloc` : le bloc
 * s'affiche tout de suite (un modèle vide donnerait une carte d'erreur). Le curseur est posé à la fin de
 * la valeur principale, pour la modifier.
 *
 * ── Modèles de bloc et texte voisin ───────────────────────────────────────────────────────────
 * Un modèle qui tient sur plusieurs lignes (fence, tableau, séparateur) est **encadré de sauts de
 * ligne** : inséré tel quel à la place de la saisie `/xxx`, il ne reste jamais collé au texte de la
 * ligne. Sans cela, `Du texte ```button` n'ouvre pas de bloc de code et sa fermeture ` ```la suite `
 * en rouvre un jusqu'à la fin de la note. Deux modèles demandent mieux qu'un simple saut de ligne :
 *  - le **séparateur** : `Texte\n---` est un titre « setext », pas un trait — une ligne vide le précède ;
 *    une ligne vide le suit aussi, le curseur repartant sur un bloc neuf dessous ;
 *  - le **tableau** : une ligne de texte qui le touche (avant ou après) est lue comme une ligne du
 *    tableau — il est entouré de lignes vides.
 * L'insertion du menu slash (tâche 8b) peut donc rester une simple transaction.
 */
export function construireCatalogue(): ItemCatalogue[] {
	const titres = t("slash.groupe.titres");
	const listes = t("slash.groupe.listes");
	const stylés = t("slash.groupe.blocsStyles");
	const medias = t("slash.groupe.medias");
	const divers = t("slash.groupe.divers");

	return [
		// ── Titres ────────────────────────────────────────────────────────────────────────────────────
		transformation(titres, "paragraphe", "", {
			id: "texte",
			label: t("slash.item.texte"),
			motsCles: ["texte", "text", "paragraphe", "paragraph", "normal", "simple"],
			modele: MARQUEUR_CURSEUR,
		}),
		transformation(titres, "titre1", "# ", {
			id: "h1",
			label: t("slash.item.h1"),
			motsCles: ["h1", "titre", "titre 1", "heading", "heading 1", "title", "grand titre"],
			modele: "# $0",
			raccourciMarkdown: "#",
		}),
		transformation(titres, "titre2", "## ", {
			id: "h2",
			label: t("slash.item.h2"),
			motsCles: ["h2", "titre", "titre 2", "heading", "heading 2", "sous-titre", "subtitle"],
			modele: "## $0",
			raccourciMarkdown: "##",
		}),
		transformation(titres, "titre3", "### ", {
			id: "h3",
			label: t("slash.item.h3"),
			motsCles: ["h3", "titre", "titre 3", "heading", "heading 3", "petit titre"],
			modele: "### $0",
			raccourciMarkdown: "###",
		}),

		// ── Listes ────────────────────────────────────────────────────────────────────────────────────
		transformation(listes, "puces", "- ", {
			id: "puces",
			label: t("slash.item.puces"),
			motsCles: ["puce", "puces", "liste", "bullet", "bulleted", "list", "ul"],
			modele: "- $0",
			raccourciMarkdown: "-",
		}),
		transformation(listes, "numerotee", "1. ", {
			id: "numerotee",
			label: t("slash.item.numerotee"),
			motsCles: ["numerotee", "numéroté", "ordonnée", "liste", "numbered", "ordered", "ol", "1."],
			modele: "1. $0",
			raccourciMarkdown: "1.",
		}),
		transformation(listes, "todo", "- [ ] ", {
			id: "todo",
			label: t("slash.item.todo"),
			motsCles: ["todo", "to-do", "tâche", "taches", "case à cocher", "cocher", "checkbox", "task", "checklist"],
			modele: "- [ ] $0",
			raccourciMarkdown: "[]",
		}),

		// ── Blocs stylés (fences du plugin) ───────────────────────────────────────────────────────────
		insertion(stylés, {
			id: "button",
			label: t("slash.item.button"),
			motsCles: ["bouton", "button", "action", "cta"],
			modele: fence(
				"button",
				`label: ${t("slash.defaut.bouton")}${MARQUEUR_CURSEUR}`,
				"actions:",
				"  - type: open",
				`    valeur: ${t("slash.defaut.noteCible")}`,
			),
			raccourciMarkdown: "```button",
		}),
		insertion(stylés, {
			id: "card",
			label: t("slash.item.card"),
			motsCles: ["carte", "card", "vignette", "tuile", "image"],
			modele: fence("card", `titre: ${t("slash.defaut.carte")}${MARQUEUR_CURSEUR}`),
			raccourciMarkdown: "```card",
		}),
		insertion(stylés, {
			id: "label",
			label: t("slash.item.label"),
			motsCles: ["etiquette", "label", "tag", "badge", "pastille"],
			modele: fence("label", `texte: ${t("slash.defaut.etiquette")}${MARQUEUR_CURSEUR}`),
			raccourciMarkdown: "```label",
		}),
		insertion(stylés, {
			id: "progress",
			label: t("slash.item.progress"),
			motsCles: ["progression", "progress", "avancement", "barre", "jauge", "pourcentage"],
			modele: fence("progress", `propriete: ${t("slash.defaut.proprieteProgression")}${MARQUEUR_CURSEUR}`),
			raccourciMarkdown: "```progress",
		}),
		insertion(stylés, {
			id: "rating",
			label: t("slash.item.rating"),
			motsCles: ["évaluation", "rating", "note", "étoile", "étoiles", "star", "stars"],
			modele: fence("rating", `propriete: ${t("slash.defaut.proprieteEvaluation")}${MARQUEUR_CURSEUR}`),
			raccourciMarkdown: "```rating",
		}),
		// Table des matières : le bloc lui-même est livré par la tâche 12 ; son modèle est une fence vide
		// (tous ses champs ont des valeurs par défaut).
		insertion(stylés, {
			id: "toc",
			label: t("slash.item.toc"),
			motsCles: ["toc", "sommaire", "table des matieres", "table of contents", "plan", "contents"],
			modele: fence("toc", MARQUEUR_CURSEUR),
			raccourciMarkdown: "```toc",
		}),

		// ── Médias ────────────────────────────────────────────────────────────────────────────────────
		insertion(medias, {
			id: "image",
			label: t("slash.item.image"),
			motsCles: ["image", "img", "photo", "illustration", "embed", "integrer"],
			modele: `![[${MARQUEUR_CURSEUR}]]`,
			raccourciMarkdown: "![[",
		}),
		insertion(medias, {
			id: "code",
			label: t("slash.item.code"),
			motsCles: ["code", "bloc de code", "snippet", "fence", "programme"],
			modele: "\n```" + MARQUEUR_CURSEUR + "\n\n```\n",
			raccourciMarkdown: "```",
		}),
		insertion(medias, {
			id: "lien",
			label: t("slash.item.lien"),
			motsCles: ["lien", "link", "wikilink", "note", "page", "reference"],
			modele: `[[${MARQUEUR_CURSEUR}]]`,
			raccourciMarkdown: "[[",
		}),

		// ── Divers ────────────────────────────────────────────────────────────────────────────────────
		transformation(divers, "citation", "> ", {
			id: "citation",
			label: t("slash.item.citation"),
			motsCles: ["citation", "quote", "blockquote", "cite"],
			modele: `> ${MARQUEUR_CURSEUR}`,
			raccourciMarkdown: ">",
		}),
		transformation(divers, "callout", "> [!note] ", {
			id: "callout",
			label: t("slash.item.callout"),
			motsCles: ["encadré", "callout", "note", "info", "astuce", "alerte", "admonition"],
			modele: `\n> [!note]\n> ${MARQUEUR_CURSEUR}\n`,
			raccourciMarkdown: "> [!]",
		}),
		transformation(divers, "toggle", "> [!note]- ", {
			id: "toggle",
			label: t("slash.item.toggle"),
			motsCles: ["deroulant", "dépliant", "toggle", "plier", "replier", "accordeon", "fold", "collapse"],
			modele: `\n> [!note]- ${MARQUEUR_CURSEUR}\n> \n`,
			raccourciMarkdown: "> [!]-",
		}),
		// Couleur du bloc : le gabarit du marqueur (curseur sur la clé) ; le choix des 19 couleurs
		// se fait dans la toolbar et le menu « … » (le menu slash n'a pas de sous-menu).
		insertion(divers, {
			id: "couleur",
			label: t("slash.item.couleur"),
			motsCles: ["couleur", "color", "fond", "teinte"],
			modele: ` %%couleur: ${MARQUEUR_CURSEUR}%%`,
		}),
		insertion(divers, {
			id: "divider",
			label: t("slash.item.divider"),
			motsCles: ["séparateur", "divider", "ligne", "trait", "hr", "règle"],
			modele: `\n\n---\n\n${MARQUEUR_CURSEUR}`,
			raccourciMarkdown: "---",
		}),
		insertion(divers, {
			id: "tableau",
			label: t("slash.item.tableau"),
			motsCles: ["tableau", "table", "grille", "colonnes", "lignes"],
			modele: `\n\n| ${MARQUEUR_CURSEUR} |  |\n| --- | --- |\n|  |  |\n\n`,
			raccourciMarkdown: "|",
		}),
	];
}
