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
};

/** Texte français de la clé ; la clé elle-même si elle n'existe pas. */
export function t(cle: string): string {
	// `Object.hasOwn` : une clé comme « constructor » ne doit pas lire le prototype.
	return Object.hasOwn(CHAINES, cle) ? (CHAINES[cle] ?? cle) : cle;
}
