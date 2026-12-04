import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App, Editor, MarkdownViewModeType, TFile } from "obsidian";
import { t } from "../../src/i18n";
import { executerAction, executerActions } from "../../src/blocs/actions-bouton";
import { creerElementBloc } from "../../src/blocs/rendu";
import type { ActionBouton, BlocConfig, ContexteRendu } from "../../src/blocs/types";
import { MarkdownView, creerVueMarkdown, messagesNotices, viderNotices } from "../mocks/obsidian";

interface OptionsEspions {
	commandeExiste?: boolean;
	ouvertureEchoue?: boolean;
	/** Contenu de la note-modèle (trouvée sous le nom `Modele`) ; `null` ou absent : modèle introuvable. */
	modele?: string | null;
	/** Extension du fichier modèle trouvé. Défaut : `md`. */
	extensionModele?: string;
	/** Taille du fichier modèle en octets (`stat.size`). Défaut : celle de son contenu. */
	tailleModele?: number;
	/** Pas de vue Markdown active du tout. */
	sansVue?: boolean;
	/** `source` = édition (aperçu en direct compris), `preview` = lecture. Défaut : `source`. */
	mode?: MarkdownViewModeType;
	/** Chemin de la note affichée dans la vue active. Défaut : `Notes/N.md`. */
	cheminVue?: string | null;
}

interface Espions {
	app: App;
	executeCommandById: ReturnType<typeof vi.fn<(id: string) => boolean>>;
	openLinkText: ReturnType<typeof vi.fn<(lien: string, source: string) => Promise<void>>>;
	replaceSelection: ReturnType<typeof vi.fn<(texte: string) => void>>;
	getFirstLinkpathDest: ReturnType<typeof vi.fn<(lien: string, source: string) => TFile | null>>;
	cachedRead: ReturnType<typeof vi.fn<(fichier: TFile) => Promise<string>>>;
}

/** Faux `app` : commandes, ouverture de lien, résolution/lecture de modèle et vue Markdown active. */
function creerEspions(options: OptionsEspions = {}): Espions {
	const executeCommandById = vi.fn<(id: string) => boolean>(() => options.commandeExiste ?? true);
	const openLinkText = vi.fn<(lien: string, source: string) => Promise<void>>(async () => {
		if (options.ouvertureEchoue) throw new Error("échec d'ouverture");
	});
	const replaceSelection = vi.fn<(texte: string) => void>();
	const getFirstLinkpathDest = vi.fn<(lien: string, source: string) => TFile | null>((lien) =>
		lien === "Modele" && typeof options.modele === "string"
			? ({
					path: "Modeles/Modele.md",
					extension: options.extensionModele ?? "md",
					stat: { size: options.tailleModele ?? options.modele.length },
				} as TFile)
			: null,
	);
	const cachedRead = vi.fn<(fichier: TFile) => Promise<string>>(async () => options.modele ?? "");
	const vue = options.sansVue
		? null
		: creerVueMarkdown({
				chemin: options.cheminVue === undefined ? "Notes/N.md" : options.cheminVue,
				mode: options.mode ?? "source",
				editeur: { replaceSelection } as unknown as Editor,
			});
	const app = {
		commands: { executeCommandById },
		workspace: {
			openLinkText,
			getActiveViewOfType: <T>(type: new (...args: never[]) => T): T | null => (vue instanceof type ? vue : null),
		},
		metadataCache: { getFirstLinkpathDest },
		vault: { cachedRead },
	} as unknown as App;
	return { app, executeCommandById, openLinkText, replaceSelection, getFirstLinkpathDest, cachedRead };
}

