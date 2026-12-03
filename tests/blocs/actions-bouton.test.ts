import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App } from "obsidian";
import { t } from "../../src/i18n";
import { executerAction, executerActions } from "../../src/blocs/actions-bouton";
import { creerElementBloc } from "../../src/blocs/rendu";
import type { ActionBouton, BlocConfig, ContexteRendu } from "../../src/blocs/types";
import { messagesNotices, viderNotices } from "../mocks/obsidian";

interface Espions {
	app: App;
	executeCommandById: ReturnType<typeof vi.fn<(id: string) => boolean>>;
	openLinkText: ReturnType<typeof vi.fn<(lien: string, source: string) => Promise<void>>>;
	replaceSelection: ReturnType<typeof vi.fn<(texte: string) => void>>;
}

/** Faux `app` : commandes, ouverture de lien et éditeur actif (désactivable). */
function creerEspions(options: { commandeExiste?: boolean; sansEditeur?: boolean; ouvertureEchoue?: boolean } = {}): Espions {
	const executeCommandById = vi.fn<(id: string) => boolean>(() => options.commandeExiste ?? true);
	const openLinkText = vi.fn<(lien: string, source: string) => Promise<void>>(async () => {
		if (options.ouvertureEchoue) throw new Error("échec d'ouverture");
	});
	const replaceSelection = vi.fn<(texte: string) => void>();
	const app = {
		commands: { executeCommandById },
		workspace: {
			openLinkText,
			activeEditor: options.sansEditeur ? null : { editor: { replaceSelection } },
		},
	} as unknown as App;
	return { app, executeCommandById, openLinkText, replaceSelection };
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
		expect(ouvrir.mock.calls[0]?.[0]).toBe("https://exemple.org/page?a=1");
		expect(messagesNotices()).toEqual([]);
	});

	it("url http et mailto sont acceptées (casse du schéma et espaces autour tolérés)", async () => {
		const { app } = creerEspions();
		await executerAction({ type: "url", valeur: "http://exemple.org" }, app, "N.md");
		await executerAction({ type: "url", valeur: "mailto:moi@exemple.org" }, app, "N.md");
		await executerAction({ type: "url", valeur: "  HTTPS://exemple.org  " }, app, "N.md");
		expect(ouvrir).toHaveBeenCalledTimes(3);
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

	it("insert : insère le texte tel quel dans l'éditeur actif, au curseur", async () => {
		const { app, replaceSelection } = creerEspions();
		await executerAction({ type: "insert", valeur: "- [ ] tâche\n" }, app, "N.md");
		expect(replaceSelection).toHaveBeenCalledExactlyOnceWith("- [ ] tâche\n");
		expect(messagesNotices()).toEqual([]);
	});

	it("insert sans éditeur actif : notice, aucune exception", async () => {
		const { app, replaceSelection } = creerEspions({ sansEditeur: true });
		await executerAction({ type: "insert", valeur: "x" }, app, "N.md");
		expect(replaceSelection).not.toHaveBeenCalled();
		expect(messagesNotices()).toEqual([t("action.insertSansEditeur")]);
	});

	it("insert avec un activeEditor sans éditeur (vue sans texte) : notice", async () => {
		const { app } = creerEspions();
		(app.workspace as unknown as { activeEditor: unknown }).activeEditor = { file: null };
		await executerAction({ type: "insert", valeur: "x" }, app, "N.md");
		expect(messagesNotices()).toEqual([t("action.insertSansEditeur")]);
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

	it("ne lève jamais, même quand l'API lève : notice d'échec inattendu", async () => {
		const { app, replaceSelection } = creerEspions();
		replaceSelection.mockImplementation(() => {
			throw new Error("éditeur cassé");
		});
		await expect(executerAction({ type: "insert", valeur: "x" }, app, "N.md")).resolves.toBeUndefined();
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
		const { app, executeCommandById, openLinkText, replaceSelection } = creerEspions();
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
				{ type: "insert", valeur: "texte" },
				{ type: "command", valeur: "a:deux" },
			],
			app,
			"N.md",
		);
		expect(journal).toEqual(["command:a:un", "open:début:Note", "open:fin:Note", "insert:texte", "command:a:deux"]);
	});

	it("continue après une action en échec et signale chaque échec", async () => {
		const { app, executeCommandById, replaceSelection } = creerEspions({ sansEditeur: true });
		executeCommandById.mockImplementation((id) => id !== "a:absente");
		await executerActions(
			[
				{ type: "command", valeur: "a:absente" },
				{ type: "insert", valeur: "x" },
				{ type: "command", valeur: "a:ok" },
				{ type: "url", valeur: "javascript:alert(1)" },
				{ type: "url", valeur: "https://exemple.org" },
			],
			app,
			"N.md",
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
		const racine = creerElementBloc("button", config, ctx);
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
