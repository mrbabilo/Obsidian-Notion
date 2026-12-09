/**
 * L'orchestration de l'import d'une base de données Notion vers Obsidian.
 *
 * Recette : §10 de docs/audits/etude-api-bases-notion.md. Une base → un dossier du coffre
 * (les notes en Markdown, un fichier `.base`, un rapport d'import). Les relations sont
 * résolues en wikilinks à la **deuxième passe** (registre page id → note construit au fil
 * de l'eau) ; une page liée hors registre est signalée dans le rapport et son wikilink
 * n'est pas créé. L'environnement (coffre + notices) est injecté : l'orchestration se
 * teste sans Obsidian ni réseau.
 */
import { dump } from "js-yaml";
import { genererBase } from "./bases";
import { blocsVersMarkdown, type BlocArbre } from "./blocs";
import { ErreurNotion, type ClientNotion } from "./cliente";
import { cheminUnique, nomFichier, TITRE_DEFAUT } from "./fichiers";
import { convertirProprietesPage, type ProprieteNote, type SchemaPropriete } from "./proprietes";

/** Ce que l'importeur peut faire au coffre : créer un dossier, écrire, prévenir. */
export interface EnvironnementImport {
	creerDossier(chemin: string): Promise<void>;
	ecrire(chemin: string, contenu: string): Promise<void>;
	notifier(message: string): void;
}

export interface OptionsImport {
	/** Le dossier racine de l'import (ex. « Import Notion ») ; la base y crée son dossier. */
	dossier: string;
}

export interface ResultatImport {
	/** Le nombre de notes écrites. */
	notes: number;
	/** Le dossier créé pour cette base. */
	dossier: string;
	/** Le contenu du rapport d'import (aussi écrit dans le dossier). */
	rapport: string;
	/** Toutes les pertes documentées (par note et générales). */
	pertes: string[];
}

/** La profondeur maximale de blocs imbriqués récupérés (garde anti-boucle). */
const PROFONDEUR_MAX = 5;

/** La conversion d'un bloc API (`{ type, <type>: …, has_children }`) en arbre du plugin. */
async function arbreDeBlocs(
	blocs: ReadonlyArray<Record<string, unknown>>,
	client: ClientNotion,
	profondeur: number,
): Promise<BlocArbre[]> {
	const sortie: BlocArbre[] = [];
	for (const bloc of blocs) {
		const type = typeof bloc.type === "string" ? bloc.type : "inconnu";
		const charge = bloc[type];
		const enfants =
			bloc.has_children === true && profondeur < PROFONDEUR_MAX && typeof bloc.id === "string"
				? await arbreDeBlocs(await client.blocsDePage(bloc.id), client, profondeur + 1)
				: [];
		sortie.push({
			type,
			bloc: charge !== null && typeof charge === "object" ? (charge as Record<string, unknown>) : {},
			enfants,
			id: typeof bloc.id === "string" ? bloc.id : undefined,
		});
	}
	return sortie;
}

/** Les relations deviennent des wikilinks via le registre ; ce qui manque est signalé. */
function resoudreRelations(
	proprietes: ProprieteNote[],
	registre: ReadonlyMap<string, string>,
	titreNote: string,
	pertes: string[],
): ProprieteNote[] {
	const sortie: ProprieteNote[] = [];
	for (const propriete of proprietes) {
		if (propriete.type !== "relation" || !Array.isArray(propriete.valeur)) {
			sortie.push(propriete);
			continue;
		}
		const liens: string[] = [];
		for (const id of propriete.valeur as string[]) {
			const nom = registre.get(id);
			if (nom === undefined) {
				pertes.push(`[[${titreNote}]] — relation vers « ${id} » non importée (hors de cette base ou non partagée) : wikilink non créé`);
				continue;
			}
			liens.push(`[[${nom}]]`);
		}
		if (liens.length > 0) sortie.push({ nom: propriete.nom, valeur: liens, type: propriete.type });
	}
	return sortie;
}

/** Le texte du rapport d'import : comptes, pertes, ce qu'il reste à savoir. */
function texteRapport(nomBase: string, dossier: string, notes: number, pertes: string[]): string {
	const lignes: string[] = [
		`# Import Notion — ${nomBase}`,
		"",
		`Import de **${notes} note${notes > 1 ? "s" : ""}** depuis la base Notion « ${nomBase} », dans « ${dossier} ».`,
		"",
	];
	if (pertes.length > 0) {
		lignes.push("## Ce qui n'a pas d'équivalent (à vérifier)", "");
		for (const perte of pertes) lignes.push(`- ${perte}`);
		lignes.push("");
	} else {
		lignes.push("Aucune perte signalée : toutes les propriétés de cette base ont trouvé un équivalent.", "");
	}
	lignes.push(
		"## À savoir",
		"",
		"- Les vues Notion ne sont pas importées dans cette version : le fichier `.base` contient une vue « Tout ».",
		"- Les fichiers hébergés par Notion sont des URL signées qui **expirent** : téléchargez-les depuis Notion pour les garder.",
		"- Les sous-pages et bases imbriquées ne sont pas converties par cet import : relancez l'import sur chacune si besoin.",
		"- Relancer l'import écrit de nouveaux fichiers : il ne remplace pas les notes existantes.",
		"",
	);
	return lignes.join("\n");
}

