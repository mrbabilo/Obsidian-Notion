import { CLASSES_COULEURS, type CléCouleur } from "../couleurs/marqueur";

/*
 * Styles globaux (tâche 15) : couleur et graisse des titres, couleur des blocs stylés, réglés
 * dans l'onglet et appliqués à toute la note. Le cœur est pur : `versVariablesCss` produit des
 * variables CSS qui portent la CLÉ de palette (`var(--nf-palette-green)`), jamais un hex —
 * la palette par thème vit dans styles.css (`:root` + `body.theme-dark`), un hex ici casserait
 * le thème sombre. Les marqueurs `%%couleur%%` locaux (tâche 13) priment : leurs classes sont
 * plus spécifiques que les règles de styles.css qui consomment ces variables.
 */

/** Le style réglé pour un niveau de titre : couleur de la palette (vide = héritage) et graisse. */
export interface StyleTitre {
	/** Une clé de `CLASSES_COULEURS`, ou « » pour l'héritage du thème. */
	couleur?: CléCouleur | "";
	/** Graisse marquée (800) quand vrai ; absent ou faux = graisse du thème. */
	gras?: boolean;
}

/** Le style réglé pour les blocs stylés (card, label, progress…) sans couleur propre. */
export interface StyleBloc {
	couleur?: CléCouleur | "";
}

/** Les styles globaux du plugin, tels que réglés dans l'onglet et stockés dans data.json. */
export interface StylesGlobaux {
	h1: StyleTitre;
	h2: StyleTitre;
	h3: StyleTitre;
	bloc: StyleBloc;
}

/** Défauts : tout vide, tout hérite du thème. */
export const STYLES_GLOBAUX_DEFAUT: StylesGlobaux = { h1: {}, h2: {}, h3: {}, bloc: {} };

/** Les niveaux de titre réglés, dans l'ordre des variables produites. */
const NIVEAUX = ["h1", "h2", "h3"] as const;

/** Les noms de variables que le plugin peut poser sur `body` (pour le retrait, voir plus bas). */
const NOMS_VARIABLES = [
	...NIVEAUX.map((niveau) => `--nf-${niveau}-couleur`),
	...NIVEAUX.map((niveau) => `--nf-${niveau}-gras`),
	"--nf-bloc-couleur",
];

/** La clé si elle est dans la palette, sinon « » (une inconnue est signalée, jamais appliquée). */
function couleurConnue(couleur: unknown, contexte: string): CléCouleur | "" {
	if (couleur === undefined || couleur === "") return "";
	if (typeof couleur === "string" && couleur in CLASSES_COULEURS) return couleur as CléCouleur;
	console.warn(`[Notion Flow] ${contexte} : couleur inconnue ignorée (${String(couleur)}).`);
	return "";
}

/**
 * Les variables CSS des styles globaux, pures : une entrée par champ défini, les champs vides
 * omis (l'héritage du thème s'applique). Une couleur hors palette est ignorée avec un
 * avertissement (data.json édité à la main) plutôt que de produire une variable morte.
 */
export function versVariablesCss(styles: StylesGlobaux): Record<string, string> {
	const variables: Record<string, string> = {};
	for (const niveau of NIVEAUX) {
		const style = styles[niveau] ?? {};
		const couleur = couleurConnue(style.couleur, `style ${niveau}`);
		if (couleur) variables[`--nf-${niveau}-couleur`] = `var(--nf-palette-${couleur})`;
		if (style.gras === true) variables[`--nf-${niveau}-gras`] = "800";
	}
	const couleurBloc = couleurConnue(styles.bloc?.couleur, "style bloc");
	if (couleurBloc) variables["--nf-bloc-couleur"] = `var(--nf-palette-${couleurBloc})`;
	return variables;
}

/**
 * Assainit ce que data.json contient pour `stylesGlobaux` (édité à la main, ou un ancien
 * format) : seule une valeur reconnue est conservée, une inconnue retombe sur l'héritage —
 * l'onglet n'affiche alors jamais une option qui n'existe pas.
 */
export function stylesCorrigees(valeur: unknown): StylesGlobaux {
	const source = typeof valeur === "object" && valeur !== null ? (valeur as Record<string, unknown>) : {};
	const styleTitre = (brut: unknown): StyleTitre => {
		const objet = typeof brut === "object" && brut !== null ? (brut as Record<string, unknown>) : {};
		const corrigé: StyleTitre = {};
		const couleur = objet.couleur;
		if (typeof couleur === "string" && (couleur === "" || couleur in CLASSES_COULEURS)) {
			corrigé.couleur = couleur as CléCouleur | "";
		}
		if (objet.gras === true) corrigé.gras = true;
		return corrigé;
	};
	const h1 = styleTitre(source.h1);
	const h2 = styleTitre(source.h2);
	const h3 = styleTitre(source.h3);
	const bloc = styleTitre(source.bloc);
	return {
		h1: "couleur" in h1 || h1.gras !== undefined ? h1 : {},
		h2: "couleur" in h2 || h2.gras !== undefined ? h2 : {},
		h3: "couleur" in h3 || h3.gras !== undefined ? h3 : {},
		// StyleBloc n'a qu'une couleur : un gras parasite de data.json est jeté ici (relecture T15, N1).
		bloc: "couleur" in bloc ? { couleur: bloc.couleur } : {},
	};
}

/**
 * Pose les variables sur `body` (un seul élément, porté par les règles de styles.css) et retire
 * celles qui ne s'appliquent plus : un retour à l'héritage doit vraiment hériter, pas garder la
 * valeur d'avant. Appelé au chargement du plugin et à chaque changement du réglage.
 */
export function appliquerStylesGlobaux(styles: StylesGlobaux): void {
	const variables = versVariablesCss(styles);
	for (const [nom, valeur] of Object.entries(variables)) {
		document.body.style.setProperty(nom, valeur);
	}
	for (const nom of NOMS_VARIABLES) {
		if (!(nom in variables)) document.body.style.removeProperty(nom);
	}
}
