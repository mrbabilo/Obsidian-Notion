import type { App } from "obsidian";
import type NotionFlowPlugin from "../main";

/**
 * Ce dont un bloc a besoin pour se rendre. Les tâches suivantes l'étendent (rendu en live
 * preview, actions, édition du frontmatter) : toute propriété ajoutée reste facultative
 * tant que tous les appelants ne la fournissent pas.
 */
export interface ContexteRendu {
	app: App;
	plugin: NotionFlowPlugin;
	/** Chemin de la note qui contient le bloc (base des liens relatifs, source du frontmatter). */
	sourcePath: string;
}

/** Résultat d'une opération qui peut échouer sans exception (erreur = valeur). */
export type Resultat<T, E> = { ok: true; valeur: T } | { ok: false; erreur: E };

/** Types de blocs stylés (langage du bloc de code ```button, ```card…). */
export const TYPES_BLOC = ["button", "card", "label", "progress", "rating"] as const;
export type TypeBloc = (typeof TYPES_BLOC)[number];

/** Types d'action d'un bouton. */
export const TYPES_ACTION = ["command", "url", "open", "insert"] as const;
export type TypeAction = (typeof TYPES_ACTION)[number];

export interface ActionBouton {
	type: TypeAction;
	/**
	 * Selon le type : id de commande (`command`), URL http(s) ou mailto (`url`), nom ou chemin de note,
	 * avec `[[…]]` et `#Titre` tolérés (`open`), nom ou chemin de la note-modèle à insérer (`insert`).
	 * Jamais vide.
	 */
	valeur: string;
}

/** Configuration validée d'un bloc : union discriminée par `type`. */
export type BlocConfig =
	| { type: "button"; label: string; actions: ActionBouton[] }
	| { type: "card"; titre?: string; image?: string }
	| { type: "label"; texte: string; couleur?: string }
	| { type: "progress"; propriete: string }
	/** `max` est toujours résolu (5 par défaut, entier > 0). */
	| { type: "rating"; propriete: string; max: number };

/** Erreur de configuration à afficher à l'utilisateur (message déjà en français). */
export interface ErreurBloc {
	message: string;
	/** Précision technique (ex. message du lecteur YAML), optionnelle. */
	details?: string;
}