/** Le titre d'un objet API (rich text `title`), en texte brut. */
function titreRiche(valeur: unknown): string {
	if (!Array.isArray(valeur)) return "";
	return valeur
		.map((segment) => (typeof segment === "object" && segment !== null ? String((segment as Record<string, unknown>).plain_text ?? "") : ""))
		.join("")
		.trim();
}

/**
 * L'import d'une base de données : le schéma de la data source, puis les lignes (une note
 * par ligne), un `.base` borné au dossier, et un rapport qui cite chaque perte. Le dossier
 * créé est « dossierDeBase / titre de la base ».
 */
export async function importerBaseDeDonnees(
	client: ClientNotion,
	idBase: string,
	env: EnvironnementImport,
	options: OptionsImport,
): Promise<ResultatImport> {
	const base = (await client.chargerBase(idBase)) as Record<string, unknown>;
	const nomBase = nomFichier(titreRiche(base.title) || (options.dossier.split("/").pop() ?? TITRE_DEFAUT));
	const sources = Array.isArray(base.data_sources) ? (base.data_sources as Array<Record<string, unknown>>) : [];
	const source = sources[0];
	if (source === undefined || typeof source.id !== "string") {
		throw new ErreurNotion(`La base « ${nomBase} » n'expose aucune table de données (data source) à importer.`, "validation");
	}
	const dossier = `${options.dossier.replace(/\/+$/, "")}/${nomBase}`;

	const sourceDetail = (await client.chargerDataSource(source.id as string)) as Record<string, unknown>;
	const schemasBruts: unknown[] = Array.isArray(sourceDetail.properties)
		? (sourceDetail.properties as unknown[])
		: Object.values(
				typeof sourceDetail.properties === "object" && sourceDetail.properties !== null ? (sourceDetail.properties as Record<string, unknown>) : {},
			);
	const schemas: SchemaPropriete[] = [];
	for (const brut of schemasBruts) {
		if (brut === null || typeof brut !== "object") continue;
		const candidat = brut as Record<string, unknown>;
		if (typeof candidat.name !== "string" || typeof candidat.type !== "string") continue;
		schemas.push({ name: candidat.name, type: candidat.type });
	}

	const pages = await client.pagesDeDataSource(source.id as string);
	env.notifier(`Import Notion : ${pages.length} ligne${pages.length > 1 ? "s" : ""} à convertir dans « ${nomBase} »…`);

	const pertes: string[] = [];
	const registre = new Map<string, string>();
	const notesEnAttente: Array<{ id: string; nom: string; proprietes: ProprieteNote[]; corps: string }> = [];
	const nomsPris = new Set<string>();

	for (const [rang, page] of pages.entries()) {
		const proprietesPage = page.properties !== null && typeof page.properties === "object" ? (page.properties as Record<string, unknown>) : {};
		const conversion = convertirProprietesPage(schemas, proprietesPage);
		pertes.push(...conversion.pertes);

		const titre = conversion.titre.length > 0 ? conversion.titre : TITRE_DEFAUT;
		const nom = cheminUnique(nomFichier(titre), nomsPris);
		nomsPris.add(nom);
		const idPage = String(page.id ?? "");
		registre.set(idPage, nom);

		let corps = "";
		if (page.has_children === true) {
			const arbres = await arbreDeBlocs(await client.blocsDePage(idPage), client, 0);
			corps = blocsVersMarkdown(arbres, {
				lienPage: (idLien) => {
					const nomLie = registre.get(idLien);
					return nomLie !== undefined ? `[[${nomLie}]]` : null;
				},
			});
		}
		notesEnAttente.push({ id: idPage, nom, proprietes: conversion.proprietes, corps });

		if ((rang + 1) % 25 === 0) env.notifier(`Import Notion : ${rang + 1}/${pages.length} lignes converties…`);
	}

	await env.creerDossier(dossier);

	let notes = 0;
	for (const note of notesEnAttente) {
		const proprietes = resoudreRelations(note.proprietes, registre, note.nom, pertes);
		const frontmatter = dump({ notion_id: note.id, ...Object.fromEntries(proprietes.map((p) => [p.nom, p.valeur])) }, { lineWidth: -1 });
		const contenu = `---\n${frontmatter}---\n\n${note.corps}`.trimEnd() + "\n";
		await env.ecrire(`${dossier}/${note.nom}.md`, contenu);
		notes += 1;
	}

	const renduBase = genererBase(schemas, [], { dossier });
	const cheminBase = `${dossier}/${nomBase}.base`;
	await env.ecrire(cheminBase, renduBase.contenu);
	pertes.push(...renduBase.pertes);
	pertes.push(`Les vues Notion de « ${nomBase} » ne sont pas importées dans cette version : le .base contient une vue « Tout ».`);

	const rapport = texteRapport(nomBase, dossier, notes, [...new Set(pertes)]);
	// Le rapport est écrit deux fois : près des notes de la base, et à la racine de
	// l'import où il sert de résumé global quand plusieurs bases sont importées.
	await env.ecrire(`${dossier}/Rapport import — ${nomBase}.md`, rapport);
	await env.ecrire(`${options.dossier.replace(/\/+$/, "")}/Rapport import — ${nomBase}.md`, rapport);

	env.notifier(`Import terminé : ${notes} note${notes > 1 ? "s" : ""}, un fichier .base et un rapport dans « ${dossier} ».`);
	return { notes, dossier, rapport, pertes: [...new Set(pertes)] };
}
