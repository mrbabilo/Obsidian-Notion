import { Notice, type App, type TFile } from "obsidian";
import { load } from "js-yaml";
import { t } from "../i18n";

/*
 * Données des blocs liés au frontmatter (progress, rating).
 *
 * La propriété du frontmatter est la source de vérité ; le bloc est un contrôle qui la lit et
 * l'écrit (ce qui l'expose aussi à Bases). Aucune fonction d'ici ne lève ni ne rejette : tout
 * échec devient une `Notice` en français et un résultat « dégradé » (`null` / `false`).
 *
 * Lecture : `metadataCache` d'abord (synchrone, c'est ce qu'Obsidian a déjà analysé) ; tant que le
 * cache n'est pas prêt (premier rendu juste après le démarrage) ou que le frontmatter est illisible
 * pour lui, on relit le texte de la note et on l'analyse ({@link analyserFrontmatter}).
 *
 * Écriture : **uniquement** `fileManager.processFrontMatter` (API officielle d'Obsidian : atomique,
 * conserve les clés existantes, crée le frontmatter s'il manque, gère BOM et fins de ligne CRLF).
 * On ne réécrit jamais le fichier nous-mêmes.
 */

/** Frontmatter analysé : un mapping YAML. */
export type Proprietes = Readonly<Record<string, unknown>>;

/** Résultat de l'analyse du texte d'une note : pas de frontmatter, frontmatter illisible, ou propriétés. */
export type AnalyseFrontmatter =
	| { etat: "absent" }
	| { etat: "invalide" }
	| { etat: "ok"; proprietes: Proprietes };

// ───────────────────────── Analyse du texte ─────────────────────────

/**
 * Frontmatter en tête de note : `---` seul sur la première ligne (après un éventuel BOM),
 * puis des lignes, puis `---` seul sur sa ligne. Fins de ligne `\n` ou `\r\n` (CRLF).
 * Un `---` plus loin dans la note (règle horizontale, séparateur) n'ouvre rien : l'ouverture
 * doit être au tout début du texte.
 */
const FRONTMATTER = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

/**
 * Analyse le frontmatter YAML en tête d'un texte de note. Ne lève jamais.
 * Distingue « il n'y en a pas » de « il y en a un mais il est cassé » (mapping attendu : une
 * liste ou un scalaire sont invalides) pour que l'appelant puisse prévenir l'utilisateur.
 */
export function analyserFrontmatter(texte: string): AnalyseFrontmatter {
	try {
		const sansBom = texte.charCodeAt(0) === 0xfeff ? texte.slice(1) : texte;
		const trouve = FRONTMATTER.exec(sansBom);
		if (!trouve) return { etat: "absent" };
		const yaml = trouve[1] ?? "";
		// Schéma par défaut de js-yaml : sûr (aucune balise exécutable), comme pour les blocs.
		const brut: unknown = yaml.trim() === "" ? null : load(yaml);
		if (brut === null || brut === undefined) return { etat: "ok", proprietes: {} };
		if (typeof brut !== "object" || Array.isArray(brut)) return { etat: "invalide" };
		return { etat: "ok", proprietes: brut as Proprietes };
	} catch {
		return { etat: "invalide" };
	}
}

/**
 * Propriétés du frontmatter en tête d'un texte de note, ou `null` s'il n'y en a pas ou s'il est
 * illisible. Gère le BOM UTF-8 et les fins de ligne CRLF. Ne lève jamais.
 */
export function extraireFrontmatter(texte: string): Record<string, unknown> | null {
	const analyse = analyserFrontmatter(texte);
	return analyse.etat === "ok" ? { ...analyse.proprietes } : null;
}

// ───────────────────────── Conversion ─────────────────────────

export interface OptionsNombre {
	/** Accepte un pourcentage écrit (« 40% ») en retirant le `%` : pour une progression. */
	pourcentage?: boolean;
}

/**
 * Nombre fini d'une valeur de propriété : un nombre, ou un texte numérique (`"3"`) ; avec
 * `pourcentage`, `"40%"` donne 40. Tout le reste (NaN, Infinity, booléen, liste, objet, texte
 * quelconque, vide) donne `null`.
 */
export function nombreDepuisValeur(valeur: unknown, options: OptionsNombre = {}): number | null {
	if (typeof valeur === "number") return Number.isFinite(valeur) ? valeur : null;
	if (typeof valeur !== "string") return null;
	let texte = valeur.trim();
	if (options.pourcentage === true && texte.endsWith("%")) texte = texte.slice(0, -1).trimEnd();
	if (texte === "") return null;
	const nombre = Number(texte);
	return Number.isFinite(nombre) ? nombre : null;
}

