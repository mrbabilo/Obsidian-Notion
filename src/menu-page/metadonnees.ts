/**
 * Métadonnées vivantes du pied du menu de la page : le menu « … » de page de Notion affiche en
 * pied « date de modification … 3 mots » (étude UI du 2026-12-03) — la note d'Obsidian a sa date
 * de modification et son comptage de texte. Tout est pur : le geste lit le fichier, ici on ne
 * fait que compter et mettre en forme (une seule ligne, séparateur « · »).
 */
import { t } from "../i18n";

/** Comptage du texte d'une note, pour la ligne du pied. */
export interface ComptageTexte {
	mots: number;
	/** Caractères hors blancs. */
	caracteres: number;
}

/** Mots sur tous les blancs, caractères hors blancs. Ne lève jamais. */
export function compterTexte(texte: string): ComptageTexte {
	const mots = texte.split(/\s+/).filter((mot) => mot !== "").length;
	const caracteres = texte.replace(/\s/g, "").length;
	return { mots, caracteres };
}

/**
 * Date et heure à la française (« 09/12/2026 14:03 »). `fuseau` n'existe que pour le test
 * (épingler « UTC ») : en production, l'heure est celle de la machine, comme partout dans Obsidian.
 */
export function formaterHorodatage(ms: number, fuseau?: string): string {
	const format = new Intl.DateTimeFormat("fr-FR", {
		dateStyle: "short",
		timeStyle: "short",
		...(fuseau !== undefined ? { timeZone: fuseau } : {}),
	});
	return format.format(new Date(ms));
}

/**
 * La ligne du pied : « Modifiée le {date} », suivie du comptage quand il existe (une note non
 * Markdown ne montre que la date — compter le JSON d'un canvas n'apprend rien).
 */
export function textePied(horodatage: string, comptage: ComptageTexte | null): string {
	const morceaux = [t("menuPage.pied.modifiee", { date: horodatage })];
	if (comptage !== null) {
		morceaux.push(t(comptage.mots > 1 ? "menuPage.pied.mots" : "menuPage.pied.mot", { n: comptage.mots }));
		morceaux.push(t(comptage.caracteres > 1 ? "menuPage.pied.caracteres" : "menuPage.pied.caractere", { n: comptage.caracteres }));
	}
	return morceaux.join(" · ");
}
