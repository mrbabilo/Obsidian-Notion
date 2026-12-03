import esbuild from "esbuild";
import { builtinModules } from "node:module";

const production = process.argv[2] === "production";

// Tout ce que l'hôte fournit reste extérieur au bundle. Embarquer une seconde
// instance de @codemirror/state casse les Facets au chargement (erreur d'exécution,
// pas de compilation).
const context = await esbuild.context({
	entryPoints: ["src/main.ts"],
	bundle: true,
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
	outfile: "main.js",
});

if (production) {
	await context.rebuild();
	await context.dispose();
} else {
	await context.watch();
}
