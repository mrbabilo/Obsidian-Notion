/**
 * Tests des modèles automatiques par dossier (tâche 14).
 *
 * Le cœur est **pur** : `remplirModele` (placeholders d'un gabarit), `contextePour`
 * (formats date/heure ISO), `reglePour` (correspondance dossier → règle par segments
 * de chemin), `chevauchent` (intersection de dossiers, pour Templater), `reglesCorrigees`
 * (assainissement de data.json). Le branchement (`vault.on("create")`, garde anti-flood)
 * est testé avec un faux app construit ici — aucune API réelle d'Obsidian.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { App, PluginManifest, TFile } from "obsidian";
import NotionFlowPlugin from "../../src/main";
import { DEFAULT_SETTINGS, type NotionFlowSettings } from "../../src/settings";
import {
	brancherModelesAuto,
	chevauchent,
	contextePour,
	reglePour,
	reglesCorrigees,
	remplirModele,
} from "../../src/modeles/auto";
import { Events, messagesNotices, viderNotices } from "../mocks/obsidian";

describe("remplirModele", () => {
	it("remplace {{titre}}, {{date}} et {{heure}} par les valeurs du contexte", () => {
		expect(remplirModele("Bonjour {{titre}}", { titre: "Note du jour", date: "2026-12-03", heure: "22:30" })).toBe(
			"Bonjour Note du jour",
		);
	});

	it("conserve la structure du gabarit : entête YAML intact, corps rempli, placeholders inconnus tels quels", () => {
		const gabarit = [
			"---",
			'titre: "{{titre}}"',
			"date: {{date}}",
			"auteur: {{auteur}}",
			"---",
			"",
			"# {{titre}}",
			"",
			"Créé le {{date}} à {{heure}}.",
			"",
		].join("\n");
		expect(remplirModele(gabarit, { titre: "Note du jour", date: "2026-12-03", heure: "22:30" })).toBe(
			['---', 'titre: "Note du jour"', "date: 2026-12-03", "auteur: {{auteur}}", "---", "", "# Note du jour", "", "Créé le 2026-12-03 à 22:30.", ""].join("\n"),
		);
	});

	it("remplace toutes les répétitions d'un même placeholder", () => {
		expect(remplirModele("{{titre}} — {{titre}}", { titre: "A", date: "x", heure: "x" })).toBe("A — A");
		expect(remplirModele("{{date}}/{{heure}} puis {{date}}", { titre: "T", date: "2026-12-03", heure: "22:30" })).toBe(
			"2026-12-03/22:30 puis 2026-12-03",
		);
	});
});

describe("contextePour", () => {
	it("formate la date en ISO YYYY-MM-DD et l'heure en HH:mm, zéros de tête compris (heure locale)", () => {
		expect(contextePour("Rapport", new Date(2026, 11, 3, 22, 30, 45))).toEqual({
			titre: "Rapport",
			date: "2026-12-03",
			heure: "22:30",
		});
		expect(contextePour("N", new Date(2026, 0, 7, 9, 5))).toEqual({ titre: "N", date: "2026-01-07", heure: "09:05" });
	});
});

describe("reglePour", () => {
	const regles = [
		{ dossier: "02", modele: "Modèles/Journal.md" },
		{ dossier: "02 Notes", modele: "Modèles/Note.md" },
	];

	it("fait correspondre un fichier directement ou en sous-dossier du dossier réglé", () => {
		expect(reglePour("02 Notes/foo.md", regles)).toEqual({ dossier: "02 Notes", modele: "Modèles/Note.md" });
		expect(reglePour("02 Notes/profond/a.md", regles)).toEqual({ dossier: "02 Notes", modele: "Modèles/Note.md" });
		expect(reglePour("02/journal.md", regles)).toEqual({ dossier: "02", modele: "Modèles/Journal.md" });
	});

	it("ne confond pas un préfixe de caractères avec un dossier : « 02 » ne capte pas « 0203 X »", () => {
		expect(reglePour("0203 X/a.md", regles)).toBeNull();
	});

	it("est insensible à la casse (dossier réglé, chemin du fichier)", () => {
		expect(reglePour("02 notes/foo.md", [{ dossier: "02 Notes", modele: "M" }])).toEqual({ dossier: "02 Notes", modele: "M" });
		expect(reglePour("02 NOTES/foo.md", [{ dossier: "02 notes", modele: "M" }])).toEqual({ dossier: "02 notes", modele: "M" });
	});

	it("normalise les séparateurs : un dossier réglé avec des \\ (chemin Windows) trouve le fichier", () => {
		expect(reglePour("02 Notes/Sub/a.md", [{ dossier: "02 Notes\\Sub", modele: "M" }])).toEqual({
			dossier: "02 Notes\\Sub",
			modele: "M",
		});
	});

	it("tolère un slash final sur le dossier réglé", () => {
		expect(reglePour("02 Notes/foo.md", [{ dossier: "02 Notes/", modele: "M" }])).toEqual({ dossier: "02 Notes/", modele: "M" });
	});

	it("la racine « / » règle tout le coffre (sémantique Templater, jamais un préfixe de caractères)", () => {
		expect(reglePour("02 Notes/a.md", [{ dossier: "/", modele: "M" }])).toEqual({ dossier: "/", modele: "M" });
		expect(reglePour("01 Inbox/b.md", [{ dossier: "/", modele: "M" }])).toEqual({ dossier: "/", modele: "M" });
	});

	it("compare les chemins en Unicode composé (NFC) : un dossier réglé composé trouve un chemin décomposé (NFD, macOS)", () => {
		const nfc = "Caf\u00e9"; // é précomposé (U+00E9)
		const nfd = "Café";
		expect(nfc).not.toBe(nfd); // deux formes binaires différentes du même nom
		expect(reglePour(`${nfd}/a.md`, [{ dossier: nfc, modele: "M" }])).toEqual({ dossier: nfc, modele: "M" });
	});

	it("la règle la plus profonde gagne (le plus de segments de chemin)", () => {
		expect(reglePour("02 Notes/sub/a.md", regles)).toEqual({ dossier: "02 Notes", modele: "Modèles/Note.md" });
		expect(reglePour("02/a/b.md", [...regles, { dossier: "02/a", modele: "M" }])).toEqual({ dossier: "02/a", modele: "M" });
	});

	it("renvoie null sans règle, ou pour un chemin hors de tous les dossiers réglés", () => {
		expect(reglePour("01 Inbox/a.md", [])).toBeNull();
		expect(reglePour("01 Inbox/a.md", regles)).toBeNull();
		expect(reglePour("2 Notes/a.md", [{ dossier: "02 Notes", modele: "M" }])).toBeNull();
	});
});

describe("chevauchent", () => {
	it("deux dossiers identiques se chevauchent", () => {
		expect(chevauchent("02 Notes", "02 Notes")).toBe(true);
	});

	it("l'un contient l'autre (ancêtre / descendant)", () => {
		expect(chevauchent("02", "02/Journal")).toBe(true);
		expect(chevauchent("02/Journal", "02")).toBe(true);
		expect(chevauchent("02 Notes", "02 Notes/Journal")).toBe(true);
		// « 02 » et « 02 Notes » sont deux dossiers distincts (préfixe de caractères ≠ sous-dossier).
		expect(chevauchent("02", "02 Notes")).toBe(false);
	});

	it("la racine « / » de Templater chevauche tout dossier réglé", () => {
		expect(chevauchent("/", "02 Notes")).toBe(true);
		expect(chevauchent("01 Inbox", "/")).toBe(true);
	});

	it("deux dossiers disjoints ne se chevauchent pas (jamais un préfixe de caractères)", () => {
		expect(chevauchent("03", "02 Notes")).toBe(false);
		expect(chevauchent("0203 X", "02")).toBe(false);
		expect(chevauchent("02 notes", "02 Notes")).toBe(true); // casse normalisée
	});
});

describe("reglesCorrigees", () => {
	it("conserve les règles valides en nettoyant les espaces", () => {
		expect(reglesCorrigees([{ dossier: " 02 Notes ", modele: " Modèles/Note.md " }])).toEqual([
			{ dossier: "02 Notes", modele: "Modèles/Note.md" },
		]);
	});

	it("jette les entrées mal formées (non-objet, champs absents ou non textuels, dossier vide)", () => {
		expect(
			reglesCorrigees([
				{ dossier: "02", modele: "M" },
				"x",
				null,
				{},
				{ dossier: 42, modele: "M" },
				{ dossier: "02", modele: "" },
				{ dossier: "  ", modele: "M" },
			]),
		).toEqual([{ dossier: "02", modele: "M" }]);
	});

	it("renvoie [] pour autre chose qu'une liste (data.json édité à la main)", () => {
		expect(reglesCorrigees("x")).toEqual([]);
		expect(reglesCorrigees({ dossier: "02" })).toEqual([]);
		expect(reglesCorrigees(undefined)).toEqual([]);
	});
});

/**
 * Environnement de test du branchement : un vrai plugin (réglages réels), un faux app dont
 * le vault est un `Events` augmenté des méthodes de lecture/écriture que le code appelle,
 * et un workspace qui retient le rappel de `onLayoutReady` (le test déclenche « layout prêt »).
 */
