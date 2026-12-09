/**
 * Conversion des valeurs de propriétés d'une page Notion en frontmatter Obsidian.
 *
 * Référence : table exhaustive du §2 de docs/audits/etude-api-bases-notion.md.
 * Règles du projet : ce qui a un équivalent est converti ; ce qui n'en a pas est
 * **figé** (rollup, formule) ou **documenté** dans `pertes` — jamais perdu en silence,
 * jamais d'exception. Une propriété vide est simplement absente du frontmatter, sauf la
 * case à cocher dont `false` est une vraie valeur.
 */

/** Le schéma d'une propriété de data source (ce qu'une page peut porter). */
export interface SchemaPropriete {
	/** Le nom affiché dans Notion ; la propriété de titre porte le type `title`. */
	name: string;
	/** Le type Notion (24 documentés ; l'API en ajoute régulièrement). */
	type: string;
}

/** Une valeur acceptée en frontmatter YAML d'Obsidian. */
export type ValeurYaml = string | number | boolean | (string | number)[];

/** Une propriété à écrire ; `type` est le type Notion d'origine (les relations sont résolues à la deuxième passe). */
export interface ProprieteNote {
	nom: string;
	valeur: ValeurYaml;
	type: string;
}

/** Le résultat pour une page : le titre (nom de fichier), les propriétés, les pertes. */
export interface ConversionPropriete {
	titre: string;
	proprietes: ProprieteNote[];
	pertes: string[];
}

/** Le nom de propriété frontmatter : le nom du schéma assaini, jamais vide. */
const nomSur = (schema: SchemaPropriete): string => {
	const nom = typeof schema.name === "string" ? schema.name.trim() : "";
	return nom.length > 0 ? nom : "propriete";
};

/**
 * Le texte brut d'un tableau de rich text Notion (concaténation des `plain_text`).
 * Une chaîne passe telle quelle ; tout le reste rend une chaîne vide.
 */
export function richTextVersTexte(valeur: unknown): string {
	if (typeof valeur === "string") return valeur;
	if (!Array.isArray(valeur)) return "";
	return valeur.map((segment) => (typeof segment?.plain_text === "string" ? segment.plain_text : "")).join("");
}

/** Le nom d'un objet utilisateur API (`{ name }`) ; `null` sinon. */
const nomUtilisateur = (o: unknown): string | null => {
	if (typeof o === "object" && o !== null && typeof (o as Record<string, unknown>).name === "string") {
		const nom = (o as Record<string, unknown>).name as string;
		if (nom.length > 0) return nom;
	}
	return null;
};

/** Un élément de rollup `array` (show_original) : son scalaire, ou `null` s'il n'est pas lisible. */
function valeurExtraite(element: unknown): string | number | null {
	if (typeof element !== "object" || element === null) return null;
	const e = element as Record<string, unknown>;
	switch (e.type) {
		case "rich_text":
		case "title":
			return richTextVersTexte(e[e.type as string]);
		case "number":
			return typeof e.number === "number" ? e.number : null;
		default:
			return null;
	}
}

/**
 * La conversion d'**une** valeur de propriété de page (`{ type: "…", … }`). La propriété
 * `title` alimente le nom de fichier, jamais le frontmatter ; une plage de dates devient
 * deux propriétés (`Nom` et `Nom_fin`) ; les pertes sont des phrases autonomes destinées
 * au rapport d'import (la marche d'ensemble les préfixe par le nom de la propriété).
 */
