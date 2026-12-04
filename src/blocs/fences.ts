import { TYPES_BLOC } from "./types";

/**
 * Détection des fences de blocs stylés (```button, ```card…) dans le texte brut d'une note.
 *
 * Module pur, sans Obsidian ni CodeMirror : il sert à retrouver, depuis une position du
 * document, le bloc qui la contient (bascule « éditer la source » en live preview, tâche 6b)
 * et, si l'on devait un jour dessiner nos propres widgets, à construire leurs décorations.
 *
 * Règles suivies (CommonMark, version indulgente) :
 * - ouverture : au moins 3 « ` » ou « ~ », après un préfixe facultatif de citation (`>`), de
 *   marqueur de liste (`-`, `*`, `+`, `1.`, `1)`) et d'espaces ; l'info-string d'une fence « ` »
 *   ne contient pas de « ` » (sinon c'est du code en ligne) ;
 * - fermeture : même caractère, au moins aussi longue, rien d'autre que des blancs derrière,
 *   même niveau de citation ; une fence plus longue peut donc en contenir une plus courte ;
 * - une fence non fermée court jusqu'à la fin du document, ou jusqu'à la sortie de la citation
 *   (ligne sans `>` dans un callout) ;
 * - le langage est lu comme le fait Obsidian (live preview) : blancs, puis des caractères de la classe
 *   `[\w/+#-]`, le reste de la ligne étant ignoré (```button{x}, ```button,x → « button ») ;
 *   Obsidian refuse tout backtick après le langage, même pour une fence `~~~` : une telle fence
 *   `~~~` est bien une fence (elle avale son contenu) mais son langage est vide, donc non rendue ;
 * - **la casse** : Obsidian compare le langage avec la casse exacte (```Button n'est PAS rendu).
 *   `langage` est normalisé en minuscules pour la comparaison avec `langages`, `langageBrut` garde
 *   l'écriture d'origine et `casseExacte` dit si Obsidian rendra ce bloc (langage déjà en minuscules).
 *
 * Limites assumées : on ne distingue pas un bloc de code indenté (4 espaces) d'une fence, et un
 * conteneur de liste n'est pas suivi d'une ligne à l'autre (seule l'indentation compte). Un faux
 * positif ne fait que proposer la bascule source sur un bloc qu'Obsidian n'a pas rendu.
 *
 * Linéaire en la taille du document : une seule passe, aucune expression régulière.
 */

/** Une fence d'un des langages demandés, avec ses positions absolues dans le document. */
export interface FenceBloc {
	/** Langage normalisé en minuscules (```Button → « button »). */
	langage: string;
	/** Langage tel qu'écrit dans la fence (```Button → « Button »). */
	langageBrut: string;
	/**
	 * Vrai si le langage est écrit exactement comme la clé du registre d'Obsidian (minuscules) :
	 * seul un bloc à casse exacte est rendu nativement. Faux pour ```Button (détecté, non rendu).
	 */
	casseExacte: boolean;
	/** Début de la ligne d'ouverture (inclut le préfixe `>` ou le marqueur de liste éventuel). */
	de: number;
	/** Fin de la dernière ligne du bloc, saut de ligne exclu (fermeture ou, si non fermée, dernier contenu). */
	a: number;
	/** Numéro (0-based, comme `ctx.getSectionInfo`) de la ligne d'ouverture. */
	ligneDebut: number;
	/** Numéro (0-based) de la dernière ligne du bloc : fermeture, ou dernière ligne de contenu si non fermée. */
	ligneFin: number;
	/** Contenu entre les fences, sans préfixe `>`, sans indentation de conteneur, en `\n` même pour un CRLF. */
	contenu: string;
	/** Vrai si la fence est fermée ; faux si elle va jusqu'à la fin du document ou du callout. */
	fermee: boolean;
}

interface Prefixe {
	/** Nombre de `>` rencontrés. */
	citations: number;
	/** Colonnes de blanc et de marqueur de liste après le dernier `>`. */
	indentation: number;
	/** Offset du premier caractère utile (après le préfixe). */
	debut: number;
}

interface FenceOuverte {
	caractere: number;
	longueur: number;
	citations: number;
	indentation: number;
	langage: string;
	langageBrut: string;
	demandee: boolean;
	de: number;
	ligneDebut: number;
	/** Fin de la dernière ligne vue dans la fence (ouverture comprise). */
	derniereFin: number;
	derniereLigne: number;
	lignes: string[];
}