let ouvrir: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	viderNotices();
	ouvrir = vi.spyOn(window, "open").mockImplementation(() => null);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("executerAction — chaque type appelle la bonne API", () => {
	it("command : exécute la commande par id, sans notice", async () => {
		const { app, executeCommandById } = creerEspions();
		await executerAction({ type: "command", valeur: "editor:toggle-bold" }, app, "N.md");
		expect(executeCommandById).toHaveBeenCalledExactlyOnceWith("editor:toggle-bold");
		expect(messagesNotices()).toEqual([]);
	});

	it("command inexistante : une notice en français, jamais d'échec silencieux", async () => {
		const { app } = creerEspions({ commandeExiste: false });
		await executerAction({ type: "command", valeur: "plugin:absent" }, app, "N.md");
		expect(messagesNotices()).toEqual([t("action.commandeIntrouvable", { id: "plugin:absent" })]);
	});

	it("url https : ouverture externe, avec l'adresse demandée", async () => {
		const { app } = creerEspions();
		await executerAction({ type: "url", valeur: "https://exemple.org/page?a=1" }, app, "N.md");
		expect(ouvrir).toHaveBeenCalledTimes(1);
		expect(ouvrir).toHaveBeenCalledWith("https://exemple.org/page?a=1", "_blank", "noopener,noreferrer");
		expect(messagesNotices()).toEqual([]);
	});

	it("url http et mailto sont acceptées (casse du schéma et espaces autour tolérés)", async () => {
		const { app } = creerEspions();
		await executerAction({ type: "url", valeur: "http://exemple.org" }, app, "N.md");
		await executerAction({ type: "url", valeur: "mailto:moi@exemple.org" }, app, "N.md");
		await executerAction({ type: "url", valeur: "  HTTPS://exemple.org  " }, app, "N.md");
		expect(ouvrir.mock.calls).toEqual([
			["http://exemple.org/", "_blank", "noopener,noreferrer"],
			["mailto:moi@exemple.org", "_blank", "noopener,noreferrer"],
			// Adresse normalisée : schéma en minuscules, espaces retirés, chemin « / » ajouté.
			["https://exemple.org/", "_blank", "noopener,noreferrer"],
		]);
		expect(messagesNotices()).toEqual([]);
	});

	it("url dangereuse : notice et aucune ouverture", async () => {
		const { app } = creerEspions();
		const dangereuses = [
			"javascript:alert(1)",
			"JavaScript:alert(1)",
			" java\tscript:alert(1)",
			"jav\nascript:alert(1)",
			"data:text/html,<script>alert(1)</script>",
			"file:///etc/passwd",
			"vbscript:msgbox(1)",
			"ftp://exemple.org/a",
			"blob:https://exemple.org/uuid",
			"ws://exemple.org/socket",
			"wss://exemple.org/socket",
			"app://local/secret",
			"obsidian://open?vault=x",
			"//exemple.org",
			"exemple.org",
			"pas une url",
		];
		for (const valeur of dangereuses) {
			viderNotices();
			await executerAction({ type: "url", valeur }, app, "N.md");
			expect(messagesNotices(), valeur).toEqual([t("action.urlRefusee", { valeur })]);
		}
		expect(ouvrir).not.toHaveBeenCalled();
	});

	it("open : ouvre la note avec le chemin de la note source", async () => {
		const { app, openLinkText } = creerEspions();
		await executerAction({ type: "open", valeur: "Projets/Plan" }, app, "Notes/N.md");
		expect(openLinkText).toHaveBeenCalledExactlyOnceWith("Projets/Plan", "Notes/N.md");
		expect(messagesNotices()).toEqual([]);
	});

	it("open : un échec d'ouverture donne une notice, pas une exception", async () => {
		const { app } = creerEspions({ ouvertureEchoue: true });
		await expect(executerAction({ type: "open", valeur: "Plan" }, app, "N.md")).resolves.toBeUndefined();
		expect(messagesNotices()).toEqual([t("action.ouvertureEchec", { cible: "Plan" })]);
	});

	it("insert : insère le contenu du modèle dans la note en édition, lu par chemin résolu depuis la note du bloc", async () => {
		const { app, replaceSelection, getFirstLinkpathDest, cachedRead } = creerEspions({ modele: "- [ ] tâche\n" });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(getFirstLinkpathDest).toHaveBeenCalledExactlyOnceWith("Modele", "Notes/N.md");
		expect(cachedRead).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ path: "Modeles/Modele.md" }));
		expect(replaceSelection).toHaveBeenCalledExactlyOnceWith("- [ ] tâche\n");
		expect(messagesNotices()).toEqual([]);
	});

	it("insert : ne traite aucune variable, le contenu est inséré tel quel (Templater = tâche 14)", async () => {
		const { app, replaceSelection } = creerEspions({ modele: "Date : {{date}} <% tp.date.now() %>" });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(replaceSelection).toHaveBeenCalledExactlyOnceWith("Date : {{date}} <% tp.date.now() %>");
	});

	it("insert : accepte [[Modele]] et Modele#Titre (retire crochets, alias et ancre pour résoudre le fichier)", async () => {
		for (const valeur of ["[[Modele]]", "[[Modele|alias]]", "Modele#Titre", "[[Modele#Titre]]"]) {
			const { app, replaceSelection, getFirstLinkpathDest } = creerEspions({ modele: "x" });
			await executerAction({ type: "insert", valeur }, app, "Notes/N.md");
			expect(getFirstLinkpathDest, valeur).toHaveBeenCalledExactlyOnceWith("Modele", "Notes/N.md");
			expect(replaceSelection, valeur).toHaveBeenCalledTimes(1);
		}
	});

	it("insert : modèle introuvable → notice, rien n'est écrit ni lu", async () => {
		const { app, replaceSelection, cachedRead } = creerEspions({ modele: null });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(messagesNotices()).toEqual([t("action.modeleIntrouvable", { cible: "Modele" })]);
		expect(cachedRead).not.toHaveBeenCalled();
		expect(replaceSelection).not.toHaveBeenCalled();
	});

	it("insert : un modèle vide est inséré sans erreur (la note existe, son contenu est vide)", async () => {
		const { app, replaceSelection } = creerEspions({ modele: "" });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(replaceSelection).toHaveBeenCalledExactlyOnceWith("");
		expect(messagesNotices()).toEqual([]);
	});

	it("insert en mode lecture : notice précise, rien n'est écrit (l'éditeur est masqué)", async () => {
		const { app, replaceSelection } = creerEspions({ modele: "x", mode: "preview" });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(messagesNotices()).toEqual([t("action.insertModeLecture")]);
		expect(replaceSelection).not.toHaveBeenCalled();
	});

	it("insert quand la note active n'est pas celle du bloc (transclusion, aperçu au survol) : notice, rien n'est écrit", async () => {
		const { app, replaceSelection } = creerEspions({ modele: "x", cheminVue: "Autre/Hote.md" });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(messagesNotices()).toEqual([t("action.insertAutreNote")]);
		expect(replaceSelection).not.toHaveBeenCalled();
	});

	it("insert quand la vue active n'a pas de fichier : traité comme une autre note", async () => {
		const { app, replaceSelection } = creerEspions({ modele: "x", cheminVue: null });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(messagesNotices()).toEqual([t("action.insertAutreNote")]);
		expect(replaceSelection).not.toHaveBeenCalled();
	});

	it("insert sans vue Markdown active : notice, aucune exception", async () => {
		const { app, replaceSelection } = creerEspions({ modele: "x", sansVue: true });
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(messagesNotices()).toEqual([t("action.insertSansEditeur")]);
		expect(replaceSelection).not.toHaveBeenCalled();
	});

	it("insert : la vue active est demandée par type MarkdownView", async () => {
		const { app } = creerEspions({ modele: "x" });
		const espion = vi.spyOn(app.workspace, "getActiveViewOfType");
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(espion).toHaveBeenCalledExactlyOnceWith(MarkdownView);
	});

	it("insert : la vue est contrôlée après la lecture du modèle (la note active peut changer pendant l'attente)", async () => {
		const { app, replaceSelection, cachedRead } = creerEspions({ modele: "x" });
		cachedRead.mockImplementation(async () => {
			// Pendant la lecture, l'utilisateur passe en lecture seule.
			const lecture = creerVueMarkdown({ chemin: "Notes/N.md", mode: "preview", editeur: { replaceSelection } as unknown as Editor });
			(app.workspace as unknown as { getActiveViewOfType: unknown }).getActiveViewOfType = (type: new () => unknown) =>
				lecture instanceof type ? lecture : null;
			return "x";
		});
		await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
		expect(replaceSelection).not.toHaveBeenCalled();
		expect(messagesNotices()).toEqual([t("action.insertModeLecture")]);
	});

	it("insert : refuse un modèle qui n'est pas une note Markdown (image, PDF…) : notice, rien n'est lu ni écrit", async () => {
		for (const extension of ["png", "pdf", "canvas", ""]) {
			viderNotices();
			const { app, cachedRead, replaceSelection } = creerEspions({ modele: "contenu", extensionModele: extension });
			await executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md");
			expect(messagesNotices(), extension).toEqual([t("action.modeleNonMarkdown", { cible: "Modele" })]);
			expect(cachedRead).not.toHaveBeenCalled();
			expect(replaceSelection).not.toHaveBeenCalled();
		}
	});

	it("insert : refuse un modèle de plus de 1 Mo (notice, rien n'est lu) mais accepte exactement 1 Mo", async () => {
		const trop = creerEspions({ modele: "x", tailleModele: 1024 * 1024 + 1 });
		await executerAction({ type: "insert", valeur: "Modele" }, trop.app, "Notes/N.md");
		expect(messagesNotices()).toEqual([t("action.modeleTropGros", { cible: "Modele" })]);
		expect(trop.cachedRead).not.toHaveBeenCalled();
		expect(trop.replaceSelection).not.toHaveBeenCalled();

		viderNotices();
		const limite = creerEspions({ modele: "x", tailleModele: 1024 * 1024 });
		await executerAction({ type: "insert", valeur: "Modele" }, limite.app, "Notes/N.md");
		expect(messagesNotices()).toEqual([]);
		expect(limite.replaceSelection).toHaveBeenCalledExactlyOnceWith("x");
	});

	it("insert : cible vide ou avec « .. » refusée avant toute lecture", async () => {
		const { app, getFirstLinkpathDest, replaceSelection } = creerEspions({ modele: "x" });
		await executerAction({ type: "insert", valeur: "  " }, app, "Notes/N.md");
		await executerAction({ type: "insert", valeur: "../secret" }, app, "Notes/N.md");
		expect(messagesNotices()).toEqual([t("action.cibleVide"), t("action.cibleInterdite", { cible: "../secret" })]);
		expect(getFirstLinkpathDest).not.toHaveBeenCalled();
		expect(replaceSelection).not.toHaveBeenCalled();
	});

	it("open : valeur vide → notice, aucune ouverture", async () => {
		const { app, openLinkText } = creerEspions();
		for (const valeur of ["", "   ", "[[]]", "[[ ]]"]) {
			await executerAction({ type: "open", valeur }, app, "N.md");
		}
		expect(messagesNotices()).toEqual(Array<string>(4).fill(t("action.cibleVide")));
		expect(openLinkText).not.toHaveBeenCalled();
	});

	it("open : refuse « .. » dans le chemin (notice), y compris avec antislash et ancre", async () => {
		const { app, openLinkText } = creerEspions();
		const refusees = ["../x", "a/../b", "..\\x", "[[../x]]", "dossier/..", "x/../../y#Titre"];
		for (const valeur of refusees) {
			viderNotices();
			await executerAction({ type: "open", valeur }, app, "N.md");
			expect(messagesNotices(), valeur).toEqual([t("action.cibleInterdite", { cible: valeur })]);
		}
		expect(openLinkText).not.toHaveBeenCalled();
	});

	it("open : accepte un nom contenant des points (« v1..2 », « Note... ») : seul le segment « .. » est refusé", async () => {
		const { app, openLinkText } = creerEspions();
		await executerAction({ type: "open", valeur: "v1..2" }, app, "N.md");
		await executerAction({ type: "open", valeur: "Note..." }, app, "N.md");
		expect(openLinkText).toHaveBeenCalledTimes(2);
		expect(messagesNotices()).toEqual([]);
	});

	it("open : retire les crochets d'un wikilink et garde l'ancre (Note#Titre)", async () => {
		const { app, openLinkText } = creerEspions();
		await executerAction({ type: "open", valeur: "[[Note]]" }, app, "Notes/N.md");
		await executerAction({ type: "open", valeur: "Note#Titre" }, app, "Notes/N.md");
		await executerAction({ type: "open", valeur: "[[Note#Titre|alias]]" }, app, "Notes/N.md");
		expect(openLinkText.mock.calls).toEqual([
			["Note", "Notes/N.md"],
			["Note#Titre", "Notes/N.md"],
			["Note#Titre", "Notes/N.md"],
		]);
		expect(messagesNotices()).toEqual([]);
	});

	it("les valeurs du YAML reprises dans les notices sont tronquées (~80 caractères)", async () => {
		const { app } = creerEspions({ commandeExiste: false, modele: null });
		const longue = "x".repeat(500);
		await executerAction({ type: "url", valeur: `javascript:${longue}` }, app, "N.md");
		await executerAction({ type: "command", valeur: longue }, app, "N.md");
		await executerAction({ type: "insert", valeur: longue }, app, "N.md");
		await executerAction({ type: "teleporter" as ActionBouton["type"], valeur: "v" }, app, "N.md");
		await executerAction({ type: longue as ActionBouton["type"], valeur: "v" }, app, "N.md");
		const messages = messagesNotices();
		expect(messages).toHaveLength(5);
		for (const message of messages) {
			expect(message.length, message).toBeLessThan(170);
			expect(message).not.toContain("x".repeat(100));
		}
		expect(messages[1]).toContain("…");
		// Une valeur courte n'est pas modifiée.
		viderNotices();
		await executerAction({ type: "command", valeur: "plugin:court" }, app, "N.md");
		expect(messagesNotices()).toEqual([t("action.commandeIntrouvable", { id: "plugin:court" })]);
	});

	it("action inconnue : notice d'échec", async () => {
		const { app, executeCommandById, openLinkText, replaceSelection } = creerEspions();
		const inconnue = { type: "teleporter", valeur: "x" } as unknown as ActionBouton;
		await executerAction(inconnue, app, "N.md");
		expect(messagesNotices()).toEqual([t("action.inconnue", { type: "teleporter" })]);
		expect(executeCommandById).not.toHaveBeenCalled();
		expect(openLinkText).not.toHaveBeenCalled();
		expect(replaceSelection).not.toHaveBeenCalled();
		expect(ouvrir).not.toHaveBeenCalled();
	});

	it("ne rejette jamais, même quand le type d'action n'est pas une chaîne (YAML non fiable)", async () => {
		const { app } = creerEspions();
		for (const type of [42, null, undefined, { a: 1 }, ["x"], true]) {
			viderNotices();
			const action = { type, valeur: "x" } as unknown as ActionBouton;
			await expect(executerAction(action, app, "N.md")).resolves.toBeUndefined();
			expect(messagesNotices(), String(type)).toHaveLength(1);
		}
		viderNotices();
		await expect(executerAction({ type: 42 as never, valeur: "x" }, app, "N.md")).resolves.toBeUndefined();
		expect(messagesNotices()).toEqual([t("action.inconnue", { type: "42" })]);
		// Une action elle-même invalide ne fait pas rejeter non plus.
		viderNotices();
		await expect(executerAction(null as unknown as ActionBouton, app, "N.md")).resolves.toBeUndefined();
		expect(messagesNotices()).toHaveLength(1);
	});

	it("ne lève jamais, même quand l'API lève : notice d'échec inattendu", async () => {
		const { app, replaceSelection } = creerEspions({ modele: "x" });
		replaceSelection.mockImplementation(() => {
			throw new Error("éditeur cassé");
		});
		await expect(executerAction({ type: "insert", valeur: "Modele" }, app, "Notes/N.md")).resolves.toBeUndefined();
		expect(messagesNotices()).toEqual([t("action.echec", { type: "insert" })]);

		viderNotices();
		ouvrir.mockImplementation(() => {
			throw new Error("fenêtre refusée");
		});
		await expect(
			executerAction({ type: "url", valeur: "https://exemple.org" }, app, "N.md"),
		).resolves.toBeUndefined();
		expect(messagesNotices()).toEqual([t("action.echec", { type: "url" })]);
	});
});

