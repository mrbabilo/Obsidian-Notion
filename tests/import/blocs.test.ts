import { describe, expect, it } from "vitest";
import { blocsVersMarkdown, richTextVersMarkdown, type BlocArbre } from "../../src/import/blocs";

/*
 * Conversion du corps d'une page Notion (blocs → Markdown Obsidian), d'après la table
 * de correspondance de docs/audits/inventaire-blocs-notion.md : les blocs courants sont
 * convertis, un bloc inconnu devient un appelant visible — jamais du silence.
 */

const bloc = (type: string, donnees: Record<string, unknown> = {}, enfants: BlocArbre[] = []): BlocArbre => ({
	type,
	bloc: donnees,
	enfants,
});
const rt = (texte: string, plus: Record<string, unknown> = {}): Record<string, unknown> => ({
	plain_text: texte,
	...plus,
});

describe("richTextVersMarkdown", () => {
	it("concatène les segments simples", () => {
		expect(richTextVersMarkdown([rt("Salut "), rt("monde")])).toBe("Salut monde");
	});

	it("porte les annotations en Markdown (gras, italique, code, barré)", () => {
		expect(
			richTextVersMarkdown([
				rt("a", { annotations: { bold: true, italic: false, strikethrough: false, code: false } }),
				rt("b", { annotations: { bold: false, italic: true, strikethrough: false, code: false } }),
				rt("c", { annotations: { bold: false, italic: false, strikethrough: false, code: true } }),
				rt("d", { annotations: { bold: false, italic: false, strikethrough: true, code: false } }),
			]),
		).toBe("**a** *b* `c` ~~d~~");
	});

	it("un segment avec un lien devient un lien Markdown", () => {
		expect(richTextVersMarkdown([rt("site", { href: "https://a.fr" })])).toBe("[site](https://a.fr)");
	});

	it("une équation en ligne devient $…$", () => {
		expect(richTextVersMarkdown([{ type: "equation", equation: { expression: "x^2" }, plain_text: "x^2" }])).toBe("$x^2$");
	});

	it("une mention de page devient un wikilink via le résolveur, un texte sinon", () => {
		const mention = { type: "mention", mention: { type: "page", page: { id: "p1" } }, plain_text: "La fiche" };
		expect(richTextVersMarkdown([mention], { lienPage: () => "[[La fiche]]" })).toBe("[[La fiche]]");
		expect(richTextVersMarkdown([mention])).toBe("@La fiche");
	});

	it("une mention d'utilisateur devient @nom, une mention de date reste une date", () => {
		expect(
			richTextVersMarkdown([{ type: "mention", mention: { type: "user", user: { name: "Zoé" } }, plain_text: "@Zoé" }]),
		).toBe("@Zoé");
		expect(
			richTextVersMarkdown([
				{ type: "mention", mention: { type: "date", date: { start: "2026-01-05" } }, plain_text: "2026-01-05" },
			]),
		).toBe("2026-01-05");
	});

	it("rien sans tableau", () => {
		expect(richTextVersMarkdown(undefined)).toBe("");
	});
});

describe("blocsVersMarkdown — blocs de texte", () => {
	it("un paragraphe rend son texte, les blocs sont séparés par une ligne vide", () => {
		expect(blocsVersMarkdown([bloc("paragraph", { rich_text: [rt("Un")] }), bloc("paragraph", { rich_text: [rt("Deux")] })])).toBe(
			"Un\n\nDeux",
		);
	});

	it("les titres deviennent des titres Markdown de 1 à 3", () => {
		const r = blocsVersMarkdown([
			bloc("heading_1", { rich_text: [rt("Partie")] }),
			bloc("heading_2", { rich_text: [rt("Section")] }),
			bloc("heading_3", { rich_text: [rt("Sous-section")] }),
		]);
		expect(r).toBe("# Partie\n\n## Section\n\n### Sous-section");
	});

	it("une citation préfixe son texte et ses enfants", () => {
		const r = blocsVersMarkdown([
			bloc("quote", { rich_text: [rt("Cité")] }, [bloc("paragraph", { rich_text: [rt("suite")] })]),
		]);
		expect(r).toBe("> Cité\n> suite");
	});
});

