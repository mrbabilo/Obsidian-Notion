import { describe, expect, it } from "vitest";
import { parseBloc } from "../../src/blocs/registre";
import { TYPES_BLOC } from "../../src/blocs/types";
import { t } from "../../src/i18n";
import { construireCatalogue, MARQUEUR_CURSEUR, resoudreModele } from "../../src/slash/catalogue";
import { filtrerItems, normaliser } from "../../src/slash/filtre";
import type { ItemCatalogue } from "../../src/slash/types";

const GROUPES = ["Titres", "Listes", "Blocs stylés", "Médias", "Divers"];
const catalogue = construireCatalogue();
const parId = (id: string): ItemCatalogue => {
	const item = catalogue.find((i) => i.id === id);
	if (!item) throw new Error(`item absent : ${id}`);
	return item;
};

/** Vrai si aucune ligne non vide n'est directement suivie d'un soulignement de titre setext (`---`, `===`). */
function pasDeTitreSetext(doc: string): boolean {
	const lignes = doc.split("\n");
	return !lignes.some((ligne, i) => ligne.trim() !== "" && /^ {0,3}(?:-+|=+)[ \t]*$/.test(lignes[i + 1] ?? ""));
}

/** Vrai si toutes les fences d'un document sont bien formées : ouvertes en début de ligne, fermées seules sur leur ligne. */
function fencesBienFormees(doc: string): boolean {
	let ouverte = false;
	for (const ligne of doc.split("\n")) {
		const i = ligne.indexOf("```");
		if (i === -1) continue;
		if (i !== 0) return false; // des backticks au milieu d'une ligne de texte
		if (ouverte && ligne !== "```") return false; // une fermeture suivie de texte rouvre un bloc de code
		ouverte = !ouverte;
	}
	return !ouverte;
}