export function convertirPropriete(schema: SchemaPropriete, valeur: unknown): ConversionPropriete {
	const nom = nomSur(schema);
	const vide: ConversionPropriete = { titre: "", proprietes: [], pertes: [] };
	if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return vide;

	const type = (valeur as Record<string, unknown>).type;
	if (typeof type !== "string" || type.length === 0) return vide;
	const charge = (valeur as Record<string, unknown>)[type];

	const proprietes: ProprieteNote[] = [];
	const pertes: string[] = [];
	const ajoute = (valeurLocale: ValeurYaml): void => {
		proprietes.push({ nom, valeur: valeurLocale, type });
	};

	switch (type) {
		case "title":
			return { titre: richTextVersTexte(charge).trim(), proprietes: [], pertes: [] };

		case "rich_text": {
			const texte = richTextVersTexte(charge);
			if (texte.length > 0) ajoute(texte);
			break;
		}
		case "number":
			if (typeof charge === "number") ajoute(charge);
			break;

		case "select": {
			const option = nomUtilisateur(charge);
			if (option !== null) ajoute(option);
			break;
		}
		case "status": {
			const option = nomUtilisateur(charge);
			if (option !== null) ajoute(option);
			break;
		}
		case "multi_select": {
			const options = Array.isArray(charge) ? charge : [];
			const noms = options.map((o) => nomUtilisateur(o)).filter((n): n is string => n !== null);
			if (noms.length > 0) ajoute(noms);
			break;
		}

		case "date": {
			if (typeof charge !== "object" || charge === null) break;
			const d = charge as Record<string, unknown>;
			if (typeof d.start === "string") ajoute(d.start);
			if (typeof d.end === "string") proprietes.push({ nom: `${nom}_fin`, valeur: d.end, type });
			if (typeof d.time_zone === "string" && d.time_zone !== "") pertes.push(`fuseau horaire perdu (« ${d.time_zone} »)`);
			break;
		}
		case "people": {
			const personnes = Array.isArray(charge) ? charge : [];
			const noms: string[] = [];
			let sansNom = 0;
			for (const p of personnes) {
				const n = nomUtilisateur(p);
				if (n === null) sansNom++;
				else noms.push(n);
			}
			if (sansNom > 0) pertes.push(`${sansNom} personne(s) sans nom visible (capability « user information » restreinte)`);
			if (noms.length === 1) ajoute(noms[0]!);
			else if (noms.length > 1) ajoute(noms);
			break;
		}
		case "files": {
			const fichiers = Array.isArray(charge) ? charge : [];
			const urls: string[] = [];
			for (const f of fichiers) {
				const item = (typeof f === "object" && f !== null ? f : {}) as Record<string, unknown>;
				const source = item.type === "external" ? item.external : item.type === "file" ? item.file : undefined;
				const url = typeof source === "object" && source !== null ? (source as Record<string, unknown>).url : undefined;
				if (typeof url !== "string" || url.length === 0) continue;
				urls.push(url);
				if (item.type === "file") {
					const details = (source ?? {}) as Record<string, unknown>;
					const nomFichier = typeof item.name === "string" ? item.name : "sans nom";
					const expiration = typeof details.expiry_time === "string" ? details.expiry_time : "date inconnue";
					pertes.push(`fichier Notion « ${nomFichier} » : URL signée qui expire (prévue le ${expiration}) — à télécharger dans le coffre`);
				}
			}
			if (urls.length > 0) ajoute(urls);
			break;
		}
		case "checkbox":
			ajoute(charge === true || (typeof charge === "object" && charge !== null && (charge as Record<string, unknown>).checkbox === true));
			break;

		case "url":
		case "email":
		case "phone_number":
			if (typeof charge === "string" && charge.length > 0) ajoute(charge);
			break;

		case "relation": {
			const liste = Array.isArray(charge) ? charge : Array.isArray((charge as Record<string, unknown>)?.results) ? ((charge as Record<string, unknown>).results as unknown[]) : [];
			const ids = liste
				.map((r) => (typeof r === "object" && r !== null ? (r as Record<string, unknown>).id : undefined))
				.filter((id): id is string => typeof id === "string");
			if (ids.length > 0) ajoute(ids);
			if (!Array.isArray(charge) && typeof charge === "object" && charge !== null && (charge as Record<string, unknown>).has_more === true) pertes.push("relation partielle (pagination de l'API) : des pages liées peuvent manquer");
			break;
		}

		case "rollup": {
			const r = charge;
			if (typeof r !== "object" || r === null) {
				pertes.push("rollup non calculé par l'API : valeur figée absente");
				break;
			}
			const d = r as Record<string, unknown>;
			if (d.type === "number" && typeof d.number === "number") ajoute(d.number);
			else if (d.type === "date" && typeof d.date === "object" && d.date !== null && typeof (d.date as Record<string, unknown>).start === "string") ajoute((d.date as Record<string, unknown>).start as string);
			else if (d.type === "array" && Array.isArray(d.array)) {
				const valeurs: string[] = [];
				for (const element of d.array) {
					const v = valeurExtraite(element);
					if (v !== null && v !== "") valeurs.push(typeof v === "number" ? String(v) : v);
				}
				if (valeurs.length > 0) ajoute(valeurs);
			} else pertes.push("rollup non calculé par l'API (fonction non supportée, base cible non partagée ou trop de pages liées) : valeur figée absente");
			break;
		}
		case "formula": {
			const f = charge;
			if (typeof f !== "object" || f === null) {
				pertes.push("formule non calculée par l'API : valeur figée absente");
				break;
			}
			const d = f as Record<string, unknown>;
			if (d.type === "string" && typeof d.string === "string") ajoute(d.string);
			else if (d.type === "number" && typeof d.number === "number") ajoute(d.number);
			else if (d.type === "boolean") ajoute(d.boolean === true);
			else if (d.type === "date" && typeof d.date === "object" && d.date !== null && typeof (d.date as Record<string, unknown>).start === "string") ajoute((d.date as Record<string, unknown>).start as string);
			else pertes.push("formule non calculée par l'API : valeur figée absente");
			break;
		}

		case "created_time":
		case "last_edited_time":
			if (typeof charge === "string" && charge.length > 0) ajoute(charge);
			break;
		case "created_by":
		case "last_edited_by": {
			const n = nomUtilisateur(charge);
			if (n !== null) ajoute(n);
			else pertes.push("nom indisponible (capability « user information » restreinte)");
			break;
		}

		case "unique_id": {
			if (typeof charge !== "object" || charge === null) break;
			const u = charge as Record<string, unknown>;
			if (typeof u.number !== "number") break;
			ajoute(typeof u.prefix === "string" && u.prefix !== "" ? `${u.prefix}-${u.number}` : String(u.number));
			break;
		}
		case "place": {
			if (typeof charge !== "object" || charge === null) break;
			const p = charge as Record<string, unknown>;
			if (typeof p.lat !== "number" || typeof p.lon !== "number") break;
			const label = typeof p.name === "string" && p.name !== "" ? p.name : typeof p.address === "string" && p.address !== "" ? p.address : "lieu";
			ajoute(`${label} (${p.lat}, ${p.lon})`);
			break;
		}
		case "verification": {
			if (typeof charge !== "object" || charge === null) break;
			const etat = (charge as Record<string, unknown>).state;
			if (typeof etat === "string" && etat.length > 0) ajoute(etat);
			break;
		}

		case "button":
			pertes.push("bouton Notion ignoré : l'API n'expose ni ses actions ni leur configuration (à recréer à la main)");
			break;

		default: {
			// Type inconnu (l'API en ajoute régulièrement) : la valeur est sérialisée en JSON,
			// rien n'est jeté, et le rapport le dit.
			try {
				const brute = JSON.stringify(charge ?? null);
				if (brute !== null && brute !== "null" && brute !== "undefined") ajoute(brute);
				pertes.push(`type de propriété « ${type} » inconnu du plugin : valeur conservée en JSON brut`);
			} catch {
				pertes.push(`type de propriété « ${type} » inconnu du plugin : valeur non sérialisable, omise`);
			}
		}
	}

	return { titre: "", proprietes, pertes };
}

/**
 * La marche d'ensemble pour une page : le schéma donne l'**ordre** et la liste des
 * propriétés attendues ; une clé de page hors schéma est ignorée, une propriété du
 * schéma absente de la page est sautée. Les pertes sont préfixées par le nom de la
 * propriété — le rapport d'import les cite telles quelles.
 */
export function convertirProprietesPage(schemas: readonly SchemaPropriete[], page: unknown): ConversionPropriete {
	const valeurs = typeof page === "object" && page !== null ? (page as Record<string, unknown>) : {};
	let titre = "";
	const proprietes: ProprieteNote[] = [];
	const pertes: string[] = [];

	for (const schema of schemas) {
		const valeur = valeurs[schema.name];
		if (valeur === undefined) continue;
		const r = convertirPropriete(schema, valeur);
		if (schema.type === "title") {
			titre = r.titre;
			continue;
		}
		proprietes.push(...r.proprietes);
		for (const perte of r.pertes) pertes.push(`« ${schema.name} » : ${perte}`);
	}

	return { titre, proprietes, pertes };
}
