/**
 * Génération du fichier .base d'Obsidian d'après une data source Notion (schéma + vues).
 *
 * Références : §10.5 de docs/audits/etude-api-bases-notion.md (recette) et syntaxe
 * officielle des Bases (help.obsidian.md/bases/syntax). Règles du projet : les vues
 * représentables sont converties (table, board → kanban, gallery → cards, list → list) ;
 * les autres sont dégradées en table et **signalées** dans `pertes` ; les filtres non
 * traduits sont laissés de côté avec perte (jamais de filtre approximatif qui rendrait
 * la base muette). Fonction pure, testée sans Obsidian.
 */
import { dump } from "js-yaml";
import type { SchemaPropriete } from "./proprietes";

/** Une vue Notion à représenter (les champs utiles à l'import, tolérants aux absences). */
export interface VueNotion {
	nom?: string;
	/** Le type Notion : table, board, gallery, list, calendar, timeline, chart, form, map, dashboard. */
	type: string;
	/** Le filtre Notion de la vue (§5 de l'étude). */
	filtre?: unknown;
	/** Les tris Notion (non portables en .base : perte signalée). */
	tris?: unknown;
	/** Le groupement d'un board (propriété + direction). */
	groupe?: { propriete?: string; direction?: string };
}

/** Les options : où les notes sont écrites (le filtre racine du .base). */
export interface OptionsBase {
	dossier: string;
}

/** Le contenu du .base et les pertes à citer dans le rapport d'import. */
export interface GenererBaseResultat {
	contenu: string;
	pertes: string[];
}

/** La référence d'une propriété Bases : un nom simple tel quel, sinon cité (`note["Ma prop"]`). */
function refPropriete(nom: string): string {
	return /^[\p{L}\p{N}_]+$/u.test(nom) ? nom : `note[${JSON.stringify(nom)}]`;
}

/** La littérale d'une valeur de condition : chaîne quotée, nombre et booléen nus. */
function literal(valeur: unknown): string {
	return typeof valeur === "string" ? JSON.stringify(valeur) : String(valeur);
}

/** Les opérateurs relatifs au temps : réservés aux dates. */
const OPE_RELATIFS = new Set(["past_week", "past_month", "past_year"]);

/**
 * La traduction d'**une** condition Notion (`{ property, <type>: { opérateur: valeur } }`)
 * en expression Bases. Rend `null` (avec perte) quand l'opérateur n'a pas d'équivalent —
 * une condition approximative rendrait la vue muette sans prévenir.
 */
function conditionDe(filtre: Record<string, unknown>, nomVue: string, pertes: string[]): string | null {
	const propriete = typeof filtre.property === "string" ? filtre.property : null;
	if (propriete === null) {
		pertes.push(`vue « ${nomVue} » : filtre sans propriété lisible, condition ignorée`);
		return null;
	}
	const ref = refPropriete(propriete);
	const cleType = Object.keys(filtre).find((cle) => cle !== "property");
	if (cleType === undefined) {
		pertes.push(`vue « ${nomVue} » : filtre sans type de condition lisible, condition ignorée`);
		return null;
	}
	const conditions = filtre[cleType];
	if (typeof conditions !== "object" || conditions === null) {
		pertes.push(`vue « ${nomVue} » : filtre vide, condition ignorée`);
		return null;
	}
	const [operateur, valeur] = Object.entries(conditions as Record<string, unknown>)[0] ?? ["", undefined];

	if (OPE_RELATIFS.has(operateur) && cleType !== "date") {
		pertes.push(`vue « ${nomVue} » : l'opérateur « ${operateur} » ne s'applique qu'aux dates, condition ignorée`);
		return null;
	}

	switch (operateur) {
		case "equals":
			return `${ref} == ${literal(valeur)}`;
		case "does_not_equal":
			return `${ref} != ${literal(valeur)}`;
		case "contains":
			return `${ref}.contains(${literal(valeur)})`;
		case "does_not_contain":
			return `!${ref}.contains(${literal(valeur)})`;
		case "starts_with":
			return `${ref}.startsWith(${literal(valeur)})`;
		case "ends_with":
			return `${ref}.endsWith(${literal(valeur)})`;
		case "is_empty":
			return `${ref}.isEmpty()`;
		case "is_not_empty":
			return `!${ref}.isEmpty()`;
		case "greater_than":
		case "after":
			return `${ref} > ${literal(valeur)}`;
		case "greater_than_or_equal_to":
		case "on_or_after":
			return `${ref} >= ${literal(valeur)}`;
		case "less_than":
		case "before":
			return `${ref} < ${literal(valeur)}`;
		case "less_than_or_equal_to":
		case "on_or_before":
			return `${ref} <= ${literal(valeur)}`;
		case "past_week":
			return `${ref} > now() - "1 week"`;
		case "past_month":
			return `${ref} > now() - "1 month"`;
		case "past_year":
			return `${ref} > now() - "1 year"`;
		default:
			pertes.push(`vue « ${nomVue} » : l'opérateur « ${operateur} » n'a pas d'équivalent Bases, condition ignorée`);
			return null;
	}
}

