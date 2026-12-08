/**
 * Bibliothèque d'images (tâche 17) : liste et filtrage des images d'un dossier du coffre, écriture
 * de la bannière d'une note. Le picker (grille + modal) vit dans `picker.ts` ; ce module porte le
 * modèle de données et les accès au coffre.
 *
 * La liste vient de `app.vault.getFiles()` — récursive par nature (tous les fichiers référencés,
 * sous-dossiers compris). Attention au piège connu d'Obsidian : `getFiles()` ne voit que les
 * fichiers **supportés** ; les images le sont (png/jpg/jpeg/webp/gif/svg), donc rien à activer.
 * Tout est défensif : un dossier inexistant, un coffre inaccessible, une extension inattendue
 * donnent une liste **vide**, jamais une exception.
 */
import { Notice, type App, type TFile } from "obsidian";
import { t } from "../i18n";
import { estNoteMarkdown } from "../blocs/donnees";

/** Une image de la bibliothèque : chemin complet dans le coffre, nom de fichier, taille en octets. */
export interface ImageInfo {
	chemin: string;
	nom: string;
	taille: number;
}

/** Extensions d'image reconnues par la bibliothèque (Obsidian ne référence que des minuscules). */
export const EXTENSIONS_IMAGE = ["png", "jpg", "jpeg", "webp", "gif", "svg"] as const;

/**
 * Normalise le dossier réglé : slashes finaux retirés (« B/ » vaut « B »), chaîne vide conservée
 * (elle désigne tout le coffre). Le séparateur d'Obsidian est toujours « / ».
 */
function dossierNormalise(dossier: string): string {
	return typeof dossier === "string" ? dossier.replace(/\/+$/, "") : "";
}

/**
 * Les images du dossier (et de ses sous-dossiers), **triées par nom** (indépendamment de la casse,
 * ordre français ; égalité départagée par le chemin, pour un tri déterministe).
 *
 * `dossier` vide (« ») désigne tout le coffre ; un dossier inexistant donne une liste vide (le
 * préfixe ne matche rien), sans exception. `extensions` borne les types retenus : Obsidian fournit
 * l'extension en minuscules, la comparaison est exacte (une « .PNG » renommée en majuscules n'est
 * pas référencée telle quelle par le coffre).
 */
export function listerImages(app: App, dossier: string, extensions: readonly string[] = EXTENSIONS_IMAGE): ImageInfo[] {
	try {
		const prefixe = dossierNormalise(dossier);
		const fichiers = app.vault.getFiles() ?? [];
		const images: ImageInfo[] = [];
		for (const fichier of fichiers) {
			if (!extensions.includes(fichier.extension)) continue;
			if (prefixe !== "" && !fichier.path.startsWith(`${prefixe}/`)) continue;
			images.push({ chemin: fichier.path, nom: fichier.name, taille: fichier.stat.size });
		}
		const ordre = (a: ImageInfo, b: ImageInfo): number =>
			a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }) ||
			a.chemin.localeCompare(b.chemin, "fr", { sensitivity: "base" });
		return images.sort(ordre);
	} catch {
		// Un coffre momentanément inaccessible ne doit jamais casser une commande.
		return [];
	}
}

/**
 * Filtre les images par sous-chaîne **sur le nom de fichier** (pas le chemin), insensible à la
 * casse. Une requête vide ou blanche retient tout. Pur : la liste reçue n'est pas modifiée.
 */
export function filtrerImages(images: readonly ImageInfo[], requete: string): ImageInfo[] {
	const motif = requete.trim().toLowerCase();
	if (motif === "") return [...images];
	return images.filter((image) => image.nom.toLowerCase().includes(motif));
}

/**
 * Écrit la propriété `banner` d'une note (chemin d'image du coffre) via `processFrontMatter` :
 * atomique, les autres clés sont conservées, le frontmatter est créé s'il manque. Même garde que
 * l'écriture des données de blocs (tâche 5) : un fichier qui n'est pas une note Markdown n'est
 * **jamais** écrit (notice, sans appel), un YAML cassé ou une panne disque donnent une notice et
 * `false`. Renvoie `true` si l'écriture a eu lieu.
 */
export async function definirBanniere(app: App, fichier: TFile, cheminImage: string): Promise<boolean> {
	// Même garde que les données de blocs (tâche 5), même prédicat : seule une note Markdown a un
	// frontmatter que `processFrontMatter` sait réécrire.
	if (!estNoteMarkdown(fichier)) {
		new Notice(t("bibliotheque.banniere.noteNonMarkdown", { note: fichier.path }));
		return false;
	}
	try {
		await app.fileManager.processFrontMatter(fichier, (frontmatter: Record<string, unknown>) => {
			frontmatter["banner"] = cheminImage;
		});
		return true;
	} catch (erreur) {
		// `YAMLParseError` : l'API d'Obsidian refuse un frontmatter qu'elle ne sait pas relire.
		const yamlCasse = erreur instanceof Error && erreur.name === "YAMLParseError";
		new Notice(
			yamlCasse
				? t("bibliotheque.banniere.yamlInvalide", { note: fichier.path })
				: t("bibliotheque.banniere.echec", { note: fichier.path }),
		);
		return false;
	}
}
