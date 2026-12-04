import { describe, expect, it } from "vitest";
import { detecterFences } from "../../src/blocs/fences";
import { TYPES_BLOC } from "../../src/blocs/types";

describe("detecterFences — cas de base", () => {
	it("trouve les cinq langages de blocs, avec positions absolues et lignes (0-based)", () => {
		const fences = [
			"```button\nlabel: Go\n```",
			"```card\ntitle: T\n```",
			"```label\ntext: L\n```",
			"```progress\nproperty: p\n```",
			"```rating\nproperty: r\n```",
		];
		const doc = `# Titre\n\n${fences.join("\n\ntexte\n\n")}\n`;
		const trouves = detecterFences(doc, TYPES_BLOC);
		expect(trouves.map((f) => f.langage)).toEqual(["button", "card", "label", "progress", "rating"]);
		trouves.forEach((f, i) => {
			expect(doc.slice(f.de, f.a)).toBe(fences[i]);
			expect(f.fermee).toBe(true);
			expect(f.ligneFin - f.ligneDebut).toBe(2);
		});
		expect(trouves[0]?.ligneDebut).toBe(2);
		expect(trouves[0]?.contenu).toBe("label: Go");
	});

	it("ignore les langages non demandés (code ordinaire, fence sans langage)", () => {
		const doc = "```js\nconst a = 1;\n```\n\n```\nnu\n```\n\n```button\nlabel: x\n```\n";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]?.langage).toBe("button");
	});

	it("ne trouve rien sans langage demandé, dans un document vide ou sans fence", () => {
		expect(detecterFences("```button\nlabel: x\n```", [])).toEqual([]);
		expect(detecterFences("", TYPES_BLOC)).toEqual([]);
		expect(detecterFences("juste du texte\n\nsans fence", TYPES_BLOC)).toEqual([]);
		expect(detecterFences("\n\n\n", TYPES_BLOC)).toEqual([]);
	});

	it("garde un contenu vide (fence sans ligne) et des lignes vides internes", () => {
		const vide = detecterFences("```label\n```", ["label"]);
		expect(vide[0]).toMatchObject({ contenu: "", fermee: true, ligneDebut: 0, ligneFin: 1 });
		const blanc = detecterFences("```card\na: 1\n\nb: 2\n```", ["card"]);
		expect(blanc[0]?.contenu).toBe("a: 1\n\nb: 2");
	});

	it("utilise les cinq types de bloc par défaut quand aucun langage n'est passé", () => {
		const doc = "```rating\nproperty: r\n```\n\n```js\nx\n```";
		expect(detecterFences(doc).map((f) => f.langage)).toEqual(["rating"]);
	});
});

describe("detecterFences — langage et marqueurs", () => {
	it("tolère la casse et les espaces autour du langage (langage renvoyé en minuscules)", () => {
		const doc = "```Button\na: 1\n```\n\n``` button\nb: 2\n```\n\n```  CARD  \nc: 3\n```\n";
		const trouves = detecterFences(doc, TYPES_BLOC);
		expect(trouves.map((f) => f.langage)).toEqual(["button", "button", "card"]);
		expect(trouves.map((f) => f.contenu)).toEqual(["a: 1", "b: 2", "c: 3"]);
	});

	it("n'est pas dupe d'une info-string qui ne commence pas par le langage", () => {
		expect(detecterFences("```buttons\nx\n```", ["button"])).toEqual([]);
		expect(detecterFences("```xbutton\nx\n```", ["button"])).toEqual([]);
		// Le langage est le premier mot : le reste de l'info-string est ignoré.
		expect(detecterFences("```button title=\"a\"\nx\n```", ["button"])).toHaveLength(1);
	});

	it("reconnaît les fences ~~~ et ne les ferme que par ~~~", () => {
		const doc = "~~~button\nlabel: x\n```\nreste\n~~~\n";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]).toMatchObject({ contenu: "label: x\n```\nreste", fermee: true });
		expect(doc.slice(trouves[0]?.de, trouves[0]?.a)).toBe("~~~button\nlabel: x\n```\nreste\n~~~");
	});

	it("une fence ``` ne se ferme pas par ~~~ (et inversement)", () => {
		const trouves = detecterFences("```button\nx\n~~~\ny\n```", ["button"]);
		expect(trouves[0]?.contenu).toBe("x\n~~~\ny");
	});

	it("ne prend pas du code en ligne ```button``` pour une fence", () => {
		expect(detecterFences("voici ```button``` en ligne", ["button"])).toEqual([]);
		expect(detecterFences("```button```", ["button"])).toEqual([]);
	});

	it("accepte des espaces après la fence de fermeture", () => {
		const trouves = detecterFences("```button\nx\n```   \n", ["button"]);
		expect(trouves[0]?.fermee).toBe(true);
	});

	it("une fence de fermeture avec une info-string ne ferme pas", () => {
		const trouves = detecterFences("```button\nx\n```js\ny\n```", ["button"]);
		expect(trouves[0]?.contenu).toBe("x\n```js\ny");
	});
});

