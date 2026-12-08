/**
 * Coexistence avec le menu slash natif d'Obsidian (module principal « Commandes slash »).
 *
 * Les deux menus s'ouvrent sur « / ». Le module d'Obsidian installe, à l'ouverture de sa
 * suggestion, une **portée de touches** qui capte Entrée, les flèches et Échap avant CodeMirror :
 * notre popover reste affichée mais Entrée exécute une commande d'Obsidian (constaté le
 * 2026-12-08 sur un coffre réel, plugin activé par défaut dans Obsidian). Refermer sa suggestion
 * à chaque frappe ne suffit pas (elle se rouvre) : le seul remède déterministe est de désactiver
 * le module pendant que Notion Flow tient le menu.
 *
 * L'API `internalPlugins` n'est pas publique : tout est gardé — un module absent, sans
 * `disable`/`enable` ou en erreur ne promet rien et ne lève pas. Seule une désactivation
 * **effective** est annoncée par une notice ; l'appelant sait alors qu'il devra rendre le module.
 */
import type { App } from "obsidian";

/** Identifiant du module principal d'Obsidian. */
export const MODULE_MENU_NATIF = "slash-command";

/** Forme minimale d'un module principal. */
interface ModulePrincipal {
	readonly enabled: boolean;
	enable?: () => void;
	disable?: () => void;
}

/** Lecture non rétrécie par TypeScript (l'état change après `disable()`/`enable()`). */
function estActif(module: ModulePrincipal): boolean {
	return module.enabled;
}

function moduleNatif(app: App): ModulePrincipal | null {
	const internes = app as unknown as { internalPlugins?: { plugins?: Record<string, ModulePrincipal | undefined> } };
	const module = internes.internalPlugins?.plugins?.[MODULE_MENU_NATIF];
	return module !== null && typeof module === "object" ? module : null;
}

/**
 * Désactive le module natif s'il est actif. Rend `true` **seulement** si c'est nous qui venons de
 * le désactiver : l'appelant sait alors qu'il devra le réactiver en se déchargeant.
 */
export function desactiverMenuNatif(app: App): boolean {
	const module = moduleNatif(app);
	if (module === null || !module.enabled || typeof module.disable !== "function") return false;
	try {
		module.disable();
	} catch {
		return false;
	}
	return !estActif(module);
}

/** Réactive le module natif s'il existe et qu'il est désactivé. Rend son état final. */
export function reactiverMenuNatif(app: App): boolean {
	const module = moduleNatif(app);
	if (module === null) return false;
	if (module.enabled) return true;
	if (typeof module.enable !== "function") return false;
	try {
		module.enable();
	} catch {
		return false;
	}
	return estActif(module);
}
