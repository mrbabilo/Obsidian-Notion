/**
 * Bibliothèque d'images (tâche 17) : modèle de données et gestes.
 *
 * `listerImages` lit le coffre via `app.vault.getFiles()` — Obsidian ne référence que les fichiers
 * qu'il sait ouvrir, et les images le sont (piège connu : un dossier « vide » n'est vide que pour
 * les types non supportés). `filtrerImages` est pur ; `definirBanniere` écrit par
 * `processFrontMatter` uniquement (même garde que les données des blocs, tâche 5).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { App, TFile } from "obsidian";
import { EXTENSIONS_IMAGE, definirBanniere, filtrerImages, listerImages, type ImageInfo } from "../../src/bibliotheque/index";
import { definirBanniereNoteActive, insererIllustration } from "../../src/bibliotheque/picker";
import { creerVueMarkdown, messagesNotices, viderNotices } from "../mocks/obsidian";
import { t } from "../../src/i18n";

/** Un faux TFile, comme les renvoie `vault.getFiles()` (chemin, nom, extension, taille). */
function fichier(chemin: string, taille = 100): TFile {
	const nom = chemin.split("/").pop()!;
	const extension = nom.includes(".") ? nom.split(".").pop()! : "";
	return { path: chemin, name: nom, extension, stat: { size: taille, ctime: 0, mtime: 0 } } as unknown as TFile;
}

/** Un faux App qui ne sait que lister les fichiers du coffre. */
function creerAppAvecFichiers(chemins: string[]): App {
	return { vault: { getFiles: () => chemins.map((c) => fichier(c)) } } as unknown as App;
}

describe("listerImages (tâche 17)", () => {
	it("liste récursivement les images du dossier réglé, et rien d'autre", () => {
		const app = creerAppAvecFichiers([
			"05 Pièces jointes/Bibliothèque/banniere.png",
			"05 Pièces jointes/Bibliothèque/sous/illu.webp",
			"05 Pièces jointes/Autre/serveur.jpg",
			"05 Pièces jointes/Bibliothèque/notes.md",
			"Notes/Journal.md",
		]);
		const images = listerImages(app, "05 Pièces jointes/Bibliothèque");
		expect(images.map((i) => i.chemin)).toEqual([
			"05 Pièces jointes/Bibliothèque/banniere.png",
			"05 Pièces jointes/Bibliothèque/sous/illu.webp",
		]);
	});

	it("ne retient que les extensions d'image connues, en minuscules (refus par défaut)", () => {
		const app = creerAppAvecFichiers([
			"B/a.png",
			"B/b.jpg",
			"B/c.jpeg",
			"B/d.webp",
			"B/e.gif",
			"B/f.svg",
			"B/g.md",
			"B/h.canvas",
			"B/i.txt",
			"B/j.PNG",
		]);
		expect(listerImages(app, "B").map((i) => i.nom).sort()).toEqual([
			"a.png",
			"b.jpg",
			"c.jpeg",
			"d.webp",
			"e.gif",
			"f.svg",
		]);
		expect([...EXTENSIONS_IMAGE]).toEqual(["png", "jpg", "jpeg", "webp", "gif", "svg"]);
	});

	it("trie par nom (indépendamment de la casse, ordre français) ; l'ordre du coffre est ignoré", () => {
		// Ordre français (`localeCompare`) : les accents se classent, la casse est ignorée ; ICU place
		// les chiffres avant les lettres dans un même nom (« Abeille 2 » avant « abeille.png ») —
		// comportement documenté d'ICU, déterministe (ICU complet embarqué par Node et Electron).
		const app = creerAppAvecFichiers(["B/zebre.png", "B/abeille.png", "B/Abeille 2.png"]);
		expect(listerImages(app, "B").map((i) => i.nom)).toEqual(["Abeille 2.png", "abeille.png", "zebre.png"]);
	});

	it("deux images de même nom : l'ordre du chemin départage (tri déterministe)", () => {
		const app = creerAppAvecFichiers(["B/seul/illu.png", "A/illu.png"]);
		expect(listerImages(app, "").map((i) => i.chemin)).toEqual(["A/illu.png", "B/seul/illu.png"]);
	});

	it("porte la taille du fichier (octets)", () => {
		const app = creerAppAvecFichiers(["B/grosse.png"]);
		(app.vault as { getFiles: () => TFile[] }).getFiles = () => [fichier("B/grosse.png", 12345)];
		expect(listerImages(app, "B")[0]).toEqual({ chemin: "B/grosse.png", nom: "grosse.png", taille: 12345 });
	});

	it("un dossier inexistant donne une liste vide, sans exception", () => {
		const app = creerAppAvecFichiers(["B/a.png"]);
		expect(listerImages(app, "Nulle part")).toEqual([]);
	});

	it("un dossier vide (« ») couvre tout le coffre ; les slashes finaux sont normalisés", () => {
		const app = creerAppAvecFichiers(["B/a.png", "C/b.jpg"]);
		expect(listerImages(app, "").map((i) => i.chemin)).toEqual(["B/a.png", "C/b.jpg"]);
		expect(listerImages(app, "B/").map((i) => i.chemin)).toEqual(["B/a.png"]);
	});

	it("le préfixe du dossier est exact : « Biblio » ne prend pas « Biblio-2 »", () => {
		const app = creerAppAvecFichiers(["Biblio-2/a.png", "Biblio/b.png"]);
		expect(listerImages(app, "Biblio").map((i) => i.chemin)).toEqual(["Biblio/b.png"]);
	});
});

