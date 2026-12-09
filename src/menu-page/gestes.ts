/**
 * Gestes du menu de la page : l'exécution réelle des actions du registre, sur la note reçue.
 *
 * Chaque geste n'utilise que des API publiques d'Obsidian (`fileManager.generateMarkdownLink`,
 * `vault.cachedRead`/`read`/`create`/`trash`) : les réglages de liens et la corbeille choisie par
 * l'auteur restent ceux d'Obsidian, rien n'est déduit ni contourné. Un geste ne rejette jamais —
 * toute panne est une notice française nommant ce qui n'a pas pu être fait (même contrat que les
 * actions du bloc-bouton). Les fichiers qui ne sont pas du texte (image, PDF…) ne peuvent pas
 * être copiés en contenu ni dupliqués : `vault.read`/`create` écrivent du texte, un binaire
 * sortirait corrompu — la notice le dit, « lien » et « corbeille » restent possibles.
 */
import { Notice, type App, type TFile } from "obsidian";
import { t } from "../i18n";
import { nomCopie } from "./plans";

/** Extensions de fichiers texte : les gestes « contenu » et « dupliquer » n'ont de sens que là. */
const EXTENSIONS_TEXTE = ["md", "canvas"];

/**
 * Exécute l'action `id` du registre sur `fichier`. Ne lève jamais : le geste est appelé depuis un
 * clic (une exception sortirait en rejet non géré) ; l'inconnu est dit, pas avalé.
 */
export async function executerActionPage(app: App, fichier: TFile, id: string): Promise<void> {
	switch (id) {
		case "copier-lien": {
			try {
				const lien = app.fileManager.generateMarkdownLink(fichier, "");
				await copier(lien, "menuPage.fait.copieLien");
			} catch {
				new Notice(t("menuPage.echec.copie"));
			}
			return;
		}
		case "copier-contenu": {
			if (!estTextuel(fichier)) {
				new Notice(t("menuPage.fichierNonTexte"));
				return;
			}
			try {
				await copier(await app.vault.cachedRead(fichier), "menuPage.fait.copieContenu");
			} catch {
				new Notice(t("menuPage.echec.copie"));
			}
			return;
		}
		case "dupliquer": {
			if (!estTextuel(fichier)) {
				new Notice(t("menuPage.fichierNonTexte"));
				return;
			}
			await dupliquer(app, fichier);
			return;
		}
		case "corbeille":
			await mettreCorbeille(app, fichier);
			return;
		default:
			new Notice(t("menuPage.actionInconnue", { id }));
	}
}

/** Un fichier que `vault.read`/`create` peuvent recopier sans corruption. */
function estTextuel(fichier: TFile): boolean {
	return EXTENSIONS_TEXTE.includes(fichier.extension);
}

/** Presse-papiers : la réussite est dite (un effet invisible sinon), l'échec aussi. */
async function copier(texte: string, cleSucces: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(texte);
		new Notice(t(cleSucces));
	} catch {
		new Notice(t("menuPage.echec.copie"));
	}
}

/** Duplication : même dossier, même extension, premier suffixe « (copie) » libre (`plans.ts`). */
async function dupliquer(app: App, fichier: TFile): Promise<void> {
	const existants = app.vault.getFiles().map((f) => f.path);
	const cible = nomCopie(fichier.path, existants);
	try {
		await app.vault.create(cible, await app.vault.read(fichier));
		new Notice(t("menuPage.fait.dupliquee", { note: nomAffiche(cible) }));
	} catch {
		new Notice(t("menuPage.echec.dupliquee", { note: fichier.name }));
	}
}

/** Corbeille **système** (`system: true`) : la suppression reste réversible par le système. */
async function mettreCorbeille(app: App, fichier: TFile): Promise<void> {
	try {
		await app.vault.trash(fichier, true);
		new Notice(t("menuPage.fait.corbeille", { note: fichier.name }));
	} catch {
		new Notice(t("menuPage.echec.corbeille", { note: fichier.name }));
	}
}

/** Nom de fichier seul d'un chemin (ce que l'auteur voit dans son panneau de fichiers). */
function nomAffiche(chemin: string): string {
	return chemin.slice(chemin.lastIndexOf("/") + 1);
}
