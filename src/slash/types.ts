/**
 * Un item du menu slash, vu du filtre (`filtre.ts`).
 *
 * Forme **minimale** : la tâche T8a l'étendra (action à exécuter, icône, raccourci markdown affiché,
 * coche sur le type courant…) en ajoutant des champs. Le filtre ne lit que `label`, `motsCles` et
 * l'ordre du tableau ; il est générique (`T extends ItemMenu`) et rend les objets qu'il a reçus tels
 * quels : ajouter des champs ne le casse donc pas.
 */
export interface ItemMenu {
	/** Identifiant stable de l'item (clé d'action, de test, d'accessibilité). */
	id: string;
	/** Nom affiché, dans la langue de l'interface. Il est aussi cherché par le filtre. */
	label: string;
	/** Synonymes et variantes (« h1 », « heading », « bullet »…), cherchés comme le label. */
	motsCles: readonly string[];
	/** Groupe visuel du menu (« Texte », « Blocs stylés »…). Ignoré par le filtre. */
	groupe?: string;
}
