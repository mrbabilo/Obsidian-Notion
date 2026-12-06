import { describe, expect, it } from "vitest";
import { estTypeBloc, parseBloc, TYPES_BLOC } from "../../src/blocs/registre";
import type { BlocConfig, ErreurBloc } from "../../src/blocs/types";

/** Résultat attendu valide : échoue (avec le message d'erreur) sinon. */
function valide(type: Parameters<typeof parseBloc>[0], yaml: string): BlocConfig {
	const resultat = parseBloc(type, yaml);
	if (!resultat.ok) {
		throw new Error(`Erreur inattendue : ${resultat.erreur.message} ${resultat.erreur.details ?? ""}`);
	}
	return resultat.valeur;
}

/** Résultat attendu en erreur : échoue sinon. */
function invalide(type: Parameters<typeof parseBloc>[0], yaml: string): ErreurBloc {
	const resultat = parseBloc(type, yaml);
	if (resultat.ok) {
		throw new Error(`Une erreur était attendue, reçu : ${JSON.stringify(resultat.valeur)}`);
	}
	return resultat.erreur;
}

describe("TYPES_BLOC / estTypeBloc", () => {
	it("liste les types de la v1", () => {
		expect([...TYPES_BLOC]).toEqual(["button", "card", "label", "progress", "rating", "toc"]);
	});

	it("reconnaît les types valides et rejette le reste", () => {
		expect(estTypeBloc("button")).toBe(true);
		expect(estTypeBloc("rating")).toBe(true);
		expect(estTypeBloc("yaml")).toBe(false);
		expect(estTypeBloc("constructor")).toBe(false);
		expect(estTypeBloc("")).toBe(false);
	});
});

describe("parseBloc — button", () => {
	it("accepte un bouton complet avec plusieurs actions", () => {
		const yaml = [
			"label: Nouvelle tâche",
			"actions:",
			"  - type: command",
			"    valeur: editor:toggle-bold",
			"  - type: url",
			"    valeur: https://exemple.fr",
			"  - type: open",
			"    valeur: Accueil",
			"  - type: insert",
			"    valeur: Modèles/Tâche",
		].join("\n");
		expect(valide("button", yaml)).toEqual({
			type: "button",
			label: "Nouvelle tâche",
			actions: [
				{ type: "command", valeur: "editor:toggle-bold" },
				{ type: "url", valeur: "https://exemple.fr" },
				{ type: "open", valeur: "Accueil" },
				{ type: "insert", valeur: "Modèles/Tâche" },
			],
		});
	});

	it("refuse un bouton sans label, avec un message lisible", () => {
		const erreur = invalide("button", "actions:\n  - type: url\n    valeur: https://a.fr");
		expect(erreur.message).toContain("label");
		expect(erreur.message).toContain("button");
	});

	it("refuse un label vide ou d'un mauvais type", () => {
		expect(invalide("button", 'label: ""\nactions:\n  - {type: url, valeur: x}').message).toContain("label");
		expect(invalide("button", "label: 12\nactions:\n  - {type: url, valeur: x}").message).toContain("label");
		expect(invalide("button", "label: [a]\nactions:\n  - {type: url, valeur: x}").message).toContain("label");
	});

	it("refuse un type d'action inconnu en le nommant", () => {
		const erreur = invalide("button", "label: Go\nactions:\n  - type: explode\n    valeur: x");
		expect(erreur.message).toContain("explode");
		expect(erreur.message).toContain("1");
	});

	it("refuse une action sans type", () => {
		const erreur = invalide("button", "label: Go\nactions:\n  - valeur: x");
		expect(erreur.message.length).toBeGreaterThan(0);
	});

	it("refuse une action sans valeur, ou avec une valeur vide ou non texte", () => {
		expect(invalide("button", "label: Go\nactions:\n  - type: url").message).toContain("valeur");
		expect(invalide("button", 'label: Go\nactions:\n  - {type: url, valeur: ""}').message).toContain("valeur");
		expect(invalide("button", 'label: Go\nactions:\n  - {type: url, valeur: "   "}').message).toContain("valeur");
		expect(invalide("button", "label: Go\nactions:\n  - {type: url, valeur: 42}").message).toContain("valeur");
	});

	it("nomme le numéro de l'action fautive", () => {
		const erreur = invalide("button", "label: Go\nactions:\n  - {type: url, valeur: a}\n  - {type: url}");
		expect(erreur.message).toContain("2");
	});

	it("refuse un bouton sans actions, avec actions vides ou qui n'est pas une liste", () => {
		expect(invalide("button", "label: Go").message).toContain("actions");
		expect(invalide("button", "label: Go\nactions: []").message).toContain("au moins une action");
		expect(invalide("button", "label: Go\nactions: url").message).toContain("actions");
		expect(invalide("button", "label: Go\nactions:").message).toContain("actions");
	});

	it("refuse une action qui n'est pas un objet", () => {
		expect(invalide("button", "label: Go\nactions:\n  - url\n").message).toContain("1");
		expect(invalide("button", "label: Go\nactions:\n  - null\n").message).toContain("1");
		expect(invalide("button", "label: Go\nactions:\n  - [a, b]\n").message).toContain("1");
	});
});