describe("filtrerImages (pur, recherche de la grille)", () => {
	const images: ImageInfo[] = [
		{ chemin: "B/portrait.png", nom: "portrait.png", taille: 1 },
		{ chemin: "B/mon PORTRAIT.jpg", nom: "mon PORTRAIT.jpg", taille: 1 },
		{ chemin: "B/chat.png", nom: "chat.png", taille: 1 },
	];

	it("sous-chaîne insensible à la casse sur le nom", () => {
		expect(filtrerImages(images, "POR").map((i) => i.nom).sort()).toEqual(["mon PORTRAIT.jpg", "portrait.png"]);
	});

	it("requête vide (ou blanche) : tout est retenu", () => {
		expect(filtrerImages(images, "")).toHaveLength(3);
		expect(filtrerImages(images, "   ")).toHaveLength(3);
	});

	it("la recherche ne regarde que le nom, jamais le chemin du dossier", () => {
		expect(filtrerImages(images, "B/")).toEqual([]);
	});

	it("pur : la liste reçue n'est pas modifiée", () => {
		filtrerImages(images, "chat");
		expect(images).toHaveLength(3);
	});
});

// ───────────────────────── Bannière (même garde que la tâche 5) ─────────────────────────

/** Faux app.fileManager : retient chaque appel à processFrontMatter et applique la mutation à un frontmatter témoin. */
function creerAppBanniere(erreur?: Error): { app: App; appels: { fichier: unknown; frontmatter: Record<string, unknown> }[] } {
	const appels: { fichier: unknown; frontmatter: Record<string, unknown> }[] = [];
	const app = {
		fileManager: {
			processFrontMatter: async (f: unknown, fn: (fm: Record<string, unknown>) => void) => {
				if (erreur) throw erreur;
				const frontmatter: Record<string, unknown> = { titre: "N" };
				fn(frontmatter);
				appels.push({ fichier: f, frontmatter });
			},
		},
	};
	return { app: app as unknown as App, appels };
}

function fauxNote(chemin = "Notes/N.md"): TFile {
	return fichier(chemin);
}

describe("definirBanniere (tâche 17)", () => {
	beforeEach(() => viderNotices());

	it("écrit la propriété `banner` par processFrontMatter, en conservant les clés existantes", async () => {
		const { app, appels } = creerAppBanniere();
		await expect(definirBanniere(app, fauxNote(), "B/img.png")).resolves.toBe(true);
		expect(appels).toHaveLength(1);
		expect(appels[0]!.frontmatter).toEqual({ titre: "N", banner: "B/img.png" });
	});

	it("une note sans frontmatter reçoit la propriété : le YAML est créé par processFrontMatter (I7)", async () => {
		// Contrat de l'hôte : le callback reçoit un objet vide quand la note n'a pas de frontmatter,
		// et Obsidian écrit le bloc YAML au retour. Notre code ne présuppose aucune clé existante.
		const appels: Record<string, unknown>[] = [];
		const app = {
			fileManager: {
				processFrontMatter: async (_f: unknown, fn: (fm: Record<string, unknown>) => void) => {
					const frontmatter: Record<string, unknown> = {};
					fn(frontmatter);
					appels.push(frontmatter);
				},
			},
		} as unknown as App;
		await expect(definirBanniere(app, fauxNote("Notes/Sans.md"), "B/img.png")).resolves.toBe(true);
		expect(appels).toEqual([{ banner: "B/img.png" }]);
	});

	it("un fichier qui n'est pas une note Markdown n'est jamais écrit (notice, sans appel)", async () => {
		const { app, appels } = creerAppBanniere();
		const carte = fichier("Cartes/c.canvas");
		await expect(definirBanniere(app, carte, "B/img.png")).resolves.toBe(false);
		expect(appels).toHaveLength(0);
		expect(messagesNotices()).toEqual([t("bibliotheque.banniere.noteNonMarkdown", { note: "Cartes/c.canvas" })]);
	});

	it("un YAML cassé donne la notice dédiée, sans écrire", async () => {
		const yamlCasse = new Error("bad yaml");
		yamlCasse.name = "YAMLParseError";
		const { app, appels } = creerAppBanniere(yamlCasse);
		await expect(definirBanniere(app, fauxNote(), "B/img.png")).resolves.toBe(false);
		expect(appels).toHaveLength(0);
		expect(messagesNotices()).toEqual([t("bibliotheque.banniere.yamlInvalide", { note: "Notes/N.md" })]);
	});

	it("une autre panne (disque…) donne la notice d'échec générique", async () => {
		const { app } = creerAppBanniere(new Error("EIO"));
		await expect(definirBanniere(app, fauxNote(), "B/img.png")).resolves.toBe(false);
		expect(messagesNotices()).toEqual([t("bibliotheque.banniere.echec", { note: "Notes/N.md" })]);
	});
});