describe("construireCatalogue — structure", () => {
	it("a des ids uniques et non vides", () => {
		const ids = catalogue.map((i) => i.id);
		expect(ids.every((id) => id !== "")).toBe(true);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("donne au moins un mot-clé non vide à chaque item", () => {
		for (const item of catalogue) {
			expect(item.motsCles.length, item.id).toBeGreaterThanOrEqual(1);
			expect(item.motsCles.every((m) => m.trim() !== ""), item.id).toBe(true);
		}
	});

	it("n'a aucun mot-clé en double dans un item, une fois normalisé (le filtre ignore accents et casse)", () => {
		const doublons: string[] = [];
		for (const item of catalogue) {
			const normalises = item.motsCles.map((mot) => normaliser(mot));
			for (const [i, mot] of normalises.entries()) {
				if (normalises.indexOf(mot) !== i) doublons.push(`${item.id} : « ${item.motsCles[i]} »`);
			}
		}
		expect(doublons).toEqual([]);
	});

	it("contient les blocs natifs attendus", () => {
		const ids = catalogue.map((i) => i.id);
		for (const id of [
			"texte",
			"h1",
			"h2",
			"h3",
			"puces",
			"numerotee",
			"todo",
			"citation",
			"callout",
			"toggle",
			"divider",
			"tableau",
			"code",
			"image",
			"lien",
		]) {
			expect(ids, id).toContain(id);
		}
	});

	it("contient les blocs stylés (cinq blocs + table des matières de la tâche 12)", () => {
		const ids = catalogue.map((i) => i.id);
		for (const type of TYPES_BLOC) expect(ids).toContain(type);
		expect(ids).toContain("toc");
		for (const id of [...TYPES_BLOC, "toc"]) expect(parId(id).groupe).toBe("Blocs stylés");
	});

	it("range les items dans les cinq groupes, chacun d'un seul tenant, dans l'ordre du menu", () => {
		const ordre: string[] = [];
		for (const item of catalogue) {
			expect(GROUPES, item.id).toContain(item.groupe);
			if (ordre[ordre.length - 1] !== item.groupe) ordre.push(item.groupe);
		}
		expect(ordre).toEqual(GROUPES);
	});

	it("contient l'entrée Couleur, dont le modèle pose le gabarit du marqueur (curseur sur la clé)", () => {
		const couleur = parId("couleur");
		expect(couleur.modele).toContain("%%couleur: ");
		expect(couleur.modele).toContain(MARQUEUR_CURSEUR);
		expect(resoudreModele(couleur.modele).texte).toContain("%%couleur: %%");
	});

	it("n'a pas de type de bloc courant en double", () => {
		const types = catalogue.map((i) => i.type).filter((type) => type !== null);
		expect(new Set(types).size).toBe(types.length);
	});

	it("renvoie un catalogue neuf à chaque appel (aucune mutation partagée)", () => {
		const a = construireCatalogue();
		const b = construireCatalogue();
		expect(a).not.toBe(b);
		expect(a[0]).not.toBe(b[0]);
		expect(a).toEqual(b);
	});
});

describe("construireCatalogue — libellés (interface en français, via i18n)", () => {
	it("n'a aucun libellé qui soit une clé i18n non résolue", () => {
		for (const item of catalogue) {
			expect(item.label, item.id).not.toBe("");
			expect(item.label, item.id).not.toMatch(/^slash\./);
			expect(item.groupe, item.id).not.toMatch(/^slash\./);
			if (item.categorieTransformer !== undefined) expect(item.categorieTransformer).not.toMatch(/^slash\./);
		}
	});

	it("libellés français attendus", () => {
		expect(parId("h1").label).toBe("Titre 1");
		expect(parId("puces").label).toBe("Liste à puces");
		expect(parId("todo").label).toBe("Liste de tâches");
		expect(parId("callout").label).toBe("Encadré");
		expect(parId("toggle").label).toBe("Menu dépliant");
		expect(parId("label").label).toBe("Étiquette");
		expect(parId("toc").label).toBe("Table des matières");
	});

	it("les clés de groupe et de catégorie existent dans i18n", () => {
		for (const cle of [
			"slash.groupe.titres",
			"slash.groupe.listes",
			"slash.groupe.blocsStyles",
			"slash.groupe.medias",
			"slash.groupe.divers",
			"slash.categorie.transformer",
		]) {
			expect(t(cle), cle).not.toBe(cle);
		}
	});
});

describe("construireCatalogue — mots-clés et filtrage (avec filtre.ts)", () => {
	const premier = (saisie: string): string | undefined => filtrerItems(catalogue, saisie).visibles[0]?.id;

	it("« eti » trouve l'étiquette, sans accents", () => {
		expect(premier("eti")).toBe("label");
		expect(premier("étiq")).toBe("label");
	});

	it("mots-clés français et anglais usuels", () => {
		expect(premier("h1")).toBe("h1");
		expect(premier("h2")).toBe("h2");
		expect(filtrerItems(catalogue, "titre").visibles.map((i) => i.id)).toEqual(expect.arrayContaining(["h1", "h2", "h3"]));
		expect(filtrerItems(catalogue, "todo").visibles.map((i) => i.id)).toContain("todo");
		expect(filtrerItems(catalogue, "tache").visibles.map((i) => i.id)).toContain("todo");
		expect(filtrerItems(catalogue, "bullet").visibles.map((i) => i.id)).toContain("puces");
		expect(filtrerItems(catalogue, "quote").visibles.map((i) => i.id)).toContain("citation");
		expect(filtrerItems(catalogue, "callout").visibles.map((i) => i.id)).toContain("callout");
		expect(filtrerItems(catalogue, "table").visibles.map((i) => i.id)).toContain("tableau");
		expect(filtrerItems(catalogue, "sommaire").visibles.map((i) => i.id)).toContain("toc");
		expect(filtrerItems(catalogue, "star").visibles.map((i) => i.id)).toContain("rating");
		// Une seule forme par mot, toujours accentuée : le filtre la compare sans accents.
		expect(premier("etoiles")).toBe("rating");
		expect(premier("étoile")).toBe("rating");
		expect(premier("separateur")).toBe("divider");
		expect(premier("encadre")).toBe("callout");
	});
});

describe("construireCatalogue — raccourcis, transformation, type courant", () => {
	it("affiche le raccourci markdown des blocs natifs courants", () => {
		expect(parId("h1").raccourciMarkdown).toBe("#");
		expect(parId("h2").raccourciMarkdown).toBe("##");
		expect(parId("h3").raccourciMarkdown).toBe("###");
		expect(parId("puces").raccourciMarkdown).toBe("-");
		expect(parId("numerotee").raccourciMarkdown).toBe("1.");
		expect(parId("todo").raccourciMarkdown).toBe("[]");
		expect(parId("citation").raccourciMarkdown).toBe(">");
		expect(parId("divider").raccourciMarkdown).toBe("---");
		expect(parId("code").raccourciMarkdown).toBe("```");
	});

	it("les items transformables portent un type, un préfixe de ligne et la catégorie « Transformer en »", () => {
		const attendus: Record<string, [string, string]> = {
			texte: ["paragraphe", ""],
			h1: ["titre1", "# "],
			h2: ["titre2", "## "],
			h3: ["titre3", "### "],
			puces: ["puces", "- "],
			numerotee: ["numerotee", "1. "],
			todo: ["todo", "- [ ] "],
			citation: ["citation", "> "],
			callout: ["callout", "> [!note] "],
			toggle: ["toggle", "> [!note]- "],
		};
		for (const [id, [type, prefixe]] of Object.entries(attendus)) {
			const item = parId(id);
			expect(item.type, id).toBe(type);
			expect(item.prefixeLigne, id).toBe(prefixe);
			expect(item.categorieTransformer, id).toBe("Transformer en");
		}
	});

	it("les items d'insertion seule n'ont ni type ni préfixe de transformation", () => {
		for (const id of ["divider", "tableau", "code", "image", "lien", "button", "card", "label", "progress", "rating", "toc"]) {
			const item = parId(id);
			expect(item.type, id).toBeNull();
			expect(item.prefixeLigne, id).toBeUndefined();
			expect(item.categorieTransformer, id).toBeUndefined();
		}
	});
});

describe("modèles d'insertion", () => {
	it("chaque modèle contient exactement un marqueur de curseur", () => {
		for (const item of catalogue) {
			const occurrences = item.modele.split(MARQUEUR_CURSEUR).length - 1;
			expect(occurrences, item.id).toBe(1);
		}
	});

	it("resoudreModele retire le marqueur et donne la position du curseur", () => {
		expect(resoudreModele("# $0")).toEqual({ texte: "# ", curseur: 2 });
		expect(resoudreModele("a$0b\nc")).toEqual({ texte: "ab\nc", curseur: 1 });
		expect(resoudreModele("sans marqueur")).toEqual({ texte: "sans marqueur", curseur: 13 });
		// Seul le premier marqueur compte.
		expect(resoudreModele("$0 et $0")).toEqual({ texte: " et $0", curseur: 0 });
	});

	it("les modèles natifs sont du markdown attendu", () => {
		expect(parId("h2").modele).toBe("## $0");
		expect(parId("puces").modele).toBe("- $0");
		expect(parId("numerotee").modele).toBe("1. $0");
		expect(parId("todo").modele).toBe("- [ ] $0");
		expect(parId("citation").modele).toBe("> $0");
		expect(parId("image").modele).toBe("![[$0]]");
		expect(parId("lien").modele).toBe("[[$0]]");
		expect(parId("callout").modele).toBe("\n> [!note]\n> $0\n");
		expect(parId("toggle").modele).toBe("\n> [!note]- $0\n> \n");
	});

	it("le modèle du séparateur est entouré de lignes vides : inséré juste après une ligne de texte, il reste un séparateur (jamais un soulignement de titre setext)", () => {
		const { texte, curseur } = resoudreModele(parId("divider").modele);
		expect(parId("divider").modele).toBe("\n\n---\n\n$0");
		expect(texte).toBe("\n\n---\n\n");
		// Insertions naïves (le modèle remplace la saisie `/xxx`) : après du texte, au début d'une ligne de texte, au milieu.
		for (const doc of [`Une ligne de texte ${texte}la suite`, `${texte}la suite`, "Une ligne de texte" + texte]) {
			expect(pasDeTitreSetext(doc), doc).toBe(true);
			expect(doc.split("\n")).toContain("---");
		}
		// Le curseur se retrouve sur une ligne neuve, sous le séparateur.
		expect(curseur).toBe(texte.length);
	});

	it("les modèles de bloc (plusieurs lignes) commencent et finissent par un saut de ligne : jamais collés au texte de la ligne", () => {
		const attendus: Record<string, [string, string]> = {
			callout: ["\n", "\n"],
			toggle: ["\n", "\n"],
			button: ["\n", "\n"],
			card: ["\n", "\n"],
			label: ["\n", "\n"],
			progress: ["\n", "\n"],
			rating: ["\n", "\n"],
			toc: ["\n", "\n"],
			code: ["\n", "\n"],
			divider: ["\n\n", "\n\n"],
			tableau: ["\n\n", "\n\n"],
		};
		for (const item of catalogue) {
			const multiLignes = item.modele.includes("\n");
			expect(attendus[item.id] !== undefined, item.id).toBe(multiLignes);
			if (!multiLignes) continue;
			const { texte } = resoudreModele(item.modele);
			expect(texte.startsWith(attendus[item.id]![0]), item.id).toBe(true);
			expect(texte.endsWith(attendus[item.id]![1]), item.id).toBe(true);
		}
	});

	it("une fence insérée au milieu d'un texte s'ouvre en début de ligne et se ferme sur sa propre ligne", () => {
		for (const item of catalogue) {
			if (!item.modele.includes("```")) continue;
			const { texte } = resoudreModele(item.modele);
			for (const doc of [`Du texte ${texte}la suite`, `${texte}la suite`, "Du texte " + texte, texte]) {
				expect(fencesBienFormees(doc), `${item.id} : ${JSON.stringify(doc)}`).toBe(true);
			}
		}
	});

	it("un tableau inséré au milieu d'un texte est séparé du texte voisin par une ligne vide (sinon il l'avale comme une ligne)", () => {
		const { texte } = resoudreModele(parId("tableau").modele);
		for (const doc of [`Du texte ${texte}la suite`, `${texte}la suite`, "Du texte " + texte, "Du texte\n" + texte + "\nla suite"]) {
			const lignes = doc.split("\n");
			const rangees = lignes.flatMap((l, i) => (l.startsWith("|") ? [i] : []));
			expect(rangees.length, doc).toBe(3);
			// Rien d'autre que des lignes vides entre le texte et le tableau.
			for (const i of rangees) {
				for (const j of [i - 1, i + 1]) {
					if (j < 0 || j >= lignes.length || rangees.includes(j)) continue;
					expect(lignes[j], `${doc} : ligne ${j}`).toBe("");
				}
			}
		}
	});

	it("chaque bloc stylé est une fence de son langage, avec des champs par défaut VALIDES pour parseBloc", () => {
		for (const type of TYPES_BLOC) {
			const { texte } = resoudreModele(parId(type).modele);
			const lignes = texte.split("\n");
			// Le modèle est encadré de sauts de ligne : la fence occupe les lignes 1 à n−2.
			expect(lignes[0], type).toBe("");
			expect(lignes[1], type).toBe("```" + type);
			expect(lignes[lignes.length - 2], type).toBe("```");
			expect(lignes[lignes.length - 1], type).toBe("");
			const resultat = parseBloc(type, lignes.slice(2, -2).join("\n"));
			expect(resultat.ok, `${type} : ${JSON.stringify(resultat)}`).toBe(true);
		}
	});

	it("le bloc table des matières est une fence ```toc (le contenu sera défini par la tâche 12)", () => {
		const { texte } = resoudreModele(parId("toc").modele);
		expect(texte.startsWith("\n```toc\n")).toBe(true);
		expect(texte.endsWith("```\n")).toBe(true);
	});

	it("le code et le tableau laissent le curseur au bon endroit", () => {
		const code = resoudreModele(parId("code").modele);
		expect(code.texte).toBe("\n```\n\n```\n");
		expect(code.curseur).toBe(4);
		expect(resoudreModele(parId("tableau").modele).texte).toContain("| --- |");
	});
});
