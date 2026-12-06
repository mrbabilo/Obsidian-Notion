import { load } from "js-yaml";
import { t } from "../i18n";
import {
	TYPES_ACTION,
	TYPES_BLOC,
	type ActionBouton,
	type BlocConfig,
	type ErreurBloc,
	type Resultat,
	type TypeAction,
	type TypeBloc,
} from "./types";

export { TYPES_BLOC };

/** Vrai si `valeur` est l'un des types de blocs connus (sert à trier les blocs de code). */
export function estTypeBloc(valeur: string): valeur is TypeBloc {
	return (TYPES_BLOC as readonly string[]).includes(valeur);
}

const MAX_NOTES_PAR_DEFAUT = 5;
/** Plafond de `rating.max` : au-delà, le rendu en étoiles n'a plus de sens (et 1e308 est « entier »). */
const MAX_NOTES_PLAFOND = 20;

type Objet = Readonly<Record<string, unknown>>;

function echec(message: string, details?: string): { ok: false; erreur: ErreurBloc } {
	return { ok: false, erreur: details === undefined ? { message } : { message, details } };
}

function ok<T>(valeur: T): { ok: true; valeur: T } {
	return { ok: true, valeur };
}

/** Un objet YAML (mapping) : ni null, ni liste, ni scalaire. */
function estObjet(valeur: unknown): valeur is Objet {
	return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
}

/** Lit un champ propre de l'objet (jamais hérité du prototype : `constructor`, `__proto__`…). */
function champ(objet: Objet, nom: string): unknown {
	return Object.hasOwn(objet, nom) ? objet[nom] : undefined;
}

function texteNonVide(valeur: unknown): valeur is string {
	return typeof valeur === "string" && valeur.trim() !== "";
}

/** Champ texte obligatoire. */
function texteObligatoire(objet: Objet, nom: string, type: TypeBloc): Resultat<string, ErreurBloc> {
	const valeur = champ(objet, nom);
	if (valeur === undefined) return echec(t("bloc.erreur.champManquant", { champ: nom, type }));
	if (!texteNonVide(valeur)) return echec(t("bloc.erreur.champTexte", { champ: nom, type }));
	return ok(valeur);
}

/** Champ texte facultatif : absent → `undefined` ; présent mais invalide → erreur. */
function texteFacultatif(
	objet: Objet,
	nom: string,
	type: TypeBloc,
): Resultat<string | undefined, ErreurBloc> {
	const valeur = champ(objet, nom);
	if (valeur === undefined) return ok(undefined);
	if (!texteNonVide(valeur)) return echec(t("bloc.erreur.champTexte", { champ: nom, type }));
	return ok(valeur);
}

function analyserAction(brute: unknown, numero: number): Resultat<ActionBouton, ErreurBloc> {
	if (!estObjet(brute)) return echec(t("bloc.erreur.actionForme", { n: numero }));
	const type = champ(brute, "type");
	if (type === undefined) return echec(t("bloc.erreur.actionForme", { n: numero }));
	if (typeof type !== "string" || !(TYPES_ACTION as readonly string[]).includes(type)) {
		// Jamais de sérialisation d'une valeur YAML arbitraire : un alias peut la rendre circulaire.
		// Les objets et listes reçoivent un message fixe ; seuls les scalaires sont cités.
		if (typeof type === "object" && type !== null) {
			return echec(t("bloc.erreur.actionTypeNonTexte", { n: numero, attendus: TYPES_ACTION.join(", ") }));
		}
		return echec(
			t("bloc.erreur.actionType", {
				n: numero,
				valeur: String(type),
				attendus: TYPES_ACTION.join(", "),
			}),
		);
	}
	const valeur = champ(brute, "valeur");
	if (!texteNonVide(valeur)) return echec(t("bloc.erreur.actionValeur", { n: numero }));
	return ok({ type: type as TypeAction, valeur });
}

function analyserBouton(objet: Objet): Resultat<BlocConfig, ErreurBloc> {
	const label = texteObligatoire(objet, "label", "button");
	if (!label.ok) return label;

	const brutes = champ(objet, "actions");
	if (brutes === undefined) return echec(t("bloc.erreur.champManquant", { champ: "actions", type: "button" }));
	if (!Array.isArray(brutes)) return echec(t("bloc.erreur.actionsListe", { type: "button" }));
	if (brutes.length === 0) return echec(t("bloc.erreur.actionsVides", { type: "button" }));

	const actions: ActionBouton[] = [];
	for (const [index, brute] of brutes.entries()) {
		const action = analyserAction(brute, index + 1);
		if (!action.ok) return action;
		actions.push(action.valeur);
	}
	return ok({ type: "button", label: label.valeur, actions });
}

function analyserCarte(objet: Objet): Resultat<BlocConfig, ErreurBloc> {
	const titre = texteFacultatif(objet, "titre", "card");
	if (!titre.ok) return titre;
	const image = texteFacultatif(objet, "image", "card");
	if (!image.ok) return image;
	return ok({
		type: "card",
		...(titre.valeur !== undefined && { titre: titre.valeur }),
		...(image.valeur !== undefined && { image: image.valeur }),
	});
}

function analyserEtiquette(objet: Objet): Resultat<BlocConfig, ErreurBloc> {
	const texte = texteObligatoire(objet, "texte", "label");
	if (!texte.ok) return texte;
	const couleur = texteFacultatif(objet, "couleur", "label");
	if (!couleur.ok) return couleur;
	return ok({
		type: "label",
		texte: texte.valeur,
		...(couleur.valeur !== undefined && { couleur: couleur.valeur }),
	});
}

