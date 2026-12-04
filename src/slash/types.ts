/**
 * Un item du menu slash, vu du filtre (`filtre.ts`).
 *
 * Forme **minimale**, celle que lit le filtre : il ne regarde que `label`, `motsCles` et l'ordre du
 * tableau ; il est générique (`T extends ItemMenu`) et rend les objets qu'il a reçus tels quels.
 * Les items réels du menu sont des {@link ItemCatalogue} (qui l'étendent) ; le filtre les accepte donc
 * sans changement.
 */
export interface ItemMenu {
	/** Identifiant stable de l'item (clé d'action, de test, d'accessibilité). */
	id: string;
	/** Nom affiché, dans la langue de l'interface. Il est aussi cherché par le filtre. */
	label: string;
	/** Synonymes et variantes (« h1 », « heading », « bullet »…), cherchés comme le label. */
	motsCles: readonly string[];
	/** Groupe visuel du menu (« Titres », « Blocs stylés »…). Ignoré par le filtre. */
	groupe?: string;
}

/**
 * Type de bloc d'une ligne, vu du menu (pour la coche « type courant » et la transformation).
 * Seuls les blocs que le menu sait produire **et** reconnaître y figurent ; le reste vaut `null`.
 */
export type TypeCourant =
	| "paragraphe"
	| "titre1"
	| "titre2"
	| "titre3"
	| "puces"
	| "numerotee"
	| "todo"
	| "citation"
	| "callout"
	| "toggle";

/** Un item du catalogue du menu slash (`construireCatalogue`). */
export interface ItemCatalogue extends ItemMenu {
	/** Groupe d'affichage (obligatoire ici) : « Titres », « Listes », « Blocs stylés », « Médias », « Divers ». */
	groupe: string;
	/** Type de bloc que l'item produit, pour la coche ; `null` si le bloc n'est pas transformable (tableau, image…). */
	type: TypeCourant | null;
	/** Raccourci markdown affiché à droite de l'item (`#`, `-`, `[]`, `>`, `---`…), s'il existe. */
	raccourciMarkdown?: string;
	/** Texte à insérer ; `$0` marque la position finale du curseur (voir `resoudreModele`). */
	modele: string;
	/** Préfixe de ligne pour « Transformer en » (`## `, `- `, `> `…) ; absent si l'item n'est pas une transformation. */
	prefixeLigne?: string;
	/** Sous-libellé affiché quand l'item agit comme une transformation du bloc courant (« Transformer en »). */
	categorieTransformer?: string;
}

/** Item prêt à afficher : le catalogue annoté pour le bloc courant (`annoterItems`, `etat-filtre.ts`). */
export type ItemAnnote<T extends ItemCatalogue = ItemCatalogue> = T & {
	/** Coche ✓ : c'est le type du bloc courant. */
	coche: boolean;
	/** Sous-libellé : « Transformer en » pour une transformation du bloc courant, sinon le nom de groupe. */
	sousLibelle: string;
};