interface FauxFichier {
	path: string;
	basename: string;
	extension: string;
	stat: { size: number; ctime: number };
}

const manifeste = { id: "obsidian-notion", name: "Notion Flow" } as PluginManifest;

function creerEnvironnement(
	reglages: Partial<NotionFlowSettings>,
	options: { pluginsTemplater?: unknown } = {},
) {
	const contenus = new Map<string, string>();
	const fichiers = new Map<string, FauxFichier>();
	const vault = Object.assign(new Events(), {
		getAbstractFileByPath(chemin: string): FauxFichier | null {
			return fichiers.get(chemin) ?? null;
		},
		cachedRead(fichier: FauxFichier): string {
			return contenus.get(fichier.path) ?? "";
		},
		process: vi.fn(async (fichier: FauxFichier, fn: (data: string) => string) => {
			const nouveau = fn(contenus.get(fichier.path) ?? "");
			contenus.set(fichier.path, nouveau);
			return nouveau;
		}),
	});
	const workspace = Object.assign(new Events(), {
		pourLayoutReady: null as (() => void) | null,
		onLayoutReady(rappel: () => void): void {
			this.pourLayoutReady = rappel;
		},
	});
	const app = {
		vault,
		workspace,
		...(options.pluginsTemplater === undefined ? {} : { plugins: { plugins: { "templater-obsidian": { settings: options.pluginsTemplater } } } }),
	} as unknown as App;
	const plugin = new NotionFlowPlugin(app, manifeste);
	plugin.settings = { ...DEFAULT_SETTINGS, ...reglages };
	brancherModelesAuto(plugin);
	return { app, plugin, vault, workspace, contenus, fichiers };
}