describe("executerActions — enchaînement", () => {
	it("exécute les actions dans l'ordre, l'une après l'autre", async () => {
		const journal: string[] = [];
		const { app, executeCommandById, openLinkText, replaceSelection } = creerEspions({ modele: "texte" });
		executeCommandById.mockImplementation((id) => {
			journal.push(`command:${id}`);
			return true;
		});
		openLinkText.mockImplementation(async (lien) => {
			// Une ouverture lente : l'action suivante ne doit pas démarrer avant la fin de celle-ci.
			journal.push(`open:début:${lien}`);
			await new Promise((resolve) => setTimeout(resolve, 15));
			journal.push(`open:fin:${lien}`);
		});
		replaceSelection.mockImplementation((texte) => {
			journal.push(`insert:${texte}`);
		});
		await executerActions(
			[
				{ type: "command", valeur: "a:un" },
				{ type: "open", valeur: "Note" },
				{ type: "insert", valeur: "Modele" },
				{ type: "command", valeur: "a:deux" },
			],
			app,
			"Notes/N.md",
		);
		expect(journal).toEqual(["command:a:un", "open:début:Note", "open:fin:Note", "insert:texte", "command:a:deux"]);
	});

	it("continue après une action en échec et signale chaque échec", async () => {
		const { app, executeCommandById, replaceSelection } = creerEspions({ modele: "x", sansVue: true });
		executeCommandById.mockImplementation((id) => id !== "a:absente");
		await executerActions(
			[
				{ type: "command", valeur: "a:absente" },
				{ type: "insert", valeur: "Modele" },
				{ type: "command", valeur: "a:ok" },
				{ type: "url", valeur: "javascript:alert(1)" },
				{ type: "url", valeur: "https://exemple.org" },
			],
			app,
			"Notes/N.md",
		);
		expect(messagesNotices()).toEqual([
			t("action.commandeIntrouvable", { id: "a:absente" }),
			t("action.insertSansEditeur"),
			t("action.urlRefusee", { valeur: "javascript:alert(1)" }),
		]);
		expect(executeCommandById).toHaveBeenLastCalledWith("a:ok");
		expect(replaceSelection).not.toHaveBeenCalled();
		expect(ouvrir).toHaveBeenCalledTimes(1);
	});

	it("accepte une liste vide sans rien faire", async () => {
		const { app } = creerEspions();
		await expect(executerActions([], app, "N.md")).resolves.toBeUndefined();
		expect(messagesNotices()).toEqual([]);
	});
});