describe("parseBloc — card", () => {
	it("accepte titre et image", () => {
		expect(valide("card", "titre: Projet\nimage: Images/a.png")).toEqual({
			type: "card",
			titre: "Projet",
			image: "Images/a.png",
		});
	});

	it("accepte une carte réduite à un champ, ou vide ({})", () => {
		expect(valide("card", "titre: Seul")).toEqual({ type: "card", titre: "Seul" });
		expect(valide("card", "image: cover")).toEqual({ type: "card", image: "cover" });
		expect(valide("card", "{}")).toEqual({ type: "card" });
	});

	it("refuse un champ du mauvais type", () => {
		expect(invalide("card", "titre: [a, b]").message).toContain("titre");
		expect(invalide("card", "image: 12").message).toContain("image");
		expect(invalide("card", "titre: true").message).toContain("titre");
	});
});

describe("parseBloc — label", () => {
	it("accepte texte et couleur", () => {
		expect(valide("label", "texte: Urgent\ncouleur: red")).toEqual({
			type: "label",
			texte: "Urgent",
			couleur: "red",
		});
		expect(valide("label", "texte: Simple")).toEqual({ type: "label", texte: "Simple" });
	});

	it("refuse un texte manquant ou vide", () => {
		expect(invalide("label", "couleur: red").message).toContain("texte");
		expect(invalide("label", 'texte: ""').message).toContain("texte");
	});

	it("refuse une couleur du mauvais type", () => {
		expect(invalide("label", "texte: A\ncouleur: [red]").message).toContain("couleur");
	});
});

describe("parseBloc — progress", () => {
	it("accepte une propriété", () => {
		expect(valide("progress", "propriete: avancement")).toEqual({
			type: "progress",
			propriete: "avancement",
		});
	});

	it("refuse une propriété manquante, vide ou du mauvais type", () => {
		expect(invalide("progress", "autre: x").message).toContain("propriete");
		expect(invalide("progress", 'propriete: ""').message).toContain("propriete");
		expect(invalide("progress", "propriete: [a]").message).toContain("propriete");
	});
});

describe("parseBloc — rating", () => {
	it("prend 5 par défaut quand max est absent", () => {
		expect(valide("rating", "propriete: note")).toEqual({
			type: "rating",
			propriete: "note",
			max: 5,
		});
	});

	it("respecte un max explicite", () => {
		expect(valide("rating", "propriete: note\nmax: 10")).toEqual({
			type: "rating",
			propriete: "note",
			max: 10,
		});
	});

	it("refuse un max non entier, nul, négatif ou d'un autre type", () => {
		for (const max of ["2.5", "0", "-3", "beaucoup", "[5]", "true", ".inf", "null"]) {
			const erreur = invalide("rating", `propriete: note\nmax: ${max}`);
			expect(erreur.message, `max: ${max}`).toContain("max");
		}
	});

	it("refuse une propriété manquante", () => {
		expect(invalide("rating", "max: 5").message).toContain("propriete");
	});

	it("plafonne max à 20", () => {
		expect(valide("rating", "propriete: note\nmax: 20")).toEqual({
			type: "rating",
			propriete: "note",
			max: 20,
		});
		for (const max of ["21", "1e308", "1000000"]) {
			const erreur = invalide("rating", `propriete: note\nmax: ${max}`);
			expect(erreur.message, `max: ${max}`).toContain("max");
			expect(erreur.message, `max: ${max}`).toContain("20");
		}
	});
});