// ───────────────────────── Lecture ─────────────────────────

/** Frontmatter déjà analysé par Obsidian (synchrone) ; `undefined` si le cache n'est pas prêt ou n'en a pas. */
export function frontmatterEnCache(app: App, fichier: TFile): Proprietes | undefined {
	return app.metadataCache.getFileCache(fichier)?.frontmatter ?? undefined;
}

/** Valeur numérique d'une propriété dans le cache d'Obsidian seul (synchrone, sans relire la note) ; `null` sinon. */
export function lireNombreEnCache(app: App, fichier: TFile, propriete: string, options?: OptionsNombre): number | null {
	try {
		const proprietes = frontmatterEnCache(app, fichier);
		if (proprietes === undefined || !Object.hasOwn(proprietes, propriete)) return null;
		return nombreDepuisValeur(proprietes[propriete], options);
	} catch {
		return null;
	}
}

/**
 * Notes dont le frontmatter illisible a déjà été signalé : une notice par panne, pas une par
 * rafraîchissement (le bloc se relit à chaque modification de la note). Effacée dès que la note
 * redevient lisible.
 */
const avertis = new Set<string>();

/** Réservé aux tests : oublie les avertissements déjà émis. */
export function oublierAvertissements(): void {
	avertis.clear();
}

/**
 * Valeur numérique d'une propriété, ou `null` (propriété absente, non numérique, frontmatter
 * absent ou cassé). Ne lève jamais ; un frontmatter cassé ou une lecture en échec donne une notice.
 */
export async function lireProprieteNombre(
	app: App,
	fichier: TFile,
	propriete: string,
	options?: OptionsNombre,
): Promise<number | null> {
	try {
		let proprietes: Proprietes | undefined = frontmatterEnCache(app, fichier);
		if (proprietes === undefined) {
			// Cache pas encore prêt, pas de frontmatter, ou YAML qu'Obsidian n'a pas pu lire : on relit le texte.
			const analyse = analyserFrontmatter(await app.vault.cachedRead(fichier));
			if (analyse.etat === "invalide") {
				if (!avertis.has(fichier.path)) {
					avertis.add(fichier.path);
					new Notice(t("donnees.yamlInvalide", { note: fichier.path }));
				}
				return null;
			}
			avertis.delete(fichier.path);
			proprietes = analyse.etat === "ok" ? analyse.proprietes : undefined;
		}
		if (proprietes === undefined || !Object.hasOwn(proprietes, propriete)) return null;
		return nombreDepuisValeur(proprietes[propriete], options);
	} catch {
		new Notice(t("donnees.lectureEchec", { propriete }));
		return null;
	}
}

// ───────────────────────── Écriture ─────────────────────────

/**
 * Écrit un nombre dans une propriété du frontmatter via `processFrontMatter` : les autres clés
 * sont conservées, le frontmatter est créé s'il manque. Renvoie `true` si l'écriture a eu lieu.
 *
 * Ne rejette jamais : au lieu de lever, renvoie `false` après une notice (YAML cassé, note
 * supprimée, disque en échec…) — l'appelant s'en sert pour annuler son affichage optimiste.
 * (Écart assumé avec un simple `Promise<void>` : sans ce résultat, l'appelant ne pourrait pas
 * distinguer l'échec sans passer par une exception.)
 */
export async function ecrireProprieteNombre(
	app: App,
	fichier: TFile,
	propriete: string,
	valeur: number,
): Promise<boolean> {
	// Un nom comme `__proto__` ne s'écrit pas comme une clé ordinaire : refusé plutôt que perdu en silence.
	if (propriete === "__proto__" || !Number.isFinite(valeur)) {
		new Notice(t("donnees.ecritureRefusee", { propriete }));
		return false;
	}
	try {
		await app.fileManager.processFrontMatter(fichier, (frontmatter: Record<string, unknown>) => {
			frontmatter[propriete] = valeur;
		});
		return true;
	} catch (erreur) {
		// `YAMLParseError` : l'API d'Obsidian refuse un frontmatter qu'elle ne sait pas relire.
		const yamlCasse = erreur instanceof Error && erreur.name === "YAMLParseError";
		new Notice(
			yamlCasse
				? t("donnees.yamlInvalideEcriture", { note: fichier.path })
				: t("donnees.ecritureEchec", { propriete }),
		);
		return false;
	}
}