function creerFichier(
	env: ReturnType<typeof creerEnvironnement>,
	chemin: string,
	options: { vide?: boolean } = {},
): FauxFichier {
	const vide = options.vide ?? true;
	const fichier: FauxFichier = {
		path: chemin,
		basename: chemin.split("/").pop()!.replace(/\.md$/, ""),
		extension: "md",
		stat: { size: vide ? 0 : 64, ctime: Date.now() },
	};
	env.fichiers.set(chemin, fichier);
	env.contenus.set(chemin, vide ? "" : "du contenu déjà là");
	return fichier;
}

function poserGabarit(env: ReturnType<typeof creerEnvironnement>, chemin: string, contenu: string): TFile {
	env.contenus.set(chemin, contenu);
	env.fichiers.set(chemin, {
		path: chemin,
		basename: chemin.split("/").pop()!,
		extension: "md",
		stat: { size: contenu.length, ctime: 0 },
	});
	return { path: chemin } as TFile;
}

describe("branchement vault.on(create)", () => {
	beforeEach(() => viderNotices());

	it("une note vide créée dans un dossier réglé est remplie depuis le gabarit", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Note.md" }],
		});
		poserGabarit(env, "Modèles/Note.md", "# {{titre}}\n\n{{date}} {{heure}}\n");
		env.workspace.pourLayoutReady?.();
		const fichier = creerFichier(env, "02 Notes/Nouvelle note.md");
		env.vault.trigger("create", fichier);
		await vi.waitFor(() => expect(env.contenus.get("02 Notes/Nouvelle note.md")).not.toBe(""));
		expect(env.vault.process).toHaveBeenCalledTimes(1);
		const ecrit = env.contenus.get("02 Notes/Nouvelle note.md")!;
		expect(ecrit).toContain("# Nouvelle note");
		expect(ecrit).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
	});

	it("les « create » de l'indexation initiale (avant layout prêt) sont ignorés", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Note.md" }],
		});
		poserGabarit(env, "Modèles/Note.md", "# {{titre}}\n");
		// Une note vide au ctime FRAIS (comme une vraie création) mais avant layout prêt :
		// seul le drapeau peut la bloquer — si elle était remplie, le drapeau serait mort.
		const jeune = creerFichier(env, "02 Notes/Jeune.md");
		env.vault.trigger("create", jeune);
		await new Promise((suite) => setTimeout(suite, 20));
		expect(env.vault.process).not.toHaveBeenCalled();
		expect(env.contenus.get("02 Notes/Jeune.md")).toBe("");
		// Layout prêt : une vraie nouvelle note est remplie ; une note au ctime ancien reste ignorée
		// (réindexation tardive) — la seconde garde, indépendante du drapeau.
		env.workspace.pourLayoutReady?.();
		const neuve = creerFichier(env, "02 Notes/Neuve.md");
		env.vault.trigger("create", neuve);
		await vi.waitFor(() => expect(env.contenus.get("02 Notes/Neuve.md")).toContain("# Neuve"));
		const vieille = creerFichier(env, "02 Notes/Ancienne.md");
		vieille.stat.ctime = Date.now() - 60_000;
		env.vault.trigger("create", vieille);
		await new Promise((suite) => setTimeout(suite, 20));
		expect(env.contenus.get("02 Notes/Ancienne.md")).toBe("");
	});

	it("une note non vide, hors dossier réglé, non .md, ou réglages coupés : rien ne s'écrit", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Note.md" }],
		});
		poserGabarit(env, "Modèles/Note.md", "# {{titre}}\n");
		env.workspace.pourLayoutReady?.();
		creerFichier(env, "02 Notes/Deja remplie.md", { vide: false });
		creerFichier(env, "01 Inbox/Other.md");
		creerFichier(env, "02 Notes/dessin.png").extension = "png";
		env.vault.trigger("create", env.fichiers.get("02 Notes/Deja remplie.md"));
		env.vault.trigger("create", env.fichiers.get("01 Inbox/Other.md"));
		env.vault.trigger("create", env.fichiers.get("02 Notes/dessin.png"));
		await new Promise((suite) => setTimeout(suite, 20));
		expect(env.vault.process).not.toHaveBeenCalled();
		// Réglages coupés : même note valide, rien.
		env.plugin.settings.modelesAutoActives = false;
		const fichier = creerFichier(env, "02 Notes/Apres coupure.md");
		env.vault.trigger("create", fichier);
		await new Promise((suite) => setTimeout(suite, 20));
		expect(env.vault.process).not.toHaveBeenCalled();
	});

	it("un gabarit introuvable ne bloque rien mais prévient (aucun échec silencieux)", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Manquant.md" }],
		});
		env.workspace.pourLayoutReady?.();
		const fichier = creerFichier(env, "02 Notes/Nouvelle.md");
		env.vault.trigger("create", fichier);
		await vi.waitFor(() => expect(messagesNotices()).toHaveLength(1));
		expect(messagesNotices()[0]).toContain("Modèles/Manquant.md");
		expect(env.vault.process).not.toHaveBeenCalled();
	});

	it("la règle la plus profonde s'applique au sous-dossier (bout en bout)", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [
				{ dossier: "02 Notes", modele: "Modèles/Note.md" },
				{ dossier: "02 Notes/Journal", modele: "Modèles/Journal.md" },
			],
		});
		poserGabarit(env, "Modèles/Note.md", "note");
		poserGabarit(env, "Modèles/Journal.md", "journal");
		env.workspace.pourLayoutReady?.();
		const fichier = creerFichier(env, "02 Notes/Journal/2026-12-03.md");
		env.vault.trigger("create", fichier);
		await vi.waitFor(() => expect(env.contenus.get("02 Notes/Journal/2026-12-03.md")).not.toBe(""));
		expect(env.contenus.get("02 Notes/Journal/2026-12-03.md")).toBe("journal");
	});

	it("Templater actif sur le dossier au moment de la création (règle ajoutée en session) : jamais d'écriture", async () => {
		const env = creerEnvironnement(
			{ modelesAutoActives: true, modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Note.md" }] },
			{ pluginsTemplater: { enable_folder_templates: true, folder_templates: [{ folder: "02 Notes", template: "t.md" }] } },
		);
		poserGabarit(env, "Modèles/Note.md", "# {{titre}}\n");
		env.workspace.pourLayoutReady?.();
		const fichier = creerFichier(env, "02 Notes/Nouvelle.md");
		env.vault.trigger("create", fichier);
		await new Promise((suite) => setTimeout(suite, 20));
		expect(env.vault.process).not.toHaveBeenCalled();
		expect(env.contenus.get("02 Notes/Nouvelle.md")).toBe("");
		// Templater désactivé ensuite : la même règle redevient opérante (lecture live).
		(env.app as unknown as { plugins?: unknown }).plugins = undefined;
		const fichier2 = creerFichier(env, "02 Notes/Après coupure.md");
		env.vault.trigger("create", fichier2);
		await vi.waitFor(() => expect(env.contenus.get("02 Notes/Après coupure.md")).toContain("#"));	});

	it("du contenu arrivé entre l'événement et l'écriture (frappe rapide) est préservé, jamais écrasé", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Note.md" }],
		});
		poserGabarit(env, "Modèles/Note.md", "# {{titre}}\n");
		env.workspace.pourLayoutReady?.();
		const fichier = creerFichier(env, "02 Notes/Tapée vite.md");
		env.vault.trigger("create", fichier);
		// La frappe de l'utilisateur (ou une synchro) atterrit avant que le handler n'écrive.
		env.contenus.set("02 Notes/Tapée vite.md", "tapé à la main");
		await new Promise((suite) => setTimeout(suite, 20));
		expect(env.contenus.get("02 Notes/Tapée vite.md")).toBe("tapé à la main");
	});

	it("un chemin de modèle sans l'extension .md est résolu (repli « .md »)", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "02 Notes", modele: "Modèles/Note" }],
		});
		poserGabarit(env, "Modèles/Note.md", "sans extension");
		env.workspace.pourLayoutReady?.();
		const fichier = creerFichier(env, "02 Notes/N.md");
		env.vault.trigger("create", fichier);
		await vi.waitFor(() => expect(env.contenus.get("02 Notes/N.md")).toBe("sans extension"));
		expect(messagesNotices()).toEqual([]);
	});

	it("la création du modèle lui-même dans un dossier réglé n'auto-remplit pas le modèle", async () => {
		const env = creerEnvironnement({
			modelesAutoActives: true,
			modelesAuto: [{ dossier: "Modèles", modele: "Modèles/Note.md" }],
		});
		poserGabarit(env, "Modèles/Note.md", "# {{titre}}\n");
		env.workspace.pourLayoutReady?.();
		const fichier = creerFichier(env, "Modèles/Note.md");
		env.vault.trigger("create", fichier);
		await new Promise((suite) => setTimeout(suite, 20));
		expect(env.vault.process).not.toHaveBeenCalled();
		expect(env.contenus.get("Modèles/Note.md")).toBe("");
	});
});