// ───────────────────────── Gestes de sortie (insérer, bannière de la note active) ─────────────────────────

import type { Editor } from "obsidian";

/** Faux app.workspace qui ne sait que `getActiveViewOfType` (instanceof, comme le vrai mock). */
function creerAppAvecVue(vue: unknown): App {
	return {
		workspace: { getActiveViewOfType: (classe: unknown) => (vue instanceof (classe as never) ? vue : null) },
	} as unknown as App;
}

function editeurEspion(): { editeur: Editor; remplacer: ReturnType<typeof vi.fn> } {
	const remplacer = vi.fn();
	return { editeur: { replaceSelection: remplacer } as unknown as Editor, remplacer };
}

/** Un app qui combine workspace et fileManager (pour les gestes de la note active). */
function appComplet(vue: unknown, erreur?: Error): { app: App; appels: { frontmatter: Record<string, unknown> }[] } {
	const appels: { frontmatter: Record<string, unknown> }[] = [];
	const app = {
		workspace: { getActiveViewOfType: (classe: unknown) => (vue instanceof (classe as never) ? vue : null) },
		fileManager: {
			processFrontMatter: async (_f: unknown, fn: (fm: Record<string, unknown>) => void) => {
				if (erreur) throw erreur;
				const frontmatter: Record<string, unknown> = { titre: "N" };
				fn(frontmatter);
				appels.push({ frontmatter });
			},
		},
	};
	return { app: app as unknown as App, appels };
}

describe("gestes de la bibliothèque (tâche 17)", () => {
	beforeEach(() => viderNotices());

	it("insererIllustration colle l'embed wiki au curseur de l'éditeur actif", async () => {
		const { editeur, remplacer } = editeurEspion();
		const app = creerAppAvecVue(creerVueMarkdown({ chemin: "Notes/N.md", mode: "source", editeur }));
		await insererIllustration(app, "B/img.png");
		expect(remplacer).toHaveBeenCalledWith("![[B/img.png]]");
		expect(messagesNotices()).toEqual([]);
	});

	it("sans éditeur actif : une notice, rien n'est collé", async () => {
		const app = creerAppAvecVue(null);
		await insererIllustration(app, "B/img.png");
		expect(messagesNotices()).toEqual([t("bibliotheque.sansEditeur")]);
	});

	it("note en lecture : une notice invite à passer en édition, rien n'est collé", async () => {
		const { editeur, remplacer } = editeurEspion();
		const app = creerAppAvecVue(creerVueMarkdown({ chemin: "Notes/N.md", mode: "preview", editeur }));
		await insererIllustration(app, "B/img.png");
		expect(remplacer).not.toHaveBeenCalled();
		expect(messagesNotices()).toEqual([t("bibliotheque.modeLecture")]);
	});

	it("definirBanniereNoteActive écrit la bannière sur la note ouverte, clés conservées", async () => {
		const { editeur } = editeurEspion();
		const vue = creerVueMarkdown({ chemin: "Notes/N.md", mode: "source", editeur });
		vue.file = fauxNote();
		const { app, appels } = appComplet(vue);
		await definirBanniereNoteActive(app, "B/img.png");
		expect(appels).toHaveLength(1);
		expect(appels[0]!.frontmatter).toEqual({ titre: "N", banner: "B/img.png" });
		expect(messagesNotices()).toEqual([]);
	});

	it("aucune note ouverte : une notice, rien n'est écrit", async () => {
		const app = creerAppAvecVue(null);
		await definirBanniereNoteActive(app, "B/img.png");
		expect(messagesNotices()).toEqual([t("bibliotheque.sansNote")]);
	});

	it("une vue sans fichier (aperçu flottant…) : même notice, rien n'est écrit", async () => {
		const { editeur } = editeurEspion();
		const vue = creerVueMarkdown({ chemin: null, mode: "source", editeur });
		const app = creerAppAvecVue(vue);
		await definirBanniereNoteActive(app, "B/img.png");
		expect(messagesNotices()).toEqual([t("bibliotheque.sansNote")]);
	});

	it("une note non Markdown refuse la bannière (la garde de definirBanniere répond, notice incluse)", async () => {
		const { editeur } = editeurEspion();
		const vue = creerVueMarkdown({ chemin: "Cartes/c.canvas", mode: "source", editeur });
		vue.file = fichier("Cartes/c.canvas");
		const { app, appels } = appComplet(vue);
		await definirBanniereNoteActive(app, "B/img.png");
		expect(appels).toHaveLength(0);
		expect(messagesNotices()).toEqual([t("bibliotheque.banniere.noteNonMarkdown", { note: "Cartes/c.canvas" })]);
	});
});