describe("detecterFences — langage aligné sur Obsidian", () => {
	// Obsidian lit le langage avec « blancs, puis [\\w/+#-]*, puis tout sauf un backtick » : le mot
	// s'arrête au premier caractère hors de cette classe, le reste de la ligne est ignoré.
	it("le langage s'arrête au premier caractère hors [\\w/+#-] (accolade, virgule, deux-points)", () => {
		for (const ouverture of ["```button{x}", "```button {x}", "```button,x", "```button:", "```button.x", "```button;a=b"]) {
			const trouves = detecterFences(`${ouverture}\nlabel: x\n\`\`\``, ["button"]);
			expect(trouves, ouverture).toHaveLength(1);
			expect(trouves[0]?.langage, ouverture).toBe("button");
		}
	});

	it("un caractère de langage valide mais différent n'est pas le langage demandé", () => {
		expect(detecterFences("```button-2\nx\n```", ["button"])).toEqual([]);
		expect(detecterFences("```button/x\nx\n```", ["button"])).toEqual([]);
		expect(detecterFences("```button#a\nx\n```", ["button"])).toEqual([]);
		expect(detecterFences("```{button}\nx\n```", ["button"])).toEqual([]);
	});

	it("une fence ~~~ dont l'info-string contient un backtick reste une fence (elle avale son contenu) mais n'est pas rendue", () => {
		// CommonMark l'accepte ; l'expression d'Obsidian refuse tout backtick après le langage : langage vide.
		const doc = "~~~button `x`\nlabel: a\n~~~\n\n```button\nlabel: b\n```\n";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]?.contenu).toBe("label: b");
		// Sans backtick, la même fence ~~~ est détectée.
		expect(detecterFences("~~~button x\nlabel: a\n~~~", ["button"])).toHaveLength(1);
	});

	it("renvoie le langage normalisé, tel qu'écrit, et si la casse permet le rendu natif", () => {
		const doc = "```button\na: 1\n```\n\n```Button\nb: 2\n```\n\n``` CARD\nc: 3\n```\n";
		const trouves = detecterFences(doc, TYPES_BLOC);
		expect(trouves.map((f) => f.langage)).toEqual(["button", "button", "card"]);
		expect(trouves.map((f) => f.langageBrut)).toEqual(["button", "Button", "CARD"]);
		// Obsidian compare le langage avec la casse exacte (```Button n'est pas rendu).
		expect(trouves.map((f) => f.casseExacte)).toEqual([true, false, false]);
	});
});

describe("detecterFences — fence non fermée", () => {
	it("va jusqu'à la fin du document avec fermee: false", () => {
		const doc = "texte\n\n```button\nlabel: x\nurl: y";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]).toMatchObject({
			fermee: false,
			de: 7,
			a: doc.length,
			ligneDebut: 2,
			ligneFin: 4,
			contenu: "label: x\nurl: y",
		});
	});

	it("gère un saut de ligne final et une fence qui vient d'être ouverte", () => {
		const nonFermee = detecterFences("```button\nlabel: x\n", ["button"]);
		// `a` = fin de la dernière ligne (hors saut de ligne), pas la fin du document.
		expect(nonFermee[0]).toMatchObject({ fermee: false, contenu: "label: x", a: 18, ligneFin: 1 });
		const seule = detecterFences("```button", ["button"]);
		expect(seule[0]).toMatchObject({ fermee: false, contenu: "", de: 0, a: 9, ligneDebut: 0, ligneFin: 0 });
	});

	it("une fence non fermée avale les fences suivantes (comme CommonMark)", () => {
		const trouves = detecterFences("```button\na\n```card\nb\n", ["button", "card"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]?.langage).toBe("button");
	});
});