const ESPACE = 32;
const TABULATION = 9;
const CHEVRON = 62;
const RETOUR_CHARIOT = 13;
const SAUT_DE_LIGNE = 10;
const BACKTICK = 96;
const TILDE = 126;
const MOINS = 45;
const PLUS = 43;
const ETOILE = 42;
const POINT = 46;
const PARENTHESE = 41;
const CHIFFRE_0 = 48;
const CHIFFRE_9 = 57;

function estBlanc(code: number): boolean {
	return code === ESPACE || code === TABULATION;
}

/**
 * Lit le préfixe de conteneur d'une ligne (`doc[debut, fin)`) : blancs, `>` (un espace après est
 * absorbé), et, si `avecListe`, marqueurs de liste suivis d'un blanc.
 */
function lirePrefixe(doc: string, debut: number, fin: number, avecListe: boolean): Prefixe {
	let i = debut;
	let citations = 0;
	let indentation = 0;
	while (i < fin) {
		const c = doc.charCodeAt(i);
		if (c === ESPACE) {
			indentation++;
			i++;
		} else if (c === TABULATION) {
			indentation += 4 - (indentation % 4);
			i++;
		} else if (c === CHEVRON) {
			citations++;
			indentation = 0;
			i++;
			if (i < fin && doc.charCodeAt(i) === ESPACE) i++;
		} else if (avecListe && (c === MOINS || c === PLUS || c === ETOILE)) {
			if (i + 1 < fin && estBlanc(doc.charCodeAt(i + 1))) {
				indentation++;
				i++;
			} else break;
		} else if (avecListe && c >= CHIFFRE_0 && c <= CHIFFRE_9) {
			let j = i;
			while (j < fin && j - i < 9 && doc.charCodeAt(j) >= CHIFFRE_0 && doc.charCodeAt(j) <= CHIFFRE_9) j++;
			const suffixe = j < fin ? doc.charCodeAt(j) : -1;
			if ((suffixe === POINT || suffixe === PARENTHESE) && j + 1 < fin && estBlanc(doc.charCodeAt(j + 1))) {
				indentation += j + 1 - i;
				i = j + 1;
			} else break;
		} else break;
	}
	return { citations, indentation, debut: i };
}

/** Longueur de la série de `caractere` à partir de `debut`. */
function longueurSerie(doc: string, debut: number, fin: number, caractere: number): number {
	let i = debut;
	while (i < fin && doc.charCodeAt(i) === caractere) i++;
	return i - debut;
}

/** Caractères du langage selon Obsidian : lettres, chiffres, `_`, `/`, `+`, `#`, `-`. */
function estCaractereLangage(code: number): boolean {
	return (
		(code >= 48 && code <= 57) ||
		(code >= 65 && code <= 90) ||
		(code >= 97 && code <= 122) ||
		code === 95 ||
		code === 47 ||
		code === 43 ||
		code === 35 ||
		code === MOINS
	);
}

/**
 * Langage d'une info-string (blancs, puis caractères de langage ; le reste est ignoré) et présence
 * d'un backtick n'importe où dans l'info-string.
 */
function lireInfo(doc: string, debut: number, fin: number): { langage: string; backtick: boolean } {
	let i = debut;
	while (i < fin && estBlanc(doc.charCodeAt(i))) i++;
	const debutMot = i;
	while (i < fin && estCaractereLangage(doc.charCodeAt(i))) i++;
	const langage = doc.slice(debutMot, i);
	let backtick = false;
	for (let j = i; j < fin; j++) {
		if (doc.charCodeAt(j) === BACKTICK) {
			backtick = true;
			break;
		}
	}
	return { langage, backtick };
}

/** Rien que des blancs entre `debut` et `fin` ? */
function resteVide(doc: string, debut: number, fin: number): boolean {
	for (let i = debut; i < fin; i++) {
		if (!estBlanc(doc.charCodeAt(i))) return false;
	}
	return true;
}

/** Contenu d'une ligne de la fence : sans `>` ni indentation de conteneur. */
function extraireContenu(doc: string, debut: number, fin: number, ouverte: FenceOuverte): string {
	let i = debut;
	for (let q = 0; q < ouverte.citations; q++) {
		while (i < fin && estBlanc(doc.charCodeAt(i))) i++;
		if (i < fin && doc.charCodeAt(i) === CHEVRON) {
			i++;
			if (i < fin && doc.charCodeAt(i) === ESPACE) i++;
		} else break;
	}
	let colonnes = 0;
	while (colonnes < ouverte.indentation && i < fin && estBlanc(doc.charCodeAt(i))) {
		colonnes += doc.charCodeAt(i) === TABULATION ? 4 - (colonnes % 4) : 1;
		i++;
	}
	return doc.slice(i, fin);
}

