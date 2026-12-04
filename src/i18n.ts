/**
 * Chaînes de l'interface : tout le texte visible passe par `t()`, en français.
 * Une clé inconnue renvoie la clé elle-même (visible, jamais une exception).
 */
const CHAINES: Readonly<Record<string, string>> = {
	"menu.titre": "Insérer un bloc",
	"reglages.titre": "Notion Flow",
	"reglages.caractereMenu.nom": "Caractère du menu",
	"reglages.caractereMenu.desc": "Le caractère qui ouvre le menu d'insertion en début de ligne.",
	"reglages.placeholderMenu.nom": "Indication sur la ligne vide",
	"reglages.placeholderMenu.desc": "Affiche un rappel discret pour ouvrir le menu sur une ligne vide.",
	"reglages.poigneesActivees.nom": "Poignées de blocs",
	"reglages.poigneesActivees.desc": "Affiche une poignée devant chaque bloc pour le déplacer.",
	"reglages.toolbarSelection.nom": "Barre d'outils de sélection",
	"reglages.toolbarSelection.desc": "Affiche une barre de mise en forme au-dessus du texte sélectionné.",
	"reglages.panneauProprietesReplie.nom": "Propriétés repliées",
	"reglages.panneauProprietesReplie.desc": "Replie le panneau des propriétés à l'ouverture d'une note.",
	"bloc.progress.vide": "Aucune valeur",
	"bloc.progress.libelle": "Progression de « {propriete} »",
	"bloc.rating.vide": "Pas de note",
	"bloc.rating.libelle": "{valeur} sur {max}",
	"bloc.rating.groupe": "Évaluation de « {propriete} »",
	"bloc.rating.etoile": "{n} sur {max}",
	"donnees.fichierIntrouvable": "La note « {note} » est introuvable (renommée ou supprimée ?) : le bloc ne peut ni lire ni écrire sa propriété.",
	"donnees.fichierIntrouvableSansChemin": "La note de ce bloc est introuvable (l'emplacement du bloc n'est pas connu, par exemple dans un aperçu) : le bloc ne peut ni lire ni écrire sa propriété.",
	"donnees.noteNonMarkdown": "« {note} » n'est pas une note Markdown (carte de canvas, fichier JSON…) : le bloc reste en lecture seule, rien n'est écrit.",
	"donnees.yamlInvalide": "Les propriétés de la note « {note} » ne sont pas un YAML valide : le bloc ne peut pas les lire.",
	"donnees.yamlInvalideEcriture": "Les propriétés de la note « {note} » ne sont pas un YAML valide : rien n'a été écrit. Corrigez-les d'abord.",
	"donnees.lectureEchec": "Impossible de lire la propriété « {propriete} ».",
	"donnees.ecritureEchec": "Impossible d'écrire la propriété « {propriete} ».",
	"donnees.ecritureRefusee": "La propriété « {propriete} » ne peut pas recevoir cette valeur.",
	"action.commandeIntrouvable": "La commande « {id} » n'existe pas ou n'est pas disponible ici.",
	"action.urlRefusee": "Lien refusé : seuls les liens http, https et mailto sont autorisés (« {valeur} »).",
	"action.ouvertureEchec": "Impossible d'ouvrir « {cible} ».",
	"action.insertSansEditeur": "Aucun éditeur actif : ouvrez une note en édition pour y insérer le modèle.",
	"action.insertModeLecture": "La note est en mode lecture : passez en édition pour insérer le modèle.",
	"action.insertAutreNote": "Le modèle ne s'insère que dans la note qui contient le bouton, ouverte en édition (ce bloc est affiché dans une autre note ou un aperçu).",
	"action.modeleIntrouvable": "Modèle introuvable : « {cible} ».",
	"action.modeleNonMarkdown": "Le modèle « {cible} » doit être une note Markdown (.md).",
	"action.modeleTropGros": "Le modèle « {cible} » est trop volumineux (plus de 1 Mo) pour être inséré.",
	"action.cibleVide": "Cette action n'a pas de cible : renseignez le champ « valeur ».",
	"action.cibleInterdite": "Cible refusée : le chemin « {cible} » ne peut pas contenir « .. ».",
	"action.inconnue": "Action inconnue : « {type} ».",
	"action.echec": "L'action « {type} » a échoué.",
	"bloc.conflitLangage": "Le langage « {langage} » est déjà pris par un autre plugin : les blocs ```{langage} ne seront pas rendus par Notion Flow (ni en lecture, ni en édition). Désactivez l'autre plugin puis rechargez Obsidian.",
	"bloc.enregistrementImpossible": "Enregistrement impossible du langage « {langage} » : les blocs ```{langage} ne seront pas rendus par Notion Flow. Détail : {detail}",
	"bloc.erreur.typeInconnu": "Type de bloc inconnu : « {type} ».",
	"bloc.erreur.yamlInvalide": "Le contenu du bloc « {type} » n'est pas un YAML valide.",
	"bloc.erreur.vide": "Le bloc « {type} » est vide : il attend des champs « clé: valeur ».",
	"bloc.erreur.racine": "Le bloc « {type} » doit contenir des champs « clé: valeur » (pas un texte seul ni une liste).",
	"bloc.erreur.champManquant": "Le champ « {champ} » est obligatoire dans un bloc « {type} ».",
	"bloc.erreur.champTexte": "Le champ « {champ} » d'un bloc « {type} » doit être un texte non vide.",
	"bloc.erreur.champEntier": "Le champ « {champ} » d'un bloc « {type} » doit être un nombre entier supérieur à 0.",
	"bloc.erreur.champPlafond": "Le champ « {champ} » d'un bloc « {type} » ne peut pas dépasser {plafond}.",
	"bloc.erreur.contenuNonTexte": "Le contenu du bloc « {type} » doit être du texte.",
	"bloc.erreur.inattendue": "Le bloc « {type} » n'a pas pu être lu (erreur inattendue). Vérifiez sa configuration.",
	"bloc.erreur.actionTypeNonTexte": "Action n° {n} : le champ « type » doit être un texte (attendu : {attendus}).",
	"bloc.erreur.actionsListe": "Le champ « actions » d'un bloc « {type} » doit être une liste d'actions.",
	"bloc.erreur.actionsVides": "Un bloc « {type} » doit avoir au moins une action.",
	"bloc.erreur.actionForme": "Action n° {n} : une action doit contenir « type » et « valeur ».",
	"bloc.erreur.actionType": "Action n° {n} : le type « {valeur} » est inconnu (attendu : {attendus}).",
	"bloc.erreur.actionValeur": "Action n° {n} : le champ « valeur » est obligatoire et doit être un texte non vide.",
};

/**
 * Texte français de la clé ; la clé elle-même si elle n'existe pas.
 * Les marques `{nom}` du texte sont remplacées par `valeurs.nom` (laissées telles quelles
 * si la valeur manque).
 */
export function t(cle: string, valeurs?: Readonly<Record<string, string | number>>): string {
	// `Object.hasOwn` : une clé comme « constructor » ne doit pas lire le prototype.
	const chaine = Object.hasOwn(CHAINES, cle) ? (CHAINES[cle] ?? cle) : cle;
	if (valeurs === undefined) return chaine;
	return chaine.replace(/\{(\w+)\}/g, (marque, nom: string) =>
		Object.hasOwn(valeurs, nom) ? String(valeurs[nom]) : marque,
	);
}