describe("detecterFences — blocs adjacents et imbriqués", () => {
	it("deux blocs adjacents sont rendus dans l'ordre, sans chevauchement", () => {
		const doc = "```button\na: 1\n```\n```card\nb: 2\n```\n```label\nc: 3\n```";
		const trouves = detecterFences(doc, TYPES_BLOC);
		expect(trouves.map((f) => f.langage)).toEqual(["button", "card", "label"]);
		for (let i = 1; i < trouves.length; i++) {
			const avant = trouves[i - 1];
			const apres = trouves[i];
			expect(avant && apres && avant.a < apres.de).toBe(true);
			expect(avant && apres && avant.ligneFin < apres.ligneDebut).toBe(true);
		}
		expect(trouves[1]).toMatchObject({ ligneDebut: 3, ligneFin: 5 });
	});

	it("deux blocs séparés par une seule ligne sans saut final", () => {
		const doc = "```rating\nproperty: r\n```\n\n```rating\nproperty: s\n```";
		const trouves = detecterFences(doc, ["rating"]);
		expect(trouves).toHaveLength(2);
		expect(doc.slice(trouves[1]?.de)).toBe("```rating\nproperty: s\n```");
	});

	it("une fence de 4 backticks contient une fence de 3 sans la fermer", () => {
		const doc = "````button\n```\nx\n```\n````\n\n```card\ny: 1\n```";
		const trouves = detecterFences(doc, TYPES_BLOC);
		expect(trouves.map((f) => f.langage)).toEqual(["button", "card"]);
		expect(trouves[0]?.contenu).toBe("```\nx\n```");
		expect(trouves[0]?.fermee).toBe(true);
	});

	it("une fence plus longue ne se ferme pas par une fence plus courte", () => {
		const trouves = detecterFences("````button\nx\n```\ny\n````", ["button"]);
		expect(trouves[0]?.contenu).toBe("x\n```\ny");
	});

	it("un bloc demandé dans un bloc non demandé n'est pas détecté", () => {
		const doc = "````md\n```button\nlabel: x\n```\n````\n";
		expect(detecterFences(doc, TYPES_BLOC)).toEqual([]);
	});

	it("un bloc non demandé après un bloc demandé ne perturbe pas la suite", () => {
		const doc = "```js\n```button\n```\n\n```button\nlabel: x\n```\n";
		// ```button dans le bloc js : ligne de contenu (info-string) — le premier ``` ferme js.
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]?.contenu).toBe("label: x");
	});
});

describe("detecterFences — conteneurs (callout, citation, liste)", () => {
	it("détecte une fence dans un callout et retire les > du contenu", () => {
		const doc = "> [!note] Titre\n> ```button\n> label: Go\n> url: x\n> ```\n\nsuite";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]).toMatchObject({
			contenu: "label: Go\nurl: x",
			fermee: true,
			ligneDebut: 1,
			ligneFin: 4,
		});
		expect(doc.slice(trouves[0]?.de, trouves[0]?.a)).toBe("> ```button\n> label: Go\n> url: x\n> ```");
	});

	it("tolère `>` sans espace et les citations imbriquées", () => {
		const trouves = detecterFences(">```card\n>title: T\n>```", ["card"]);
		expect(trouves[0]?.contenu).toBe("title: T");
		const imbrique = detecterFences("> > ```card\n> > title: T\n> > ```", ["card"]);
		expect(imbrique[0]?.contenu).toBe("title: T");
	});

	it("une fence de callout non fermée s'arrête avec le callout", () => {
		const doc = "> ```button\n> label: x\n\nHors callout\n```";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]).toMatchObject({ fermee: false, contenu: "label: x", ligneFin: 1 });
		expect(doc.slice(trouves[0]?.de, trouves[0]?.a)).toBe("> ```button\n> label: x");
	});

	it("détecte une fence dans une liste indentée et retire l'indentation du contenu", () => {
		const doc = "- élément\n  ```rating\n  property: note\n    max: 5\n  ```\n- suite";
		const trouves = detecterFences(doc, ["rating"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]).toMatchObject({
			contenu: "property: note\n  max: 5",
			fermee: true,
			ligneDebut: 1,
			ligneFin: 4,
		});
	});

	it("détecte une fence ouverte sur la ligne du marqueur de liste", () => {
		const doc = "- ```button\n  label: Go\n  ```\n";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]).toMatchObject({ contenu: "label: Go", fermee: true, de: 0 });
		const numerotee = detecterFences("1. ```card\n   title: T\n   ```", ["card"]);
		expect(numerotee[0]?.contenu).toBe("title: T");
	});

	it("un marqueur de liste dans le contenu ne ferme pas la fence", () => {
		const doc = "```button\n- ```\nlabel: x\n```";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves[0]?.contenu).toBe("- ```\nlabel: x");
	});
});