/**
 * La traduction d'un **filtre** Notion (condition simple ou composition and/or) en
 * groupe Bases (`{ and|or|not: [...] }`). Rend `null` quand rien n'est traduisible.
 */
function groupeDe(filtre: unknown, nomVue: string, pertes: string[]): Record<string, unknown> | null {
	if (typeof filtre !== "object" || filtre === null) return null;
	const f = filtre as Record<string, unknown>;
	for (const cle of ["and", "or"] as const) {
		if (!Array.isArray(f[cle])) continue;
		const conditions = (f[cle] as unknown[])
			.map((sousFiltre) => groupeDe(sousFiltre, nomVue, pertes))
			.filter((groupe): groupe is Record<string, unknown> => groupe !== null);
		return conditions.length > 0 ? { [cle]: conditions } : null;
	}
	if (Array.isArray(f.not)) {
		const conditions = (f.not as unknown[])
			.map((sousFiltre) => groupeDe(sousFiltre, nomVue, pertes))
			.filter((groupe): groupe is Record<string, unknown> => groupe !== null);
		return conditions.length > 0 ? { not: conditions } : null;
	}
	const condition = conditionDe(f, nomVue, pertes);
	return condition !== null ? { and: [condition] } : null;
}

/** Le type Bases équivalent, ou `null` (dégradation en table signalée). */
function typeBases(typeNotion: string): "table" | "kanban" | "cards" | "list" | null {
	switch (typeNotion) {
		case "table":
			return "table";
		case "board":
			return "kanban";
		case "gallery":
			return "cards";
		case "list":
			return "list";
		default:
			return null;
	}
}

const NOMS_LUSIBLES: Record<string, string> = {
	calendar: "calendrier",
	timeline: "frise chronologique",
	chart: "graphique",
	form: "formulaire",
	map: "carte",
	dashboard: "tableau de bord",
};

/**
 * Le contenu du fichier .base : un filtre racine qui borne aux notes importées, une vue
 * de table « Tout » (toujours), puis chaque vue Notion représentable — ou dégradée.
 */
export function genererBase(schemas: readonly SchemaPropriete[], vues: readonly VueNotion[], options: OptionsBase): GenererBaseResultat {
	const pertes: string[] = [];
	const colonnes = schemas.filter((schema) => schema.type !== "title").map((schema) => schema.name);

	const vueTout: Record<string, unknown> = { type: "table", name: "Tout", order: ["file.name", ...colonnes] };
	const vuesBases: Array<Record<string, unknown>> = [vueTout];

	for (const vue of vues ?? []) {
		const nomVue = typeof vue.nom === "string" && vue.nom.length > 0 ? vue.nom : vue.type;
		if (Array.isArray(vue.tris) && vue.tris.length > 0) {
			pertes.push(`vue « ${nomVue} » : les tris Notion ne sont pas portables en .base, à régler dans la vue importée`);
		}
		const typeCible = typeBases(vue.type);
		if (typeCible === null) {
			const nomLusible = NOMS_LUSIBLES[vue.type] ?? vue.type;
			pertes.push(`vue « ${nomVue} » (${nomLusible}) : aucun équivalent Bases, importée en table simple`);
			vuesBases.push({ type: "table", name: nomVue, order: ["file.name", ...colonnes] });
			continue;
		}
		const vueBases: Record<string, unknown> = { type: typeCible, name: nomVue };
		const groupeFiltre = groupeDe(vue.filtre, nomVue, pertes);
		if (groupeFiltre !== null) vueBases.filters = groupeFiltre;
		if (vue.type === "board" && vue.groupe !== undefined) {
			const propriete = typeof vue.groupe.propriete === "string" ? vue.groupe.propriete : "";
			if (propriete.length > 0) {
				vueBases.groupBy = {
					property: refPropriete(propriete),
					direction: vue.groupe.direction === "DESC" ? "DESC" : "ASC",
				};
			} else pertes.push(`vue « ${nomVue} » : board sans propriété de groupement lisible, importé en kanban non groupé`);
		}
		if (typeCible === "table") vueBases.order = ["file.name", ...colonnes];
		vuesBases.push(vueBases);
	}

	const document = {
		filters: { and: [`file.inFolder(${JSON.stringify(options.dossier)})`] },
		views: vuesBases,
	};
	return { contenu: dump(document, { lineWidth: -1 }), pertes };
}
