import { beforeEach, describe, expect, it, vi } from "vitest";
import type { App, TFile } from "obsidian";
import { t } from "../../src/i18n";
import {
	analyserFrontmatter,
	ecrireProprieteNombre,
	extraireFrontmatter,
	lireProprieteNombre,
	nombreDepuisValeur,
	oublierAvertissements,
} from "../../src/blocs/donnees";
import { messagesNotices, viderNotices } from "../mocks/obsidian";

beforeEach(() => {
	viderNotices();
	oublierAvertissements();
});

describe("extraireFrontmatter", () => {
	it("lit les propriétés d'un frontmatter simple", () => {
		expect(extraireFrontmatter("---\navancement: 40\ntitre: Plan\n---\nCorps")).toEqual({ avancement: 40, titre: "Plan" });
	});

	it("gère les fins de ligne CRLF (note créée sous Windows)", () => {
		expect(extraireFrontmatter("---\r\navancement: 40\r\nnote: 3\r\n---\r\nCorps\r\n")).toEqual({ avancement: 40, note: 3 });
	});

	it("gère un BOM UTF-8 en tête de note, seul ou avec CRLF", () => {
		expect(extraireFrontmatter("﻿---\nnote: 4\n---\n")).toEqual({ note: 4 });
		expect(extraireFrontmatter("﻿---\r\nnote: 4\r\n---\r\nCorps")).toEqual({ note: 4 });
	});

	it("accepte un frontmatter qui finit le fichier sans retour à la ligne, et un frontmatter vide", () => {
		expect(extraireFrontmatter("---\nnote: 2\n---")).toEqual({ note: 2 });
		expect(extraireFrontmatter("---\n---\nCorps")).toEqual({});
		expect(extraireFrontmatter("---\n\n---\n")).toEqual({});
	});

	it("renvoie null sans frontmatter", () => {
		expect(extraireFrontmatter("")).toBeNull();
		expect(extraireFrontmatter("Juste du texte\nnote: 3")).toBeNull();
	});

	it("un « --- » plus loin dans la note n'est pas un frontmatter", () => {
		expect(extraireFrontmatter("# Titre\n\n---\nnote: 3\n---\n")).toBeNull();
		expect(extraireFrontmatter("Intro\n---\nnote: 3\n---\n")).toBeNull();
		// Ni une ligne vide avant l'ouverture : le frontmatter commence au tout début.
		expect(extraireFrontmatter("\n---\nnote: 3\n---\n")).toBeNull();
	});

	it("ne prend que le premier bloc : un « --- » du corps ne prolonge pas le frontmatter", () => {
		expect(extraireFrontmatter("---\nnote: 1\n---\nTexte\n---\nnote: 9\n---\n")).toEqual({ note: 1 });
	});

	it("renvoie null pour un frontmatter non fermé", () => {
		expect(extraireFrontmatter("---\nnote: 3\nCorps sans fin")).toBeNull();
		expect(extraireFrontmatter("---\n")).toBeNull();
		expect(extraireFrontmatter("---")).toBeNull();
	});

	it("renvoie null pour un YAML invalide, sans lever", () => {
		expect(extraireFrontmatter("---\nnote: [cassé\n---\n")).toBeNull();
		expect(extraireFrontmatter("---\n\tnote: 3\n  autre: x\n---\n")).toBeNull();
	});

	it("renvoie null quand la racine n'est pas un mapping (liste, texte)", () => {
		expect(extraireFrontmatter("---\n- a\n- b\n---\n")).toBeNull();
		expect(extraireFrontmatter("---\njuste du texte\n---\n")).toBeNull();
	});

	it("n'exécute aucune balise YAML dangereuse (schéma sûr) : erreur contenue, pas d'exception", () => {
		expect(() => extraireFrontmatter("---\nx: !!js/function 'function(){ return 1 }'\n---\n")).not.toThrow();
		expect(extraireFrontmatter("---\nx: !!js/function 'function(){ return 1 }'\n---\n")).toBeNull();
	});

	it("rend une copie : modifier le résultat ne change rien d'autre", () => {
		const a = extraireFrontmatter("---\nnote: 1\n---\n");
		const b = extraireFrontmatter("---\nnote: 1\n---\n");
		expect(a).not.toBe(b);
	});
});

describe("analyserFrontmatter — absent ou cassé", () => {
	it("distingue absent, invalide et ok", () => {
		expect(analyserFrontmatter("Texte")).toEqual({ etat: "absent" });
		expect(analyserFrontmatter("---\nnote: [x\n---\n")).toEqual({ etat: "invalide" });
		expect(analyserFrontmatter("---\nnote: 1\n---\n")).toEqual({ etat: "ok", proprietes: { note: 1 } });
	});
});

