/**
 * Tests DOM du panneau des propriétés replié (tâche 18).
 *
 * Le réglage ne réimplémente pas le panneau natif d'Obsidian : il pose une classe sur le corps du
 * document, et la feuille de style du plugin ramène la variable d'Obsidian `--metadata-display-editing`
 * à `none` (styles.test.ts épingle la règle). Ici : la classe suit le réglage, rien d'autre.
 */
import { afterEach, describe, expect, it } from "vitest";
import { appliquerPanneauProprietes, CLASSE_PANNEAU_REPLIE } from "../../src/panneau";

describe("panneau des propriétés replié", () => {
	afterEach(() => {
		document.body.classList.remove(CLASSE_PANNEAU_REPLIE);
	});

	it("pose la classe sur le corps quand le réglage est actif, la retire sinon", () => {
		appliquerPanneauProprietes(true);
		expect(document.body.classList.contains(CLASSE_PANNEAU_REPLIE)).toBe(true);
		appliquerPanneauProprietes(false);
		expect(document.body.classList.contains(CLASSE_PANNEAU_REPLIE)).toBe(false);
	});

	it("est idempotent : deux applications du même état ne cassent rien", () => {
		appliquerPanneauProprietes(true);
		appliquerPanneauProprietes(true);
		expect(document.body.classList.contains(CLASSE_PANNEAU_REPLIE)).toBe(true);
		expect(document.body.className.split(/\s+/).filter((c) => c === CLASSE_PANNEAU_REPLIE)).toHaveLength(1);
	});
});