/**
 * Fences des langages demandés, dans l'ordre du document (offsets croissants, sans chevauchement).
 * Ne lève jamais. Les fences d'autres langages sont parcourues mais non renvoyées : leur contenu
 * ne peut donc pas être pris pour une fence de bloc.
 *
 * Le jeton `"tous"` renvoie **toutes** les fences, quel que soit leur langage (y compris sans langage,
 * `langage` valant alors « ») : c'est le contrôle textuel du menu slash (`positionDansFence`), qui doit
 * refuser tout code block même si les noms de l'arbre d'Obsidian changent.
 */
export function detecterFences(doc: string, langages: readonly string[] | "tous" = TYPES_BLOC): FenceBloc[] {
	const tous = langages === "tous";
	const demandes = new Set(tous ? [] : langages.map((langage) => langage.toLowerCase()));
	const resultat: FenceBloc[] = [];
	let ouverte: FenceOuverte | null = null;

	const terminer = (fermee: boolean, a: number, ligneFin: number): void => {
		if (!ouverte) return;
		if (ouverte.demandee) {
			resultat.push({
				langage: ouverte.langage,
				langageBrut: ouverte.langageBrut,
				casseExacte: ouverte.langageBrut === ouverte.langage,
				de: ouverte.de,
				a,
				ligneDebut: ouverte.ligneDebut,
				ligneFin,
				contenu: ouverte.lignes.join("\n"),
				fermee,
			});
		}
		ouverte = null;
	};

	let position = 0;
	let numero = 0;
	while (position < doc.length) {
		const saut = doc.indexOf("\n", position);
		const finBrute = saut === -1 ? doc.length : saut;
		const fin = finBrute > position && doc.charCodeAt(finBrute - 1) === RETOUR_CHARIOT ? finBrute - 1 : finBrute;
		const suivante = saut === -1 ? doc.length : saut + 1;

		if (ouverte === null) {
			const prefixe = lirePrefixe(doc, position, fin, true);
			const caractere = prefixe.debut < fin ? doc.charCodeAt(prefixe.debut) : -1;
			if (caractere === BACKTICK || caractere === TILDE) {
				const longueur = longueurSerie(doc, prefixe.debut, fin, caractere);
				if (longueur >= 3) {
					const info = lireInfo(doc, prefixe.debut + longueur, fin);
					if (!(caractere === BACKTICK && info.backtick)) {
						// Un backtick après le langage (fence `~~~` seulement ici) : fence valide, mais
						// l'expression d'Obsidian ne reconnaît alors aucun langage → jamais rendue.
						const langageBrut = info.backtick ? "" : info.langage;
						ouverte = {
							caractere,
							longueur,
							citations: prefixe.citations,
							indentation: prefixe.indentation,
							langage: langageBrut.toLowerCase(),
							langageBrut,
							demandee: tous || (langageBrut !== "" && demandes.has(langageBrut.toLowerCase())),
							de: position,
							ligneDebut: numero,
							derniereFin: fin,
							derniereLigne: numero,
							lignes: [],
						};
					}
				}
			}
		} else {
			const prefixe = lirePrefixe(doc, position, fin, false);
			if (prefixe.citations < ouverte.citations) {
				// La citation (le callout) s'arrête : la fence aussi, sans fermeture. On relit la ligne dehors.
				terminer(false, ouverte.derniereFin, ouverte.derniereLigne);
				continue;
			}
			let fermeture = false;
			if (prefixe.citations === ouverte.citations && prefixe.debut < fin) {
				if (doc.charCodeAt(prefixe.debut) === ouverte.caractere) {
					const longueur = longueurSerie(doc, prefixe.debut, fin, ouverte.caractere);
					fermeture = longueur >= ouverte.longueur && resteVide(doc, prefixe.debut + longueur, fin);
				}
			}
			if (fermeture) {
				terminer(true, fin, numero);
			} else {
				if (ouverte.demandee) ouverte.lignes.push(extraireContenu(doc, position, fin, ouverte));
				ouverte.derniereFin = fin;
				ouverte.derniereLigne = numero;
			}
		}

		position = suivante;
		numero++;
	}

	const restante: FenceOuverte | null = ouverte;
	if (restante !== null) terminer(false, restante.derniereFin, restante.derniereLigne);
	return resultat;
}
