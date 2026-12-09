import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App, TFile } from "obsidian";
import { executerActionPage } from "../../src/menu-page/gestes";
import { ouvrirMenuPage } from "../../src/menu-page/modal";
import { messagesNotices, viderNotices } from "../mocks/obsidian";
import { t } from "../../src/i18n";

/** Fichier factice : ce que lisent les gestes (chemin, nom, extension, dossier, horodatage). */
function fichierFake(chemin: string): TFile {
	const nom = chemin.slice(chemin.lastIndexOf("/") + 1);
	const point = nom.lastIndexOf(".");
	const slash = chemin.lastIndexOf("/");
	return {
		path: chemin,
		name: nom,
		basename: point <= 0 ? nom : nom.slice(0, point),
		extension: point <= 0 ? "" : nom.slice(point + 1),
		parent: { path: slash === -1 ? "/" : chemin.slice(0, slash) },
		stat: { ctime: 0, mtime: Date.UTC(2026, 11, 9, 14, 3), size: 12 },
	} as unknown as TFile;
}

/** Un app réduit à ce que les gestes touchent : coffre et générateur de liens. */
function creerAppAvec(options?: Partial<{ fichiers: TFile[]; contenu: string; lien: string }>) {
	const vault = {
		getFiles: vi.fn((): TFile[] => options?.fichiers ?? []),
		read: vi.fn(async () => options?.contenu ?? "corps de la note"),
		cachedRead: vi.fn(async () => options?.contenu ?? "corps de la note"),
		create: vi.fn(async () => null),
		trash: vi.fn(async () => undefined),
	};
	const fileManager = { generateMarkdownLink: vi.fn(() => options?.lien ?? "[[Note]]") };
	return { app: { vault, fileManager } as unknown as App, vault, fileManager };
}

/** Le presse-papiers de jsdom n'existe pas : il est posé à la main, le test relit ce qui y est écrit. */
const ecrirePressePapiers = vi.fn(async () => undefined);

beforeEach(() => {
	viderNotices();
	ecrirePressePapiers.mockClear();
	Object.defineProperty(navigator, "clipboard", { value: { writeText: ecrirePressePapiers }, configurable: true });
});

afterEach(() => {
	document.body.replaceChildren();
});

