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
		return echec(
			t("bloc.erreur.actionType", {
				n: numero,
				valeur: typeof type === "string" ? type : JSON.stringify(type) ?? String(type),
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
	return ok({ type: "rating", propriete: propriete.valeur, max });
}

const ANALYSEURS: Readonly<Record<TypeBloc, (objet: Objet) => Resultat<BlocConfig, ErreurBloc>>> = {
	button: analyserBouton,
	card: analyserCarte,
	label: analyserEtiquette,
	progress: analyserProgression,
	rating: analyserEvaluation,
};

/**
 * Lit et valide le YAML d'un bloc stylé. Ne lève jamais : tout problème (YAML cassé,
 * racine inattendue, champ manquant ou du mauvais type) devient une `ErreurBloc` en français.
 */
export function parseBloc(type: TypeBloc, yaml: string): Resultat<BlocConfig, ErreurBloc> {
	// Le type vient d'un langage de bloc de code : on ne se fie pas au typage à l'exécution.
	if (!estTypeBloc(type)) return echec(t("bloc.erreur.typeInconnu", { type: String(type) }));

	if (yaml.trim() === "") return echec(t("bloc.erreur.vide", { type }));

	let brut: unknown;
	try {
		// Schéma par défaut de js-yaml ≥ 4 : sûr (aucune balise exécutable comme !!js/function).
		brut = load(yaml);
	} catch (erreur) {
		return echec(
			t("bloc.erreur.yamlInvalide", { type }),
			erreur instanceof Error ? erreur.message : String(erreur),
		);
	}

	// Un bloc fait uniquement de commentaires donne un document vide (undefined ou null).
	if (brut === undefined || brut === null) return echec(t("bloc.erreur.vide", { type }));
	if (!estObjet(brut)) return echec(t("bloc.erreur.racine", { type }));

	return ANALYSEURS[type](brut);
}