describe("clic sur le bouton rendu (jsdom)", () => {
	function rendreBouton(actions: ActionBouton[], espions: Espions): HTMLButtonElement {
		const config: BlocConfig = { type: "button", label: "Go", actions };
		const ctx = { app: espions.app, plugin: {}, sourcePath: "Notes/N.md" } as unknown as ContexteRendu;
		const racine = creerElementBloc("button", config, ctx, document);
		document.body.append(racine);
		const bouton = racine.querySelector("button");
		if (!bouton) throw new Error("bouton absent");
		return bouton;
	}

	afterEach(() => {
		document.body.replaceChildren();
	});

	it("un clic exécute les actions du bouton dans l'ordre", async () => {
		const espions = creerEspions();
		const bouton = rendreBouton(
			[
				{ type: "command", valeur: "a:un" },
				{ type: "open", valeur: "Plan" },
				{ type: "url", valeur: "https://exemple.org" },
			],
			espions,
		);
		bouton.click();
		await vi.waitFor(() => expect(ouvrir).toHaveBeenCalledTimes(1));
		expect(espions.executeCommandById).toHaveBeenCalledExactlyOnceWith("a:un");
		expect(espions.openLinkText).toHaveBeenCalledExactlyOnceWith("Plan", "Notes/N.md");
		await vi.waitFor(() => expect(bouton.disabled).toBe(false));
	});

	it("le clic appelle preventDefault, même pendant l'exécution (un callout ne bascule pas en source)", async () => {
		const espions = creerEspions();
		let terminer: () => void = () => {};
		espions.openLinkText.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					terminer = resolve;
				}),
		);
		const bouton = rendreBouton([{ type: "open", valeur: "Plan" }], espions);
		const premier = new MouseEvent("click", { bubbles: true, cancelable: true });
		bouton.dispatchEvent(premier);
		expect(premier.defaultPrevented).toBe(true);
		await vi.waitFor(() => expect(bouton.disabled).toBe(true));
		const second = new MouseEvent("click", { bubbles: true, cancelable: true });
		bouton.dispatchEvent(second);
		expect(second.defaultPrevented).toBe(true);
		terminer();
		await vi.waitFor(() => expect(bouton.disabled).toBe(false));
	});

	it("désactive le bouton pendant l'exécution : un double clic ne rejoue pas les actions", async () => {
		const espions = creerEspions();
		let terminer: () => void = () => {};
		espions.openLinkText.mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					terminer = resolve;
				}),
		);
		const bouton = rendreBouton([{ type: "open", valeur: "Plan" }], espions);
		bouton.click();
		await vi.waitFor(() => expect(espions.openLinkText).toHaveBeenCalledTimes(1));
		expect(bouton.disabled).toBe(true);
		bouton.click();
		bouton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
		expect(espions.openLinkText).toHaveBeenCalledTimes(1);
		terminer();
		await vi.waitFor(() => expect(bouton.disabled).toBe(false));
		expect(espions.openLinkText).toHaveBeenCalledTimes(1);
		// Réactivé : un nouveau clic rejoue.
		bouton.click();
		await vi.waitFor(() => expect(espions.openLinkText).toHaveBeenCalledTimes(2));
		terminer();
		await vi.waitFor(() => expect(bouton.disabled).toBe(false));
	});

	it("réactive le bouton même quand une action échoue, et signale l'échec", async () => {
		const espions = creerEspions({ commandeExiste: false });
		const bouton = rendreBouton([{ type: "command", valeur: "a:absente" }], espions);
		bouton.click();
		await vi.waitFor(() => expect(messagesNotices()).toHaveLength(1));
		await vi.waitFor(() => expect(bouton.disabled).toBe(false));
	});

	it("ne plante pas : bouton sans action exécutable (liste vide) ni app incomplète", async () => {
		const espions = creerEspions();
		const vide = rendreBouton([], espions);
		expect(() => vide.click()).not.toThrow();
		await vi.waitFor(() => expect(vide.disabled).toBe(false));

		const cassee = rendreBouton([{ type: "command", valeur: "a:b" }], { ...espions, app: {} as App });
		expect(() => cassee.click()).not.toThrow();
		await vi.waitFor(() => expect(messagesNotices()).toHaveLength(1));
		await vi.waitFor(() => expect(cassee.disabled).toBe(false));
	});
});