describe("gestes du menu de la page", () => {
	it("copier-lien : le lien généré par Obsidian (réglages de liens de l'auteur respectés) va au presse-papiers", async () => {
		const { app, fileManager } = creerAppAvec({ lien: "[[Ma note]]" });
		const fichier = fichierFake("Notes/Ma note.md");
		await executerActionPage(app, fichier, "copier-lien");
		expect(fileManager.generateMarkdownLink).toHaveBeenCalledWith(fichier, "");
		expect(ecrirePressePapiers).toHaveBeenCalledWith("[[Ma note]]");
		expect(messagesNotices()).toEqual([t("menuPage.fait.copieLien")]);
	});

	it("copier-contenu : le texte de la note va au presse-papiers", async () => {
		const { app, vault } = creerAppAvec({ contenu: "tout le texte" });
		await executerActionPage(app, fichierFake("Note.md"), "copier-contenu");
		expect(vault.cachedRead).toHaveBeenCalledTimes(1);
		expect(ecrirePressePapiers).toHaveBeenCalledWith("tout le texte");
		expect(messagesNotices()).toEqual([t("menuPage.fait.copieContenu")]);
	});

	it("copier-contenu et dupliquer refusent un fichier qui n'est pas du texte (une image serait corrompue)", async () => {
		const { app, vault } = creerAppAvec();
		await executerActionPage(app, fichierFake("Dessin.png"), "copier-contenu");
		await executerActionPage(app, fichierFake("Dessin.png"), "dupliquer");
		expect(vault.create).not.toHaveBeenCalled();
		expect(messagesNotices()).toEqual([t("menuPage.fichierNonTexte"), t("menuPage.fichierNonTexte")]);
	});

	it("dupliquer : la copie porte le premier suffixe libre et le contenu de la note", async () => {
		const fichier = fichierFake("Notes/Note.md");
		const { app, vault } = creerAppAvec({ fichiers: [fichier, fichierFake("Notes/Autre.md")], contenu: "corps copié" });
		await executerActionPage(app, fichier, "dupliquer");
		expect(vault.create).toHaveBeenCalledWith("Notes/Note (copie).md", "corps copié");
		expect(messagesNotices()).toEqual([t("menuPage.fait.dupliquee", { note: "Note (copie).md" })]);
	});

	it("dupliquer : une copie déjà présente décale le suffixe", async () => {
		const fichier = fichierFake("Notes/Note.md");
		const { app, vault } = creerAppAvec({ fichiers: [fichier, fichierFake("Notes/Note (copie).md")] });
		await executerActionPage(app, fichier, "dupliquer");
		expect(vault.create).toHaveBeenCalledWith("Notes/Note (copie 2).md", expect.any(String));
	});

	it("corbeille : la note part dans la corbeille système (récupérable)", async () => {
		const { app, vault } = creerAppAvec();
		const fichier = fichierFake("Notes/Note.md");
		await executerActionPage(app, fichier, "corbeille");
		expect(vault.trash).toHaveBeenCalledWith(fichier, true);
		expect(messagesNotices()).toEqual([t("menuPage.fait.corbeille", { note: "Note.md" })]);
	});

	it("un identifiant inconnu est dit, jamais muet ni exception", async () => {
		const { app } = creerAppAvec();
		await executerActionPage(app, fichierFake("Note.md"), "verrouiller");
		expect(messagesNotices()).toEqual([t("menuPage.actionInconnue", { id: "verrouiller" })]);
	});

	it("presse-papiers refusé : une notice le dit, le geste ne rejette pas", async () => {
		Object.defineProperty(navigator, "clipboard", {
			value: { writeText: vi.fn(async () => { throw new Error("refusé"); }) },
			configurable: true,
		});
		const { app } = creerAppAvec();
		await expect(executerActionPage(app, fichierFake("Note.md"), "copier-lien")).resolves.toBeUndefined();
		expect(messagesNotices()).toEqual([t("menuPage.echec.copie")]);
	});

	it("dupliquer ou corbeille en échec (coffre) : une notice nomme la note, le geste ne rejette pas", async () => {
		const { app, vault } = creerAppAvec();
		vault.create.mockRejectedValueOnce(new Error("disque plein"));
		vault.trash.mockRejectedValueOnce(new Error("verrouillé"));
		await expect(executerActionPage(app, fichierFake("Notes/Note.md"), "dupliquer")).resolves.toBeUndefined();
		await expect(executerActionPage(app, fichierFake("Notes/Note.md"), "corbeille")).resolves.toBeUndefined();
		expect(messagesNotices()).toEqual([
			t("menuPage.echec.dupliquee", { note: "Note.md" }),
			t("menuPage.echec.corbeille", { note: "Note.md" }),
		]);
	});
});

describe("ouverture du menu de la page", () => {
	it("sans note ouverte : une notice, aucun menu", () => {
		const { app } = creerAppAvec();
		(app as unknown as { workspace: { getActiveFile: () => unknown } }).workspace = { getActiveFile: () => null };
		ouvrirMenuPage(app);
		expect(messagesNotices()).toEqual([t("menuPage.sansNote")]);
		expect(document.querySelector(".nf-menu-page")).toBeNull();
	});

	it("avec une note ouverte : la modal s'ouvre, titrée, avec la recherche et le pied daté", () => {
		const { app } = creerAppAvec({ contenu: "un deux" });
		(app as unknown as { workspace: { getActiveFile: () => unknown } }).workspace = {
			getActiveFile: () => fichierFake("Notes/Ma note.md"),
		};
		ouvrirMenuPage(app);
		const modal = document.querySelector<HTMLElement>(".nf-menu-page");
		expect(modal).not.toBeNull();
		expect(modal!.textContent).toContain(t("menuPage.titre"));
		expect(modal!.querySelector("input")!.getAttribute("placeholder")).toBe(t("menuPage.recherche"));
		expect(modal!.querySelectorAll('[role="option"]')).toHaveLength(4);
		// L'horodatage suit le fuseau local (non épinglé) ; seule la forme « Modifiée le … » est un contrat.
		expect(modal!.querySelector(".nf-menu-page__pied")!.textContent).toContain("Modifiée le ");
	});
});
