import { MarkdownView, Notice, type App } from "obsidian";
import { t } from "../i18n";
import { executerCommandeParId } from "../interop-obsidian";
import type { ActionBouton } from "./types";

/*
 * Actions d'un bouton stylé.
 *
 * Le YAML d'une note n'est pas fiable (note partagée, importée, collée) : chaque valeur est
 * validée avant usage. Aucune fonction d'ici ne lève ni ne rejette : tout échec devient une
 * `Notice` en français (jamais d'échec silencieux).
 */

/** Schémas d'URL qu'un bouton peut ouvrir. Tout le reste (javascript:, data:, file:, obsidian:…) est refusé. */
const SCHEMAS_URL_AUTORISES = new Set(["http:", "https:", "mailto:"]);

/** Longueur maximale d'une valeur du YAML reprise dans une notice (le YAML est non fiable et peut être énorme). */
const LONGUEUR_MAX_CITATION = 80;

function signaler(message: string): void {
	new Notice(message);
}

/** Taille maximale d'une note-modèle lue pour `insert` (au-delà : refus, pas de lecture). */
const TAILLE_MAX_MODELE = 1024 * 1024;

/**
 * Valeur du YAML abrégée pour un message à l'utilisateur. Totale : une valeur qui n'est pas du
 * texte (nombre, `null`, objet… venus d'un YAML non fiable) ne fait jamais lever.
 */
function abreger(valeur: unknown): string {
	const texte = typeof valeur === "string" ? valeur : typeof valeur === "number" ? String(valeur) : "?";
	return texte.length <= LONGUEUR_MAX_CITATION ? texte : `${texte.slice(0, LONGUEUR_MAX_CITATION)}…`;
}

/**
 * Cible d'une action `open` / `insert` : retire `[[…]]` et l'alias `|…`, garde l'ancre `#Titre`.
 * `null` (et une notice) si la cible est vide ou contient un segment `..` (pas de sortie du coffre
 * ni de chemin relatif ambigu depuis une note partagée).
 */
function cibleNote(valeur: string): string | null {
	let cible = valeur.trim();
	if (cible.startsWith("[[") && cible.endsWith("]]")) cible = cible.slice(2, -2);
	cible = (cible.split("|")[0] ?? "").trim();
	if (cible === "") {
		signaler(t("action.cibleVide"));
		return null;
	}
	const chemin = cible.split("#")[0] ?? "";
	if (chemin.split(/[\\/]/).some((segment) => segment.trim() === "..")) {
		signaler(t("action.cibleInterdite", { cible: abreger(valeur) }));
		return null;
	}
	return cible;
}

/**
 * Adresse normalisée d'une URL autorisée, ou `null`. On ouvre `href` (forme analysée par `URL`),
 * pas le texte brut : les tabulations/retours insérés dans un schéma (`java\tscript:`) sont
 * traités comme le fera le navigateur, et la vérification porte sur ce qui sera réellement ouvert.
 */
function urlAutorisee(valeur: string): string | null {
	try {
		const url = new URL(valeur.trim());
		return SCHEMAS_URL_AUTORISES.has(url.protocol) ? url.href : null;
	} catch {
		return null;
	}
}

function ouvrirUrl(valeur: string): void {
	const adresse = urlAutorisee(valeur);
	if (adresse === null) {
		signaler(t("action.urlRefusee", { valeur: abreger(valeur) }));
		return;
	}
	// `noopener` : la page ouverte n'a pas accès à la fenêtre d'Obsidian.
	window.open(adresse, "_blank", "noopener,noreferrer");
}

/**
 * Ouvre une note ou un fichier du coffre, comme un clic sur le lien `[[valeur]]` écrit dans la note.
 * Choix assumé : comme pour un lien non résolu, une note absente est **créée** (comportement natif
 * d'`openLinkText`), pas refusée.
 */
