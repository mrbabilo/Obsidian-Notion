import type { NoeudSyntaxe } from "../../src/arbre/adaptateur";

/**
 * Arbres **abstraits** fabriqués à la main pour les tests « sur arbres fabriqués »
 * (whitelist, type courant…) : `n("liste", n("callout", n("paragraphe")))`.
 * Les plages n'importent pas ici. L'arbre « à la Obsidian », lui, se fabrique avec
 * `tests/arbre/arbre-obsidian.ts`.
 */
export function n(nom: string, ...enfants: NoeudSyntaxe[]): NoeudSyntaxe {
	return { nom, de: 0, à: 10, enfants };
}

/** Chaîne `document > … > noms` (un enfant par niveau), comme le produit l'adaptateur. */
export function chaine(...noms: string[]): NoeudSyntaxe {
	const [dernier, ...avant] = [...noms].reverse();
	let courant = n(dernier ?? "document");
	for (const nom of avant) courant = n(nom, courant);
	return courant;
}
