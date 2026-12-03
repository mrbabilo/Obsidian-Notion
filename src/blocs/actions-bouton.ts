import type { App } from "obsidian";
import { Notice } from "obsidian";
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

function signaler(message: string): void {
	new Notice(message);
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
		signaler(t("action.urlRefusee", { valeur }));
		return;
	}
	// `noopener` : la page ouverte n'a pas accès à la fenêtre d'Obsidian.
	window.open(adresse, "_blank", "noopener,noreferrer");
}

async function ouvrirNote(valeur: string, cheminNote: string, app: App): Promise<void> {
	try {
		// Résout comme un lien [[valeur]] écrit dans la note (chemin relatif, alias de dossier…).
		await app.workspace.openLinkText(valeur, cheminNote);
	} catch {
		signaler(t("action.ouvertureEchec", { cible: valeur }));
	}
}

function insererTexte(valeur: string, app: App): void {
	const editeur = app.workspace.activeEditor?.editor;
	if (!editeur) {
		signaler(t("action.insertSansEditeur"));
		return;
	}
	editeur.replaceSelection(valeur);
}

/**
 * Exécute une action de bouton. `cheminNote` est la note qui contient le bouton (base des liens relatifs).
 * Ne rejette jamais : un échec (commande absente, URL refusée, pas d'éditeur, type inconnu…) donne une `Notice`.
 */
export async function executerAction(action: ActionBouton, app: App, cheminNote: string): Promise<void> {
	// `type` vient du YAML : malgré le typage, on ne s'y fie pas.
	const type: string = action.type;
	try {
		switch (type) {
			case "command":
				if (!executerCommandeParId(app, action.valeur)) {
					signaler(t("action.commandeIntrouvable", { id: action.valeur }));
				}
				return;
			case "url":
				ouvrirUrl(action.valeur);
				return;
			case "open":
				await ouvrirNote(action.valeur, cheminNote, app);
				return;
			case "insert":
				insererTexte(action.valeur, app);
				return;
			default:
				signaler(t("action.inconnue", { type }));
		}
	} catch {
		signaler(t("action.echec", { type }));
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
