import type { App } from "obsidian";

/*
 * ⚠️ API NON OFFICIELLE D'OBSIDIAN — ce fichier est le seul endroit du plugin qui y touche.
 *
 * `app.commands` (dont `executeCommandById`) n'existe pas dans les typings officiels
 * (`obsidian.d.ts`). Elle est stable de fait depuis des années et très utilisée par la
 * communauté (Buttons, Commander, QuickAdd…), mais Obsidian peut la modifier ou la retirer
 * sans préavis. Règles :
 *   - le cast reste ici, jamais ailleurs dans le plugin ;
 *   - chaque accès est défensif (API absente, forme inattendue, exception) : on ne lève
 *     jamais, on renvoie `false` et l'appelant montre une `Notice` — jamais d'échec silencieux ;
 *   - le même motif (cast isolé + accès défensif) sert à la détection de Templater (tâche 14).
 *
 * Risque connu et accepté : un bloc `button` dans une note reçue (partagée, importée, collée)
 * peut déclencher n'importe quelle commande Obsidian, y compris des commandes sensibles d'autres
 * plugins. Le plugin n'exécute **que sur clic explicite** de l'utilisateur, jamais au rendu ni
 * à l'ouverture de la note, et n'a pas de liste blanche de commandes. Voir le README (section Sécurité).
 */

/** Forme minimale supposée de `app.commands`, volontairement tout-optionnel : on la vérifie à l'exécution. */
interface AppAvecCommandes {
	commands?: {
		executeCommandById?: unknown;
	};
}

/**
 * Exécute une commande Obsidian par son id (`editor:toggle-bold`, `app:reload`, `plugin-id:commande`…).
 *
 * Renvoie `true` si la commande a été exécutée ; `false` si elle n'existe pas, si elle n'est pas
 * disponible dans le contexte courant (Obsidian renvoie alors `false`), si l'API non officielle
 * est absente ou si la commande lève. Ne lève jamais.
 */
export function executerCommandeParId(app: App, id: string): boolean {
	try {
		// Cast isolé : API non officielle (voir l'avertissement en tête de fichier).
		const commandes = (app as unknown as AppAvecCommandes).commands;
		if (typeof commandes?.executeCommandById !== "function") return false;
		// Appelée sur son objet : Obsidian s'appuie sur `this`.
		return commandes.executeCommandById(id) === true;
	} catch {
		return false;
	}
}
