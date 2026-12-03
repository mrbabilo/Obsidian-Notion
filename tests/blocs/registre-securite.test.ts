import { describe, expect, it, vi } from "vitest";

// Le lecteur YAML est remplacé : on lui fait renvoyer une valeur piégée pour prouver
// que le filet de sécurité de `parseBloc` convertit tout imprévu en ErreurBloc.
vi.mock("js-yaml", () => ({ load: vi.fn() }));

import { load } from "js-yaml";
import { parseBloc } from "../../src/blocs/registre";

describe("parseBloc — filet de sécurité", () => {
	it("renvoie une ErreurBloc générique si quelque chose d'imprévu lève", () => {
		const piege = new Proxy(
			{},
			{
				getOwnPropertyDescriptor() {
					throw new Error("imprévu");
				},
				has() {
					throw new Error("imprévu");
				},
			},
		);
		vi.mocked(load).mockReturnValue(piege);

		const resultat = parseBloc("card", "titre: a");
		expect(resultat.ok).toBe(false);
		if (!resultat.ok) {
			expect(resultat.erreur.message).toContain("card");
			expect(resultat.erreur.message).not.toContain("bloc.erreur"); // clé i18n résolue
		}
	});
});