describe("parseBloc — robustesse (jamais d'exception)", () => {
	it("renvoie une ErreurBloc pour un YAML cassé", () => {
		const erreur = invalide("button", "label: [pas fermé\nactions: {");
		expect(erreur.message.length).toBeGreaterThan(0);
		expect(erreur.details).toBeDefined();
	});

	it("renvoie une ErreurBloc pour une indentation invalide", () => {
		expect(invalide("card", "titre: a\n  image: b\n c: d").message.length).toBeGreaterThan(0);
	});

	it("renvoie une ErreurBloc pour un contenu vide ou blanc", () => {
		expect(invalide("card", "").message.length).toBeGreaterThan(0);
		expect(invalide("card", "   \n\n  ").message.length).toBeGreaterThan(0);
		expect(invalide("card", "# juste un commentaire").message.length).toBeGreaterThan(0);
	});

	it("renvoie une ErreurBloc quand la racine n'est pas un objet", () => {
		for (const yaml of ["juste un texte", "42", "true", "null", "- a\n- b", "[1, 2]", "~"]) {
			const erreur = invalide("card", yaml);
			expect(erreur.message.length, yaml).toBeGreaterThan(0);
		}
	});

	it("refuse les balises YAML dangereuses ou inconnues, en nommant la balise (pas une erreur de type incidente)", () => {
		// `label: x` est valide : seule la balise peut expliquer l'échec.
		const fonction = invalide("label", "texte: !!js/function 'function(){}'");
		expect(fonction.message).toContain("YAML");
		expect(fonction.details).toMatch(/tag/i);
		expect(fonction.details).toContain("js/function");
		const python = invalide("label", "texte: !!python/object/apply:os.system ['ls']");
		expect(python.message).toContain("YAML");
		expect(python.details).toMatch(/tag/i);
	});

	it("ne lève pas sur un alias YAML circulaire dans le type d'une action", () => {
		for (const circulaire of ["&a [*a]", "&a {k: *a}"]) {
			const yaml = `label: x\nactions:\n  - type: ${circulaire}\n    valeur: x`;
			expect(() => parseBloc("button", yaml), circulaire).not.toThrow();
			const erreur = invalide("button", yaml);
			expect(erreur.message, circulaire).toContain("1");
			expect(erreur.message, circulaire).toContain("type");
		}
	});

	it("ne sérialise jamais une valeur non textuelle dans le message (type d'action objet, liste, nombre…)", () => {
		for (const brut of ["[a, b]", "{k: v}", "42", "true", "null"]) {
			const erreur = invalide("button", `label: x\nactions:\n  - type: ${brut}\n    valeur: x`);
			expect(erreur.message, brut).not.toContain("{");
			expect(erreur.message, brut).not.toContain("[");
		}
	});

	it("refuse un contenu qui n'est pas du texte (invariant « ne lève jamais »)", () => {
		for (const invalideEntree of [undefined, null, 42, {}, ["a"], Symbol("s")]) {
			const resultat = parseBloc("card", invalideEntree as never);
			expect(resultat.ok).toBe(false);
		}
	});

	it("supporte un type de bloc inconnu non textuel sans lever", () => {
		const sansPrototype = Object.create(null) as never;
		expect(parseBloc(sansPrototype, "titre: a").ok).toBe(false);
		expect(parseBloc(Symbol("s") as never, "titre: a").ok).toBe(false);
	});

	it("supporte les clés piégées comme __proto__ ou constructor sans les prendre pour des champs", () => {
		expect(invalide("label", "__proto__: {texte: pirate}").message).toContain("texte");
		expect(invalide("label", "constructor: {texte: x}").message).toContain("texte");
		expect(valide("card", "__proto__: x\ntitre: ok")).toEqual({ type: "card", titre: "ok" });
	});

	it("ignore les champs inconnus", () => {
		expect(valide("label", "texte: A\ninconnu: 1")).toEqual({ type: "label", texte: "A" });
	});

	it("renvoie une ErreurBloc pour un type de bloc inconnu passé à l'exécution", () => {
		const resultat = parseBloc("inconnu" as never, "texte: A");
		expect(resultat.ok).toBe(false);
	});
});
