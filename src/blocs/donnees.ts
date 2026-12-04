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
 * `pourcentage`, `"40%"` donne 40. Un texte n'est accepté que s'il est un décimal simple (signe,
 * chiffres, point) : « 0x10 », « 0b11 », « 0o7 » et « 1e3 » donnent `null`. Tout le reste (NaN,
 * Infinity, booléen, liste, objet, texte quelconque, vide) donne `null`.
 */
export function nombreDepuisValeur(valeur: unknown, options: OptionsNombre = {}): number | null {
	if (typeof valeur === "number") return Number.isFinite(valeur) ? valeur : null;
	if (typeof valeur !== "string") return null;
	let texte = valeur.trim();
	if (options.pourcentage === true && texte.endsWith("%")) texte = texte.slice(0, -1).trimEnd();
	// Décimal simple seulement : `Number("0x10")`, `Number("0b11")`, `Number("1e3")` réussiraient,
	// mais personne n'écrit une note ou une progression ainsi (et Bases ne les lirait pas comme nombres).
	if (!NOMBRE_DECIMAL.test(texte)) return null;
	const nombre = Number(texte);
	return Number.isFinite(nombre) ? nombre : null;
}

/** Nombre décimal écrit simplement : signe facultatif, chiffres, partie décimale facultative (`3`, `-2.5`, `.5`, `3.`). */
const NOMBRE_DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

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
 * Avertissements déjà montrés, par clé (`yaml:<chemin>`, `introuvable:<chemin>`, `non-md:<chemin>`) :
 * une notice par panne et par note, pas une par rafraîchissement ou par bloc (le bloc se relit à
 * chaque modification de la note). Une clé s'efface dès que la panne cesse.
 *
 * L'ensemble est au niveau du **module**, pas d'un bloc ni d'un widget : en live preview, chaque
 * entrée puis sortie du curseur dans un bloc recrée son rendu (nouvelle instance, nouveau cycle),
 * qui ne répète donc pas la notice tant que la panne dure. Choix assumé : une clé n'est purgée que
 * quand un rendu **constate la guérison** ; une note supprimée puis jamais rouverte garde sa clé.
 * L'ensemble reste borné par le nombre de notes en panne pendant la session (des chaînes courtes) :
 * c'est acceptable, et plus simple qu'un suivi des suppressions de fichiers.
 */
const avertis = new Set<string>();

/** Montre `message` une seule fois tant que la panne `cle` dure. */
export function avertirUneFois(cle: string, message: string): void {
	if (avertis.has(cle)) return;
	avertis.add(cle);
	new Notice(message);
}

/** La panne `cle` a cessé : un nouvel incident sera de nouveau signalé. */
export function effacerAvertissement(cle: string): void {
	avertis.delete(cle);
}

/** Réservé aux tests : oublie les avertissements déjà émis. */
export function oublierAvertissements(): void {
	avertis.clear();
}

/**
 * Seule une note Markdown a un frontmatter que `processFrontMatter` sait réécrire. Une carte de
 * canvas (`.canvas`), un fichier `.base` ou du JSON afficherait un bloc via `sourcePath`, mais y
 * écrire le **corromprait**. Extension comparée telle que la donne Obsidian (`md`, minuscules).
 */
export function estNoteMarkdown(fichier: TFile): boolean {
	return fichier.extension === "md";
}

/**
 * Valeur numérique d'une propriété, ou `null` (propriété absente, non numérique, frontmatter
 * absent ou cassé). Ne lève jamais ; un frontmatter cassé (une notice par panne) ou une lecture en
 * échec donne une notice. Un fichier qui n'est pas une note Markdown n'est ni lu ni analysé :
 * `null` **sans** notice (l'appelant, `brancherDonnees`, a déjà prévenu une fois).
 */
export async function lireProprieteNombre(
	app: App,
	fichier: TFile,
	propriete: string,
	options?: OptionsNombre,
): Promise<number | null> {
	if (!estNoteMarkdown(fichier)) return null;
	try {
		let proprietes: Proprietes | undefined = frontmatterEnCache(app, fichier);
		if (proprietes === undefined) {
			// Cache pas encore prêt, pas de frontmatter, ou YAML qu'Obsidian n'a pas pu lire : on relit le texte.
			const analyse = analyserFrontmatter(await app.vault.cachedRead(fichier));
			if (analyse.etat === "invalide") {
				avertirUneFois(`yaml:${fichier.path}`, t("donnees.yamlInvalide", { note: fichier.path }));
				return null;
			}
			effacerAvertissement(`yaml:${fichier.path}`);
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
 *
 * Contrat de la valeur : **seul le filtre « fini » est appliqué ici** (NaN et ±Infinity sont refusés).
 * La borne [0, max] et le caractère entier d'une note sont de la responsabilité de l'appelant, qui
 * connaît `max` ; `ecrireProprieteNombre(…, 99)` écrit 99.
 *
 * Défense en profondeur : un fichier qui n'est pas une note Markdown (carte de canvas, JSON…) n'est
 * **jamais** écrit : `false` et une notice, sans appel à `processFrontMatter`. Cette notice répond à
 * une action de l'utilisateur ; `brancherDonnees` rend de toute façon ces blocs non cliquables.
 */
export async function ecrireProprieteNombre(
	app: App,
	fichier: TFile,
	propriete: string,
	valeur: number,
): Promise<boolean> {
	if (!estNoteMarkdown(fichier)) {
		new Notice(t("donnees.noteNonMarkdown", { note: fichier.path }));
		return false;
	}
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