async function ouvrirNote(valeur: string, cheminNote: string, app: App): Promise<void> {
	const cible = cibleNote(valeur);
	if (cible === null) return;
	try {
		await app.workspace.openLinkText(cible, cheminNote);
	} catch {
		signaler(t("action.ouvertureEchec", { cible: abreger(cible) }));
	}
}

/**
 * Insère le contenu d'une note-modèle au curseur de la note qui contient le bouton.
 * Aucun traitement de variables (`{{…}}`, Templater) ici : tâche 14.
 *
 * On n'écrit que dans l'éditeur **visible et propre à ce bloc** : un bloc peut être rendu dans une
 * transclusion, un aperçu au survol ou un autre panneau, où la vue active est une autre note ; et
 * en mode lecture l'éditeur existe encore mais est masqué. La vue est contrôlée *après* la lecture
 * du modèle (asynchrone), juste avant d'écrire : la note active a pu changer pendant l'attente.
 */
async function insererModele(valeur: string, cheminNote: string, app: App): Promise<void> {
	const cible = cibleNote(valeur);
	if (cible === null) return;
	// `getFirstLinkpathDest` attend un chemin de lien sans ancre.
	const lien = cible.split("#")[0] ?? cible;
	const modele = app.metadataCache.getFirstLinkpathDest(lien, cheminNote);
	if (!modele) {
		signaler(t("action.modeleIntrouvable", { cible: abreger(cible) }));
		return;
	}
	// Une image, un PDF ou un canvas collé dans l'éditeur n'aurait aucun sens ; et un fichier énorme
	// figerait l'éditeur : on refuse avant de lire.
	if (modele.extension !== "md") {
		signaler(t("action.modeleNonMarkdown", { cible: abreger(cible) }));
		return;
	}
	if (modele.stat.size > TAILLE_MAX_MODELE) {
		signaler(t("action.modeleTropGros", { cible: abreger(cible) }));
		return;
	}
	const contenu = await app.vault.cachedRead(modele);

	const vue = app.workspace.getActiveViewOfType(MarkdownView);
	if (!vue) {
		signaler(t("action.insertSansEditeur"));
		return;
	}
	if (vue.getMode() !== "source") {
		signaler(t("action.insertModeLecture"));
		return;
	}
	if (vue.file?.path !== cheminNote) {
		signaler(t("action.insertAutreNote"));
		return;
	}
	vue.editor.replaceSelection(contenu);
}

/**
 * Exécute une action de bouton. `cheminNote` est la note qui contient le bouton (base des liens relatifs).
 * Ne rejette jamais : un échec (commande absente, URL refusée, pas d'éditeur, type inconnu…) donne une `Notice`.
 */
export async function executerAction(action: ActionBouton, app: App, cheminNote: string): Promise<void> {
	try {
		// `type` vient du YAML : malgré le typage, on ne s'y fie pas (même la lecture de `action` est dans le `try`).
		const type: string = action.type;
		switch (type) {
			case "command":
				if (!executerCommandeParId(app, action.valeur)) {
					signaler(t("action.commandeIntrouvable", { id: abreger(action.valeur) }));
				}
				return;
			case "url":
				ouvrirUrl(action.valeur);
				return;
			case "open":
				await ouvrirNote(action.valeur, cheminNote, app);
				return;
			case "insert":
				await insererModele(action.valeur, cheminNote, app);
				return;
			default:
				signaler(t("action.inconnue", { type: abreger(type) }));
		}
	} catch {
		signaler(t("action.echec", { type: abreger((action as { type?: unknown } | null)?.type) }));
	}
}

/**
 * Exécute les actions d'un bouton **dans l'ordre, une à la fois** (chacune attend la fin de la
 * précédente). Une action en échec n'arrête pas les suivantes : son échec est signalé par sa
 * propre `Notice`, puis on continue.
 */
export async function executerActions(actions: readonly ActionBouton[], app: App, cheminNote: string): Promise<void> {
	for (const action of actions) {
		await executerAction(action, app, cheminNote);
	}
}