describe("nombreDepuisValeur", () => {
	it("accepte un nombre fini et un texte numérique", () => {
		expect(nombreDepuisValeur(3)).toBe(3);
		expect(nombreDepuisValeur(0)).toBe(0);
		expect(nombreDepuisValeur(-2.5)).toBe(-2.5);
		expect(nombreDepuisValeur("3")).toBe(3);
		expect(nombreDepuisValeur(" 4.5 ")).toBe(4.5);
	});

	it("refuse les écritures hexadécimale, binaire, octale et exponentielle (« 0x10 », « 0b11 », « 0o7 », « 1e3 »)", () => {
		for (const valeur of ["0x10", "0b11", "0o7", "1e3", "1E3", "2e-1", "0X1F", "1_000", "1,5", ".", "+", "-", "--3", "3.4.5"]) {
			expect(nombreDepuisValeur(valeur), valeur).toBeNull();
			expect(nombreDepuisValeur(valeur, { pourcentage: true }), `${valeur}%`).toBeNull();
		}
	});

	it("accepte les décimaux simples avec signe (« +3 », « -2.5 », « .5 », « 3. », « 007 »)", () => {
		expect(nombreDepuisValeur("+3")).toBe(3);
		expect(nombreDepuisValeur("-2.5")).toBe(-2.5);
		expect(nombreDepuisValeur(".5")).toBe(0.5);
		expect(nombreDepuisValeur("3.")).toBe(3);
		expect(nombreDepuisValeur("007")).toBe(7);
		expect(nombreDepuisValeur("40 %", { pourcentage: true })).toBe(40);
	});

	it("un vrai nombre YAML reste accepté même s'il s'écrit en exponentielle (déjà converti par le YAML)", () => {
		expect(nombreDepuisValeur(1000)).toBe(1000);
	});

	it("refuse NaN, Infinity, booléen, liste, objet, null, texte non numérique et vide", () => {
		for (const valeur of [NaN, Infinity, -Infinity, true, false, [3], { a: 3 }, null, undefined, "abc", "", "   ", "3 étoiles", "Infinity"]) {
			expect(nombreDepuisValeur(valeur), String(valeur)).toBeNull();
		}
	});

	it("« 40% » n'est accepté qu'avec l'option pourcentage", () => {
		expect(nombreDepuisValeur("40%")).toBeNull();
		expect(nombreDepuisValeur("40%", { pourcentage: true })).toBe(40);
		expect(nombreDepuisValeur(" 12.5 % ", { pourcentage: true })).toBe(12.5);
		expect(nombreDepuisValeur("%", { pourcentage: true })).toBeNull();
		expect(nombreDepuisValeur("abc%", { pourcentage: true })).toBeNull();
		expect(nombreDepuisValeur("40%%", { pourcentage: true })).toBeNull();
	});
});

// ───────────────────────── Faux coffre ─────────────────────────

interface OptionsCoffre {
	/** Texte de la note sur « disque » (relu par `cachedRead`). */
	texte?: string;
	/** Frontmatter du cache ; `undefined` = cache pas prêt / pas de frontmatter. */
	cache?: Record<string, unknown>;
	lectureEchoue?: boolean;
	/** `processFrontMatter` rejette avec cette erreur. */
	ecritureRejette?: Error;
	/** Frontmatter que « possède » le fichier pour `processFrontMatter` ; `null` = pas de frontmatter. */
	frontmatterFichier?: Record<string, unknown> | null;
	/** Extension du fichier (défaut : `md`). */
	extension?: string;
}

function creerCoffre(options: OptionsCoffre = {}) {
	const fichier = { path: "Notes/N.md", extension: options.extension ?? "md" } as TFile;
	const etat = { frontmatter: options.frontmatterFichier === undefined ? null : options.frontmatterFichier };
	const cachedRead = vi.fn(async (_f: TFile) => {
		if (options.lectureEchoue) throw new Error("disque");
		return options.texte ?? "";
	});
	const getFileCache = vi.fn((_f: TFile) => (options.cache ? { frontmatter: options.cache } : null));
	const processFrontMatter = vi.fn(async (_f: TFile, fn: (fm: Record<string, unknown>) => void) => {
		if (options.ecritureRejette) throw options.ecritureRejette;
		// Comme Obsidian : une note sans frontmatter reçoit un objet vide, créé au besoin.
		const fm = etat.frontmatter ?? {};
		fn(fm);
		etat.frontmatter = fm;
	});
	const app = {
		vault: { cachedRead },
		metadataCache: { getFileCache },
		fileManager: { processFrontMatter },
	} as unknown as App;
	return { app, fichier, etat, cachedRead, getFileCache, processFrontMatter };
}