function analyserProgression(objet: Objet): Resultat<BlocConfig, ErreurBloc> {
	const propriete = texteObligatoire(objet, "propriete", "progress");
	if (!propriete.ok) return propriete;
	return ok({ type: "progress", propriete: propriete.valeur });
}

function analyserEvaluation(objet: Objet): Resultat<BlocConfig, ErreurBloc> {
	const propriete = texteObligatoire(objet, "propriete", "rating");
	if (!propriete.ok) return propriete;
	const max = champ(objet, "max");
	if (max === undefined) return ok({ type: "rating", propriete: propriete.valeur, max: MAX_NOTES_PAR_DEFAUT });
	if (typeof max !== "number" || !Number.isInteger(max) || max <= 0) {
		return echec(t("bloc.erreur.champEntier", { champ: "max", type: "rating" }));
	}
	if (max > MAX_NOTES_PLAFOND) {
		return echec(t("bloc.erreur.champPlafond", { champ: "max", type: "rating", plafond: MAX_NOTES_PLAFOND }));
	}
	return ok({ type: "rating", propriete: propriete.valeur, max });
}

/** Défauts de la table des matières (profondeur 3 niveaux de titres, sans numérotation). */
const DEFAUTS_TOC: BlocConfig = { type: "toc", profondeur: 3, numerotee: false };

/**
 * Table des matières : tous ses champs sont facultatifs, et une **valeur invalide retombe sur le
 * défaut sans erreur** (contrairement aux autres blocs, qui signalent un champ du mauvais type) :
 * le bloc doit toujours s'afficher, et une table des matières fausse mais silencieuse vaut mieux
 * qu'une carte d'erreur qui masque le reste de la note.
 */
function analyserTableMatieres(objet: Objet): Resultat<BlocConfig, ErreurBloc> {
	const bruteProfondeur = champ(objet, "profondeur");
	const profondeur =
		typeof bruteProfondeur === "number" && Number.isInteger(bruteProfondeur) && bruteProfondeur > 0
			? bruteProfondeur
			: 3;
	return ok({ type: "toc", profondeur, numerotee: champ(objet, "numerotee") === true });
}

const ANALYSEURS: Readonly<Record<TypeBloc, (objet: Objet) => Resultat<BlocConfig, ErreurBloc>>> = {
	button: analyserBouton,
	card: analyserCarte,
	label: analyserEtiquette,
	progress: analyserProgression,
	rating: analyserEvaluation,
	toc: analyserTableMatieres,
};

/** Vrai si le contenu ne contient aucune ligne de contenu (vides ou commentaires seuls). */
function documentSansContenu(yaml: string): boolean {
	return yaml.split("\n").every((ligne) => {
		const nettoiee = ligne.trim();
		return nettoiee === "" || nettoiee.startsWith("#");
	});
}

function analyserContenu(type: TypeBloc, yaml: string): Resultat<BlocConfig, ErreurBloc> {
	let brut: unknown;
	if (yaml.trim() !== "") {
		try {
			// Schéma par défaut de js-yaml ≥ 4 : sûr (aucune balise exécutable comme !!js/function).
			brut = load(yaml);
		} catch (erreur) {
			// js-yaml lève aussi pour un contenu réduit à des commentaires (aucun document) :
			// c'est un document vide, pas un YAML invalide — le traitement commun ci-dessous
			// en décide (défauts pour la toc, erreur « vide » pour les autres).
			if (documentSansContenu(yaml)) brut = undefined;
			else
				return echec(
					t("bloc.erreur.yamlInvalide", { type }),
					erreur instanceof Error ? erreur.message : undefined,
				);
		}
	}
	// Bloc vide ou fait uniquement de commentaires : document sans contenu (`load` rend undefined,
	// un « null » explicite aussi). Défauts pour la table des matières (tous ses champs sont
	// facultatifs — ```toc seul est une écriture légitime), erreur « vide » conservée pour les
	// autres blocs : un contenu absent doit se voir, pas se transformer en bloc à valeurs par défaut.
	if (brut === undefined || brut === null) {
		if (type === "toc") return ok(DEFAUTS_TOC);
		return echec(t("bloc.erreur.vide", { type }));
	}
	if (!estObjet(brut)) return echec(t("bloc.erreur.racine", { type }));
	return ANALYSEURS[type](brut);
}

/**
 * Lit et valide le YAML d'un bloc stylé. Ne lève jamais : tout problème (YAML cassé,
 * racine inattendue, champ manquant ou du mauvais type) devient une `ErreurBloc` en français.
 */
export function parseBloc(type: TypeBloc, yaml: string): Resultat<BlocConfig, ErreurBloc> {
	// Les arguments viennent d'un bloc de code : on ne se fie pas au typage à l'exécution.
	if (!estTypeBloc(type)) {
		return echec(t("bloc.erreur.typeInconnu", { type: typeof type === "string" ? type : "?" }));
	}
	if (typeof yaml !== "string") return echec(t("bloc.erreur.contenuNonTexte", { type }));

	// Filet de sécurité : si quelque chose d'imprévu lève malgré les gardes, c'est une erreur
	// de bloc affichable, jamais une exception qui casserait le rendu de la note.
	try {
		return analyserContenu(type, yaml);
	} catch {
		return echec(t("bloc.erreur.inattendue", { type }));
	}
}