describe("detecterFences — comportements épinglés", () => {
	it("une fermeture plus longue que l'ouverture ferme la fence", () => {
		const doc = "```button\nlabel: x\n`````\nsuite";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves[0]).toMatchObject({ fermee: true, contenu: "label: x", ligneFin: 2 });
		expect(doc.slice(trouves[0]?.de, trouves[0]?.a)).toBe("```button\nlabel: x\n`````");
	});

	it("une ligne `> ```` dans une fence de niveau 0 ne la ferme pas (autre niveau de citation)", () => {
		const doc = "```button\n> ```\nlabel: x\n```";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves[0]?.contenu).toBe("> ```\nlabel: x");
		expect(trouves[0]?.fermee).toBe(true);
	});

	it("une fence de callout n'est pas fermée par une fermeture de niveau 0 (la citation s'arrête avant)", () => {
		const doc = "> ```button\n> label: x\n```\nsuite";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves[0]).toMatchObject({ fermee: false, contenu: "label: x", ligneFin: 1 });
	});

	it("fence non fermée en CRLF : positions sans \\r final, ni saut de ligne final", () => {
		const doc = "```button\r\nlabel: x\r\n";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves[0]).toMatchObject({ fermee: false, de: 0, a: 19, ligneDebut: 0, ligneFin: 1, contenu: "label: x" });
		expect(doc.slice(0, trouves[0]?.a)).toBe("```button\r\nlabel: x");
		const sansFinDeLigne = "a\r\n```card\r\ntitre: T";
		const autre = detecterFences(sansFinDeLigne, ["card"]);
		expect(autre[0]).toMatchObject({ fermee: false, de: 3, a: sansFinDeLigne.length, ligneDebut: 1, ligneFin: 2 });
	});

	// Limite documentée : un bloc de code indenté de 4 espaces n'est pas distingué d'une fence.
	it("limite : une fence indentée de 4 espaces est détectée (Obsidian ne la rendrait pas)", () => {
		const doc = "    ```button\n    label: x\n    ```";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]).toMatchObject({ fermee: true, contenu: "label: x" });
	});

	// Limite documentée : le conteneur de liste n'est pas suivi d'une ligne à l'autre. La ligne
	// `- ```card` (marqueur de liste) n'est jamais une fermeture ; la fence de la liste n'est fermée
	// que par la fermeture de la suivante, qui avale donc le bloc `card`.
	it("limite : une fence de liste non fermée avale la suivante", () => {
		const doc = "- ```button\n  a: 1\n- ```card\n  b: 1\n  ```\n";
		const trouves = detecterFences(doc, ["button", "card"]);
		expect(trouves.map((f) => f.langage)).toEqual(["button"]);
		expect(trouves[0]).toMatchObject({ fermee: true, ligneDebut: 0, ligneFin: 4, contenu: "a: 1\n- ```card\nb: 1" });
	});
});