describe("lireProprieteNombre", () => {
	it("un fichier qui n'est pas une note Markdown n'est ni lu ni analysé : null, silencieux, cache et disque intacts", async () => {
		for (const extension of ["canvas", "json", "base", ""]) {
			const { app, fichier, cachedRead, getFileCache } = creerCoffre({ extension, cache: { note: 3 }, texte: "---\nnote: 3\n---\n" });
			await expect(lireProprieteNombre(app, fichier, "note"), extension).resolves.toBeNull();
			expect(cachedRead, extension).not.toHaveBeenCalled();
			expect(getFileCache, extension).not.toHaveBeenCalled();
			expect(messagesNotices(), extension).toEqual([]);
		}
	});

	it("lit le cache d'Obsidian sans relire la note", async () => {
		const { app, fichier, cachedRead } = creerCoffre({ cache: { avancement: 40 } });
		expect(await lireProprieteNombre(app, fichier, "avancement")).toBe(40);
		expect(cachedRead).not.toHaveBeenCalled();
		expect(messagesNotices()).toEqual([]);
	});

	it("convertit un texte numérique du cache, et refuse le reste", async () => {
		const { app, fichier } = creerCoffre({ cache: { a: "3", b: "x", c: true, d: [1], e: null } });
		expect(await lireProprieteNombre(app, fichier, "a")).toBe(3);
		for (const cle of ["b", "c", "d", "e", "absente"]) expect(await lireProprieteNombre(app, fichier, cle), cle).toBeNull();
	});

	it("« 40% » : accepté pour une progression (option), refusé sinon", async () => {
		const { app, fichier } = creerCoffre({ cache: { avancement: "40%" } });
		expect(await lireProprieteNombre(app, fichier, "avancement", { pourcentage: true })).toBe(40);
		expect(await lireProprieteNombre(app, fichier, "avancement")).toBeNull();
	});

	it("ne lit pas une propriété héritée du prototype", async () => {
		const { app, fichier } = creerCoffre({ cache: {} });
		expect(await lireProprieteNombre(app, fichier, "constructor")).toBeNull();
	});

	it("cache pas prêt : relit le texte de la note (BOM + CRLF compris)", async () => {
		const { app, fichier, cachedRead } = creerCoffre({ texte: "﻿---\r\navancement: 65\r\n---\r\nCorps" });
		expect(await lireProprieteNombre(app, fichier, "avancement")).toBe(65);
		expect(cachedRead).toHaveBeenCalledExactlyOnceWith(fichier);
		expect(messagesNotices()).toEqual([]);
	});

	it("note sans frontmatter : null, sans notice", async () => {
		const { app, fichier } = creerCoffre({ texte: "# Juste un titre\n\nnote: 3\n" });
		expect(await lireProprieteNombre(app, fichier, "note")).toBeNull();
		expect(messagesNotices()).toEqual([]);
	});

	it("YAML cassé : notice + null, jamais d'exception ; une seule notice tant que la note reste cassée", async () => {
		const { app, fichier } = creerCoffre({ texte: "---\nnote: [cassé\n---\nCorps" });
		await expect(lireProprieteNombre(app, fichier, "note")).resolves.toBeNull();
		expect(messagesNotices()).toEqual([t("donnees.yamlInvalide", { note: "Notes/N.md" })]);
		await lireProprieteNombre(app, fichier, "note");
		await lireProprieteNombre(app, fichier, "autre");
		expect(messagesNotices()).toHaveLength(1);
	});

	it("une note réparée puis recassée prévient à nouveau", async () => {
		let texte = "---\nnote: [cassé\n---\n";
		const { app, fichier, cachedRead } = creerCoffre();
		cachedRead.mockImplementation(async () => texte);
		await lireProprieteNombre(app, fichier, "note");
		texte = "---\nnote: 2\n---\n";
		expect(await lireProprieteNombre(app, fichier, "note")).toBe(2);
		texte = "---\nnote: [x\n---\n";
		await lireProprieteNombre(app, fichier, "note");
		expect(messagesNotices()).toHaveLength(2);
	});

	it("échec de lecture de la note : notice + null, jamais d'exception", async () => {
		const { app, fichier } = creerCoffre({ lectureEchoue: true });
		await expect(lireProprieteNombre(app, fichier, "note")).resolves.toBeNull();
		expect(messagesNotices()).toEqual([t("donnees.lectureEchec", { propriete: "note" })]);
	});

	it("un cache qui lève : notice + null", async () => {
		const { app, fichier, getFileCache } = creerCoffre();
		getFileCache.mockImplementation(() => {
			throw new Error("cache cassé");
		});
		await expect(lireProprieteNombre(app, fichier, "note")).resolves.toBeNull();
		expect(messagesNotices()).toHaveLength(1);
	});
});

