import { builtinModules } from "node:module";

/**
 * Options d'esbuild du plugin, partagées par `esbuild.config.mjs` (build réel) et par
 * `tests/licences.test.ts` (qui vérifie que les notices de licence survivent à la minification).
 */
export function optionsEsbuild(production) {
	return {
		entryPoints: ["src/main.ts"],
		bundle: true,
		// Tout ce que l'hôte fournit reste extérieur au bundle. Embarquer une seconde
		// instance de @codemirror/state casse les Facets au chargement (erreur d'exécution,
		// pas de compilation).
		external: [
			"obsidian",
			"electron",
			"@codemirror/state",
			"@codemirror/view",
			"@codemirror/language",
			"@codemirror/search",
			"@codemirror/commands",
			"@codemirror/autocomplete",
			"@codemirror/lint",
			"@codemirror/history",
			"@lezer/common",
			"@lezer/highlight",
			"@lezer/lr",
			...builtinModules,
		],
		format: "cjs",
		target: "es2021",
		platform: "node",
		logLevel: "info",
		sourcemap: production ? false : "inline",
		treeShaking: true,
		minify: production,
		// Les commentaires `/*!` et `@license` (notice MPL-2.0 de src/slash/filtre.ts) restent dans
		// main.js, à l'endroit de leur module, même minifié : `main.js` est livré seul en release.
		legalComments: "inline",
		outfile: "main.js",
	};
}
