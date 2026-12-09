/**
 * Registre du menu de la page : les actions que le menu propose, dans l'ordre d'affichage.
 *
 * Équivalents **natifs Obsidian** des actions du menu « … » de page de Notion (étude UI du
 * 2026-12-03, § Menu « … » de page : une palette cherchable « Rechercher des actions… », un pied
 * de métadonnées) — et rien de plus : les actions sans équivalent Obsidian (verrouiller la page,
 * historique de versions propriétaire, sous-menus d'apparence) ne sont pas transposées.
 *
 * Module pur (aucun accès à Obsidian) ; les mots-clés (français et anglais usuels) ne sont pas
 * affichés : ce sont des termes de recherche, lus par le filtre générique du menu slash
 * (`src/slash/filtre.ts`, comparaison sans accents ni casse). L'exécution est branchée à part
 * (`gestes.ts`), comme le catalogue du menu slash sépare données et insertion.
 */
import { t } from "../i18n";
import type { ItemMenu } from "../slash/types";

/** Une action du menu de la page : les données seules ; l'exécution vit dans `gestes.ts`. */
export interface ActionPage extends ItemMenu {
	/** Icône Obsidian (nom lucide), affichée à gauche du libellé. */
	icone: string;
	/** Action destructive : affichée comme la corbeille de Notion (couleur d'erreur du thème). */
	danger?: boolean;
}

/** Le registre (un tableau neuf à chaque appel, même contrat que `construireCatalogue`). */
export function construireRegistre(): ActionPage[] {
	return [
		{
			id: "copier-lien",
			label: t("menuPage.item.copierLien"),
			motsCles: ["lien", "link", "url", "wikilink", "copier", "reference"],
			icone: "link",
		},
		{
			id: "copier-contenu",
			label: t("menuPage.item.copierContenu"),
			motsCles: ["copier", "contenu", "texte", "tout", "content", "copy"],
			icone: "copy",
		},
		{
			id: "dupliquer",
			label: t("menuPage.item.dupliquer"),
			motsCles: ["dupliquer", "copie", "duplicate", "clone"],
			icone: "files",
		},
		{
			id: "corbeille",
			label: t("menuPage.item.corbeille"),
			motsCles: ["supprimer", "corbeille", "effacer", "trash", "delete", "remove"],
			icone: "trash-2",
			danger: true,
		},
	];
}