describe("blocsVersMarkdown — listes", () => {
	it("une liste à puces : tiret, enfants indentés, pas de lignes vides entre items", () => {
		const r = blocsVersMarkdown([
			bloc("bulleted_list_item", { rich_text: [rt("papa")] }, [
				bloc("bulleted_list_item", { rich_text: [rt("fils")] }),
			]),
			bloc("bulleted_list_item", { rich_text: [rt("deuxième")] }),
		]);
		expect(r).toBe("- papa\n  - fils\n- deuxième");
	});

	it("une liste numérotée compte ses items et indente ses enfants", () => {
		const r = blocsVersMarkdown([
			bloc("numbered_list_item", { rich_text: [rt("un")] }, [
				bloc("numbered_list_item", { rich_text: [rt("un-")] }),
			]),
			bloc("numbered_list_item", { rich_text: [rt("deux")] }),
		]);
		expect(r).toBe("1. un\n   1. un-\n2. deux");
	});

	it("des tâches cochées et décochées", () => {
		const r = blocsVersMarkdown([
			bloc("to_do", { rich_text: [rt("faite")], checked: true }),
			bloc("to_do", { rich_text: [rt("à faire")], checked: false }),
		]);
		expect(r).toBe("- [x] faite\n- [ ] à faire");
	});

	it("un menu dépliant devient une liste avec enfants indentés", () => {
		const r = blocsVersMarkdown([
			bloc("toggle", { rich_text: [rt("déplier")] }, [bloc("paragraph", { rich_text: [rt("contenu")] })]),
		]);
		expect(r).toBe("- déplier\n  contenu");
	});
});

describe("blocsVersMarkdown — encadrés et code", () => {
	it("un encadré devient un callout Obsidian avec son emoji", () => {
		const r = blocsVersMarkdown([
			bloc(
				"callout",
				{ rich_text: [rt("À retenir")], icon: { type: "emoji", emoji: "💡" } },
				[bloc("paragraph", { rich_text: [rt("détail")] })],
			),
		]);
		expect(r).toBe("> [!note] 💡\n> À retenir\n> détail");
	});

	it("un bloc de code devient une fence avec son langage", () => {
		const r = blocsVersMarkdown([
			bloc("code", { rich_text: [rt("const a = 1;\nconst b = 2;")], language: "javascript" }),
		]);
		expect(r).toBe("```javascript\nconst a = 1;\nconst b = 2;\n```");
	});

	it("un séparateur devient ---", () => {
		expect(blocsVersMarkdown([bloc("divider")])).toBe("---");
	});
});

