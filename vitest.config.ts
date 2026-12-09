import { defineConfig } from "vitest/config";

// Deux projets : les dossiers qui testent du DOM tournent sous jsdom, tout le reste
// sous Node. Chaque test n'appartient qu'à un seul projet (le projet Node exclut
// les dossiers jsdom), sinon il s'exécuterait deux fois.
// `tests/slash/dom/` héberge la popover du menu slash et un vrai `EditorView` de CodeMirror.
const DOSSIERS_DOM = ["tests/bibliotheque/**", "tests/blocs/**", "tests/couleurs/**", "tests/listes/**", "tests/menu-page/**", "tests/panneau/**", "tests/toolbar/**", "tests/slash/dom/**", "tests/poignees/dom/**"];

export default defineConfig({
	test: {
		alias: {
			// Le vrai module `obsidian` ne se charge que dans Obsidian : les tests
			// importent le mock à sa place (les types restent ceux du vrai module).
			obsidian: new URL("./tests/mocks/obsidian.ts", import.meta.url).pathname,
		},
		projects: [
			{
				test: {
					name: "jsdom",
					include: DOSSIERS_DOM.map((dossier) => `${dossier}/**/*.test.ts`),
					environment: "jsdom",
				},
			},
			{
				test: {
					name: "node",
					include: ["tests/**/*.test.ts"],
					exclude: DOSSIERS_DOM,
					environment: "node",
				},
			},
		],
	},
});