describe("detecterFences — fins de ligne et robustesse", () => {
	it("CRLF : positions absolues dans le document brut, contenu sans \\r", () => {
		const doc = "# T\r\n\r\n```button\r\nlabel: Go\r\nurl: x\r\n```\r\nfin\r\n";
		const trouves = detecterFences(doc, ["button"]);
		expect(trouves).toHaveLength(1);
		expect(trouves[0]?.contenu).toBe("label: Go\nurl: x");
		expect(doc.slice(trouves[0]?.de, trouves[0]?.a)).toBe("```button\r\nlabel: Go\r\nurl: x\r\n```");
		expect(trouves[0]).toMatchObject({ ligneDebut: 2, ligneFin: 5 });
	});

	it("CRLF : fence non fermée et fermeture suivie de \\r", () => {
		const nonFermee = detecterFences("```card\r\ntitle: T\r\n", ["card"]);
		expect(nonFermee[0]).toMatchObject({ fermee: false, contenu: "title: T" });
	});

	it("ne lève jamais, même sur des entrées étranges", () => {
		const entrees = [
			"```",
			"```\n",
			"~~~",
			">",
			"> > > ```button",
			"- - - ```button\n```",
			"\u0000```button\n\u0000```",
			"```button\n```\n```button\n```",
			"\r\r\r```button\r```",
			"`".repeat(10) + "button",
			"```" + "a".repeat(5000),
		];
		for (const entree of entrees) {
			expect(() => detecterFences(entree, TYPES_BLOC)).not.toThrow();
		}
	});

	it("ne lève pas sur un langage demandé étrange (vide, prototype)", () => {
		expect(() => detecterFences("```\nx\n```", [""])).not.toThrow();
		expect(detecterFences("```constructor\nx\n```", ["button"])).toEqual([]);
		expect(detecterFences("```__proto__\nx\n```", ["button"])).toEqual([]);
	});

	it("reste linéaire : 1 Mo de fences et de lignes pathologiques en moins de 100 ms", () => {
		const bloc = "```button\nlabel: Go\nurl: https://exemple.fr\n```\n\ntexte courant\n";
		const doc =
			bloc.repeat(Math.ceil(600_000 / bloc.length)) +
			">".repeat(200_000) +
			"\n" +
			" ".repeat(200_000) +
			"\n" +
			"- ".repeat(50_000) +
			"\n";
		expect(doc.length).toBeGreaterThan(1_000_000);
		const debut = performance.now();
		const trouves = detecterFences(doc, TYPES_BLOC);
		const duree = performance.now() - debut;
		expect(trouves.length).toBeGreaterThan(9_000);
		expect(duree).toBeLessThan(100);
	});

	it("reste linéaire avec 75 000 fences courtes puis une fence non fermée géante (borne large : 250 ms)", () => {
		const courtes = "```label\ntexte: A\n```\n".repeat(75_000);
		const geante = "```button\n" + "label: ligne de contenu assez longue\n".repeat(60_000);
		const doc = courtes + geante;
		expect(doc.length).toBeGreaterThan(3_000_000);
		const debut = performance.now();
		const trouves = detecterFences(doc, TYPES_BLOC);
		const duree = performance.now() - debut;
		expect(trouves).toHaveLength(75_001);
		const derniere = trouves[trouves.length - 1];
		expect(derniere?.fermee).toBe(false);
		expect(derniere?.contenu.split("\n")).toHaveLength(60_000);
		expect(duree).toBeLessThan(250);
	});
});

describe("detecterFences — tous les langages (contrôle du menu slash)", () => {
	it("renvoie aussi les fences d'autres langages et sans langage avec le jeton « tous »", () => {
		const doc = "```js\nconst a = 1;\n```\n\n~~~\nnu\n~~~\n\n```button\nlabel: x\n```\n";
		const trouves = detecterFences(doc, "tous");
		expect(trouves.map((f) => f.langage)).toEqual(["js", "", "button"]);
		expect(doc.slice(trouves[0]?.de, trouves[0]?.a)).toBe("```js\nconst a = 1;\n```");
		expect(doc.slice(trouves[1]?.de, trouves[1]?.a)).toBe("~~~\nnu\n~~~");
		// Sans le jeton, le comportement d'origine est inchangé.
		expect(detecterFences(doc).map((f) => f.langage)).toEqual(["button"]);
	});

	it("garde la détection dans un callout et une fence non fermée", () => {
		const doc = "> [!note]\n> ```py\n> x = 1\n> ```\n\ntexte\n\n```\nnon fermée\n";
		const trouves = detecterFences(doc, "tous");
		expect(trouves).toHaveLength(2);
		expect(trouves[0]?.fermee).toBe(true);
		expect(trouves[1]?.fermee).toBe(false);
		expect(trouves[1]?.a).toBe(doc.length - 1);
	});
});
