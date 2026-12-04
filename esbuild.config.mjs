import esbuild from "esbuild";
import { optionsEsbuild } from "./esbuild.options.mjs";

const production = process.argv[2] === "production";

const context = await esbuild.context(optionsEsbuild(production));

if (production) {
	await context.rebuild();
	await context.dispose();
} else {
	await context.watch();
}
