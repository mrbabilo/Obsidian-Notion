import { describe, expect, it } from "vitest";
import { construireRegistre } from "../../src/menu-page/registre";
import { filtrerItems } from "../../src/slash/filtre";

describe("registre du menu de la page", () => {
	const registre = construireRegistre();

	it("les quatre actions, dans l'ordre d'affichage, identifiants uniques", () => {
		expect(registre.map((a) => a.id)).toEqual(["copier-lien", "copier-contenu", "dupliquer", "corbeille"]);
		expect(new Set(registre.map((a) => a.id)).size).toBe(registre.length);
	});

	it("chaque action porte un libellé français connu, une icône et des mots-clés", () => {
		for (const action of registre) {
			expect(action.label.length, action.id).toBeGreaterThan(0);
			expect(action.icone.length, action.id).toBeGreaterThan(0);
			expect(action.motsCles.length, action.id).toBeGreaterThan(0);
		}
	});

	it("la corbeille seule est une action destructive", () => {
		expect(registre.filter((a) => a.danger).map((a) => a.id)).toEqual(["corbeille"]);
	});

	it("la recherche trouve par label comme par mot-clé, sans accents ni casse (filtre générique du slash)", () => {
		expect(filtrerItems(registre, "corbeille").visibles.map((a) => a.id)).toEqual(["corbeille"]);
		expect(filtrerItems(registre, "trash").visibles.map((a) => a.id)).toEqual(["corbeille"]);
		expect(filtrerItems(registre, "dupli").visibles.map((a) => a.id)).toEqual(["dupliquer"]);
		expect(filtrerItems(registre, "LIEN").visibles[0]!.id).toBe("copier-lien");
		expect(filtrerItems(registre, "contenu").visibles[0]!.id).toBe("copier-contenu");
	});

	it("saisie vide : l'ordre du registre ; saisie sans résultat : liste vide", () => {
		expect(filtrerItems(registre, "").visibles.map((a) => a.id)).toEqual(registre.map((a) => a.id));
		expect(filtrerItems(registre, "impossible").visibles).toHaveLength(0);
	});
});
