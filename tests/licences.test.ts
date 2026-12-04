import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { optionsEsbuild } from "../esbuild.options.mjs";

const RACINE = fileURLToPath(new URL("..", import.meta.url));

/** Bundle de production (mêmes options que `npm run build`) d'une entrée qui importe `module`, gardé en mémoire. */
async function bundleProduction(module: string): Promise<string> {
	const { entryPoints: _entree, outfile: _sortie, logLevel: _journal, ...options } = optionsEsbuild(true);
	const resultat = await build({
		...options,
		logLevel: "silent",
		stdin: { contents: `export * from "./${module}";`, resolveDir: RACINE, loader: "ts" },
		write: false, // rien n'est écrit sur disque : aucun fichier laissé dans le dépôt
	});
	const texte = resultat.outputFiles.map((fichier) => fichier.text).join("\n");
	// La notice est un commentaire à plusieurs lignes (« Mozilla Public\n * License ») : on le met sur une ligne.
	return texte.replace(/\s*\n\s*\*?\s*/g, " ");
}

describe("licences dans le bundle de production minifié", () => {
	it("la notice MPL-2.0 de src/slash/filtre.ts survit à la minification, avec l'accès au source et l'origine", async () => {
		const sortie = await bundleProduction("src/slash/filtre");
		expect(sortie).toContain("Mozilla Public License");
		expect(sortie).toContain("https://mozilla.org/MPL/2.0/");
		// MPL §3.2 : dire où obtenir le source de la forme exécutable.
		expect(sortie).toContain("https://github.com/mrbabilo/Obsidian-Notion");
		expect(sortie).toContain("https://github.com/AppFlowy-IO/appflowy-editor/blob/main/lib/src/editor/selection_menu/selection_menu_widget.dart");
	});

	it("le bundle est bien minifié (le test mesure la vraie chaîne de production)", async () => {
		const sortie = await bundleProduction("src/slash/filtre");
		expect(sortie).not.toContain("TOLERANCE_SANS_RESULTAT");
	});
});