describe("blocsVersMarkdown — médias et liens", () => {
	it("une image externe devient un embed Markdown", () => {
		const r = blocsVersMarkdown([
			bloc("image", { image: { type: "external", external: { url: "https://a.fr/img.png" } }, caption: [rt("légende")] }),
		]);
		expect(r).toBe("![légende](https://a.fr/img.png)");
	});

	it("une image hébergée par Notion garde son URL (le rapport note l'expiration)", () => {
		const r = blocsVersMarkdown([
			bloc("image", { image: { type: "file", file: { url: "https://prod-files…/x.png" } }, caption: [] }),
		]);
		expect(r).toBe("[](https://prod-files…/x.png)");
	});

	it("video, file, pdf deviennent des liens", () => {
		const r = blocsVersMarkdown([
			bloc("pdf", { pdf: { type: "external", external: { url: "https://a.fr/doc.pdf" } }, caption: [] }),
		]);
		expect(r).toBe("[doc.pdf](https://a.fr/doc.pdf)");
	});

	it("link_to_page : wikilink via le résolveur, appelant visible sinon", () => {
		const avec = blocsVersMarkdown([bloc("link_to_page", { link_to_page: { type: "page_id", page_id: "p1" } })], {
			lienPage: () => "[[Autre note]]",
		});
		expect(avec).toBe("[[Autre note]]");
		const sans = blocsVersMarkdown([bloc("link_to_page", { link_to_page: { type: "page_id", page_id: "p9" } })]);
		expect(sans).toContain("non importée");
		expect(sans).toContain("p9");
	});

	it("une sous-page devient un wikilink vers son titre (contenu non importé ici)", () => {
		expect(blocsVersMarkdown([bloc("child_page", { child_page: { title: "Chapitre 2" } })])).toBe("[[Chapitre 2]]");
	});

	it("une base imbriquée : référence via le résolveur, appelant visible sinon", () => {
		const avec = blocsVersMarkdown([bloc("child_database", { child_database: { title: "Exercices" } })], {
			lienBase: () => "![[Exercices.base]]",
		});
		expect(avec).toBe("![[Exercices.base]]");
		const sans = blocsVersMarkdown([bloc("child_database", { child_database: { title: "Exercices" } })]);
		expect(sans).toContain("Exercices");
		expect(sans).toContain("base");
	});

	it("bookmark et embed deviennent des liens", () => {
		expect(
			blocsVersMarkdown([bloc("bookmark", { bookmark: { url: "https://a.fr" }, caption: [rt("à lire")] })]),
		).toBe("[à lire](https://a.fr)");
		expect(
			blocsVersMarkdown([bloc("embed", { embed: { url: "https://a.fr" }, caption: [] })]),
		).toBe("[https://a.fr](https://a.fr)");
	});
});

describe("blocsVersMarkdown — tableaux, formules, cas spéciaux", () => {
	it("un tableau simple devient un tableau Markdown avec en-tête", () => {
		const r = blocsVersMarkdown([
			bloc(
				"table",
				{ table_width: 2, has_column_header: true, has_row_header: false },
				[
					bloc("table_row", { cells: [[rt("Note")], [rt("Moyenne")]] }),
					bloc("table_row", { cells: [[rt("DS 1")], [rt("15")]] }),
				],
			),
		]);
		expect(r).toBe("| Note | Moyenne |\n| --- | --- |\n| DS 1 | 15 |");
	});

	it("une équation pleine ligne devient $$…$$", () => {
		expect(blocsVersMarkdown([bloc("equation", { expression: "E = mc^2" })])).toBe("$$\nE = mc^2\n$$");
	});

	it("un bloc table_of_contents devient une fence ```toc", () => {
		expect(blocsVersMarkdown([bloc("table_of_contents", {})])).toBe("```toc\n```");
	});

	it("un bloc synchronisé sans source partagée : appelant visible", () => {
		const r = blocsVersMarkdown([bloc("synced_block", { synced_from: { block_id: "x" } })]);
		expect(r).toContain("non partagée");
	});

	it("un bloc synchronisé partagé rend ses enfants", () => {
		const r = blocsVersMarkdown([
			bloc("synced_block", { synced_from: null }, [bloc("paragraph", { rich_text: [rt("original")] })]),
		]);
		expect(r).toBe("original");
	});

	it("colonnes : les colonnes sont empilées (conversion documentée)", () => {
		const r = blocsVersMarkdown([
			bloc("column_list", {}, [
				bloc("column", {}, [bloc("paragraph", { rich_text: [rt("gauche")] })]),
				bloc("column", {}, [bloc("paragraph", { rich_text: [rt("droite")] })]),
			]),
		]);
		expect(r).toBe("gauche\n\ndroite");
	});

	it("breadcrumb et template : omis", () => {
		expect(blocsVersMarkdown([bloc("breadcrumb", {}), bloc("template", {})]).trim()).toBe("");
	});

	it("un type inconnu devient un appelant qui nomme le type", () => {
		const r = blocsVersMarkdown([bloc("meeting_notes", { meeting_notes: {} })]);
		expect(r).toContain("meeting_notes");
		expect(r).toContain("non converti");
	});

	it("aucun bloc → chaîne vide", () => {
		expect(blocsVersMarkdown([])).toBe("");
	});
});