describe("ecrireProprieteNombre", () => {
	it("contrat : seul le filtre « fini » est appliqué ici ; la borne [0, max] et l'entier sont à l'appelant", async () => {
		const { app, fichier, etat } = creerCoffre({ frontmatterFichier: {} });
		for (const valeur of [7.5, 99, -3, 1e21]) {
			await expect(ecrireProprieteNombre(app, fichier, "note", valeur), String(valeur)).resolves.toBe(true);
			expect(etat.frontmatter).toEqual({ note: valeur });
		}
	});

	it("un fichier qui n'est pas une note Markdown n'est jamais écrit (canvas, JSON) : false, notice, processFrontMatter jamais appelé", async () => {
		for (const extension of ["canvas", "json", "base", "png", "", "MD"]) {
			viderNotices();
			const { app, fichier, processFrontMatter } = creerCoffre({ extension, frontmatterFichier: {} });
			await expect(ecrireProprieteNombre(app, fichier, "note", 3), extension).resolves.toBe(false);
			expect(processFrontMatter, extension).not.toHaveBeenCalled();
			expect(messagesNotices(), extension).toEqual([t("donnees.noteNonMarkdown", { note: "Notes/N.md" })]);
		}
	});

	it("écrit par processFrontMatter (API officielle) et renvoie true", async () => {
		const { app, fichier, processFrontMatter, etat } = creerCoffre({ frontmatterFichier: { note: 1 } });
		await expect(ecrireProprieteNombre(app, fichier, "note", 4)).resolves.toBe(true);
		expect(processFrontMatter).toHaveBeenCalledExactlyOnceWith(fichier, expect.any(Function));
		expect(etat.frontmatter).toEqual({ note: 4 });
		expect(messagesNotices()).toEqual([]);
	});

	it("conserve toutes les clés existantes (types compris)", async () => {
		const existant = { titre: "Plan", tags: ["a", "b"], date: "2026-01-02", actif: true, note: 1 };
		const { app, fichier, etat } = creerCoffre({ frontmatterFichier: { ...existant } });
		await ecrireProprieteNombre(app, fichier, "note", 5);
		expect(etat.frontmatter).toEqual({ ...existant, note: 5 });
	});

	it("crée la propriété quand la note n'a pas de frontmatter", async () => {
		const { app, fichier, etat } = creerCoffre({ frontmatterFichier: null });
		await expect(ecrireProprieteNombre(app, fichier, "avancement", 25)).resolves.toBe(true);
		expect(etat.frontmatter).toEqual({ avancement: 25 });
	});

	it("peut écrire 0", async () => {
		const { app, fichier, etat } = creerCoffre({ frontmatterFichier: { note: 3 } });
		await ecrireProprieteNombre(app, fichier, "note", 0);
		expect(etat.frontmatter).toEqual({ note: 0 });
	});

	it("YAML cassé (YAMLParseError) : notice dédiée, false, aucune exception", async () => {
		const erreur = Object.assign(new Error("Nested mappings are not allowed"), { name: "YAMLParseError" });
		const { app, fichier } = creerCoffre({ ecritureRejette: erreur });
		await expect(ecrireProprieteNombre(app, fichier, "note", 3)).resolves.toBe(false);
		expect(messagesNotices()).toEqual([t("donnees.yamlInvalideEcriture", { note: "Notes/N.md" })]);
	});

	it("autre échec (note supprimée, disque) : notice, false, aucune exception", async () => {
		const { app, fichier } = creerCoffre({ ecritureRejette: new Error("ENOENT") });
		await expect(ecrireProprieteNombre(app, fichier, "note", 3)).resolves.toBe(false);
		expect(messagesNotices()).toEqual([t("donnees.ecritureEchec", { propriete: "note" })]);
	});

	it("refuse une valeur non finie et le nom « __proto__ » sans toucher à la note", async () => {
		const { app, fichier, processFrontMatter } = creerCoffre({ frontmatterFichier: {} });
		await expect(ecrireProprieteNombre(app, fichier, "note", NaN)).resolves.toBe(false);
		await expect(ecrireProprieteNombre(app, fichier, "note", Infinity)).resolves.toBe(false);
		await expect(ecrireProprieteNombre(app, fichier, "__proto__", 3)).resolves.toBe(false);
		expect(processFrontMatter).not.toHaveBeenCalled();
		expect(messagesNotices()).toHaveLength(3);
	});

	it("une propriété nommée « constructor » s'écrit comme une clé ordinaire", async () => {
		const { app, fichier, etat } = creerCoffre({ frontmatterFichier: {} });
		await ecrireProprieteNombre(app, fichier, "constructor", 2);
		expect(Object.hasOwn(etat.frontmatter ?? {}, "constructor")).toBe(true);
	});
});
