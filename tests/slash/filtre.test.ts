import { describe, expect, it } from "vitest";
import { creerFiltre, ETAT_FILTRE_INITIAL, filtrerAvecEtat, filtrerItems, normaliser } from "../../src/slash/filtre";
import type { ItemMenu } from "../../src/slash/types";

function item(label: string, motsCles: readonly string[] = [], id = label): ItemMenu {
	return { id, label, motsCles };
}

const ETIQUETTE = item("Étiquette", ["label", "tag", "badge"]);
const TITRE = item("Titre 1", ["h1", "heading", "titre"]);
const PUCES = item("Liste à puces", ["bullet", "liste"]);
const CITATION = item("Citation", ["quote"]);
const CATALOGUE: ItemMenu[] = [TITRE, PUCES, CITATION, ETIQUETTE];

const ids = (items: readonly ItemMenu[]): string[] => items.map((i) => i.id);

describe("normaliser", () => {
	it("retire les accents et la casse, et coupe les espaces autour", () => {
		expect(normaliser("  ÉtiQuette à Œuf  ")).toBe("etiquette a oeuf");
	});

	it("traite pareil les formes composée (NFC) et décomposée (NFD) d'un même texte", () => {
		const nfc = "\u00c9tiquette"; // É précomposé
		const nfd = "E\u0301tiquette"; // E + accent aigu combinant
		expect(nfc).not.toBe(nfd);
		expect(normaliser(nfc)).toBe("etiquette");
		expect(normaliser(nfd)).toBe("etiquette");
	});

	it("ne lève pas sur du texte inhabituel", () => {
		expect(() => normaliser("😀\u0000́ ")).not.toThrow();
		expect(normaliser("")).toBe("");
	});
});

describe("filtrerItems — sous-chaîne sans accents", () => {
	it("une saisie sans accent trouve un label accentué : « eti » → « Étiquette », « eta » → « Étape »", () => {
		expect(ids(filtrerItems(CATALOGUE, "eti").visibles)).toEqual(["Étiquette"]);
		expect(ids(filtrerItems([...CATALOGUE, item("Étape")], "eta").visibles)).toEqual(["Étape"]);
	});

	it("une saisie accentuée « étiq » trouve aussi « Étiquette »", () => {
		expect(ids(filtrerItems(CATALOGUE, "étiq").visibles)).toEqual(["Étiquette"]);
	});

	it("la casse est ignorée", () => {
		expect(ids(filtrerItems(CATALOGUE, "ETIQ").visibles)).toEqual(["Étiquette"]);
		expect(ids(filtrerItems(CATALOGUE, "QuOtE").visibles)).toEqual(["Citation"]);
	});

	it("les mots-clés comptent autant que le label", () => {
		expect(ids(filtrerItems(CATALOGUE, "badge").visibles)).toEqual(["Étiquette"]);
		expect(ids(filtrerItems(CATALOGUE, "head").visibles)).toEqual(["Titre 1"]);
	});

	it("« éti » (NFC ou NFD) trouve « Étiquette » (NFC ou NFD), dans les quatre combinaisons", () => {
		const formes = { nfc: (s: string) => s.normalize("NFC"), nfd: (s: string) => s.normalize("NFD") };
		for (const [formeLabel, versLabel] of Object.entries(formes)) {
			for (const [formeSaisie, versSaisie] of Object.entries(formes)) {
				const cible = item(versLabel("Étiquette"), [versLabel("badge")], "cible");
				const resultat = filtrerItems([cible], versSaisie("éti"));
				expect(ids(resultat.visibles), `label ${formeLabel}, saisie ${formeSaisie}`).toEqual(["cible"]);
			}
		}
		expect(formes.nfc("é")).not.toBe(formes.nfd("é"));
	});

	it("les accents des mots-clés sont ignorés eux aussi", () => {
		const coeur = item("Symbole", ["cœur", "amour"]);
		expect(ids(filtrerItems([coeur], "coeur").visibles)).toEqual(["Symbole"]);
		expect(ids(filtrerItems([coeur], "cœur").visibles)).toEqual(["Symbole"]);
	});

	it("les espaces autour de la saisie sont ignorés", () => {
		expect(ids(filtrerItems(CATALOGUE, "  eti  ").visibles)).toEqual(["Étiquette"]);
	});

	it("une saisie sans correspondance ne renvoie rien", () => {
		// « q » : préfixe du mot-clé « quote » (Citation), puis milieu de « étiquette ».
		expect(filtrerItems(CATALOGUE, "q").visibles.map((i) => i.id)).toEqual(["Citation", "Étiquette"]);
		expect(filtrerItems(CATALOGUE, "zzz").visibles).toEqual([]);
	});

	it("les caractères spéciaux sont des caractères comme les autres (aucune expression régulière)", () => {
		const special = item("Maths", ["a+b", "(x)", "[y]", "c*d", "e?f", "^$|\\"]);
		for (const saisie of ["a+b", "(x)", "[y]", "c*d", "e?f", "^$|\\", ".*", "(", "[", "\\"]) {
			expect(() => filtrerItems([special], saisie)).not.toThrow();
		}
		expect(ids(filtrerItems([special], "a+b").visibles)).toEqual(["Maths"]);
		expect(ids(filtrerItems([special], "(x)").visibles)).toEqual(["Maths"]);
		expect(filtrerItems([special], ".*").visibles).toEqual([]);
	});
});

describe("filtrerItems — saisie vide", () => {
	it("renvoie tous les items dans l'ordre d'origine, sans fermer", () => {
		const resultat = filtrerItems(CATALOGUE, "");
		expect(ids(resultat.visibles)).toEqual(ids(CATALOGUE));
		expect(resultat.fermer).toBe(false);
	});

	it("une saisie faite d'espaces compte comme vide", () => {
		const resultat = filtrerItems(CATALOGUE, "   ");
		expect(ids(resultat.visibles)).toEqual(ids(CATALOGUE));
		expect(resultat.fermer).toBe(false);
	});

	it("renvoie un nouveau tableau (le catalogue n'est pas exposé ni modifié)", () => {
		const copie = [...CATALOGUE];
		const resultat = filtrerItems(CATALOGUE, "");
		expect(resultat.visibles).not.toBe(CATALOGUE);
		expect(CATALOGUE).toEqual(copie);
	});
});

describe("filtrerItems — classement par score", () => {
	it("préfixe du label > préfixe d'un mot-clé > mot exact > sous-chaîne au milieu", () => {
		const milieu = item("Mégaliste", ["xx"]);
		const motExact = item("Ma liste", ["yy"]);
		const prefixeMotCle = item("Zèbre", ["liste-animale"]);
		const prefixeLabel = item("Liste", ["zz"]);
		// Catalogue volontairement dans l'ordre inverse du classement attendu.
		const resultat = filtrerItems([milieu, motExact, prefixeMotCle, prefixeLabel], "liste");
		expect(ids(resultat.visibles)).toEqual(["Liste", "Zèbre", "Ma liste", "Mégaliste"]);
		expect(resultat.fermer).toBe(false);
	});

	it("un mot exact dans un mot-clé passe avant une sous-chaîne au milieu", () => {
		const milieu = item("Mégaliste");
		const motExact = item("Autre", ["ma liste"]);
		expect(ids(filtrerItems([milieu, motExact], "liste").visibles)).toEqual(["Autre", "Mégaliste"]);
	});

	it("le score d'un item est son meilleur score (label ou mot-clé)", () => {
		const a = item("Ma liste", ["liste-x"]); // préfixe de mot-clé malgré un label « mot exact »
		const b = item("Mégaliste"); // milieu
		const c = item("Liste"); // préfixe de label
		expect(ids(filtrerItems([b, a, c], "liste").visibles)).toEqual(["Liste", "Ma liste", "Mégaliste"]);
	});

	it("à score égal, les items gardent l'ordre du catalogue", () => {
		const items = ["Bloc E", "Bloc B", "Bloc D", "Bloc A", "Bloc C"].map((nom) => item(nom, [], nom));
		expect(ids(filtrerItems(items, "bloc").visibles)).toEqual(["Bloc E", "Bloc B", "Bloc D", "Bloc A", "Bloc C"]);
		const milieux = ["x-b", "x-a", "x-c"].map((nom) => item(`z${nom}`, [], nom));
		expect(ids(filtrerItems(milieux, "x-").visibles)).toEqual(["x-b", "x-a", "x-c"]);
	});

	it("le classement ne change pas la sélection : mêmes items que sans score", () => {
		const resultat = filtrerItems(CATALOGUE, "t");
		expect(new Set(ids(resultat.visibles))).toEqual(new Set(["Titre 1", "Liste à puces", "Citation", "Étiquette"]));
		// « Titre 1 » : préfixe de label ; « Étiquette » : préfixe de mot-clé « tag » ; les deux autres au milieu.
		expect(ids(resultat.visibles)).toEqual(["Titre 1", "Étiquette", "Liste à puces", "Citation"]);
	});

	it("la saisie vide n'applique aucun score", () => {
		const milieu = item("Mégaliste");
		const prefixe = item("Liste");
		expect(ids(filtrerItems([milieu, prefixe], "").visibles)).toEqual(["Mégaliste", "Liste"]);
	});
});

describe("filtrerItems — auto-fermeture (portage MPL)", () => {
	it("tant qu'un item correspond, le menu ne se ferme jamais", () => {
		for (const saisie of ["e", "et", "eti", "etiq", "etiquett", "etiquette"]) {
			expect(filtrerItems(CATALOGUE, saisie).fermer).toBe(false);
		}
	});

	it("sans correspondance (plus long mot-clé correspondant : 0), deux caractères suffisent à fermer", () => {
		expect(filtrerItems(CATALOGUE, "z").fermer).toBe(false);
		expect(filtrerItems(CATALOGUE, "zz").fermer).toBe(true);
		expect(filtrerItems(CATALOGUE, "zzzzzz").fermer).toBe(true);
	});

	it("la longueur compte sans les espaces autour et sans les accents", () => {
		expect(filtrerItems(CATALOGUE, " z ").fermer).toBe(false);
		expect(filtrerItems(CATALOGUE, " zz ").fermer).toBe(true);
	});

	it("une liste vide : fermer dès deux caractères, jamais à la saisie vide", () => {
		expect(filtrerItems([], "")).toEqual({ visibles: [], fermer: false });
		expect(filtrerItems([], "a")).toEqual({ visibles: [], fermer: false });
		expect(filtrerItems([], "ab")).toEqual({ visibles: [], fermer: true });
	});
});

describe("filtrerAvecEtat / creerFiltre — compteur de tolérance (portage MPL)", () => {
	it("tolère deux frappes sans résultat avant de fermer (« q », « qz », « qzx » restent ouvertes, « qzxw » ferme)", () => {
		const filtre = creerFiltre(CATALOGUE);
		expect(filtre.filtrer("q").fermer).toBe(false); // « quote » correspond
		expect(filtre.filtrer("qz").fermer).toBe(false); // plus rien, 1re frappe tolérée
		expect(filtre.filtrer("qzx").fermer).toBe(false); // 2e frappe tolérée
		const quatrieme = filtre.filtrer("qzxw");
		expect(quatrieme.fermer).toBe(true);
		expect(quatrieme.visibles).toEqual([]);
	});

	it("avec un menu qui ne contient rien dès la 1re frappe : « z », « zz » tolérées, « zzz » ferme", () => {
		const filtre = creerFiltre(CATALOGUE);
		expect(filtre.filtrer("z").fermer).toBe(false);
		expect(filtre.filtrer("zz").fermer).toBe(false);
		expect(filtre.filtrer("zzz").fermer).toBe(true);
	});

	it("un résultat remet le compteur à zéro", () => {
		const filtre = creerFiltre(CATALOGUE);
		expect(filtre.filtrer("zz").fermer).toBe(false);
		expect(filtre.filtrer("zzz").fermer).toBe(false);
		expect(filtre.filtrer("q").fermer).toBe(false); // résultat : compteur à 0
		expect(filtre.filtrer("qz").fermer).toBe(false);
		expect(filtre.filtrer("qzx").fermer).toBe(false);
		expect(filtre.filtrer("qzxw").fermer).toBe(true);
	});

	it("effacer un caractère ne consomme pas de tolérance (comme la touche retour du portage)", () => {
		const filtre = creerFiltre(CATALOGUE);
		expect(filtre.filtrer("zz").fermer).toBe(false); // 1 frappe sans résultat consommée
		expect(filtre.filtrer("z").fermer).toBe(false); // retour arrière : rien de consommé
		expect(filtre.filtrer("zz").fermer).toBe(false); // 2e frappe tolérée
		expect(filtre.filtrer("zzz").fermer).toBe(true); // la tolérance est épuisée
	});

	it("revenir à une saisie vide restaure la tolérance", () => {
		const filtre = creerFiltre(CATALOGUE);
		filtre.filtrer("zz");
		filtre.filtrer("zzz");
		expect(filtre.filtrer("").fermer).toBe(false);
		expect(filtre.filtrer("z").fermer).toBe(false);
		expect(filtre.filtrer("zz").fermer).toBe(false);
	});

	it("reinitialiser() repart d'un compteur neuf (menu rouvert)", () => {
		const filtre = creerFiltre(CATALOGUE);
		filtre.filtrer("zz");
		filtre.filtrer("zzz");
		filtre.reinitialiser();
		expect(filtre.filtrer("zz").fermer).toBe(false);
	});

	it("la variante pure ne modifie pas l'état reçu et renvoie le suivant", () => {
		const avant = ETAT_FILTRE_INITIAL;
		const copie = { ...avant };
		const premier = filtrerAvecEtat(CATALOGUE, "zz", avant);
		expect(avant).toEqual(copie);
		expect(premier.fermer).toBe(false);
		const second = filtrerAvecEtat(CATALOGUE, "zzz", premier.etat);
		expect(second.fermer).toBe(false);
		const troisieme = filtrerAvecEtat(CATALOGUE, "zzzz", second.etat);
		expect(troisieme.fermer).toBe(true);
		// Rejouer depuis le même état donne le même résultat.
		expect(filtrerAvecEtat(CATALOGUE, "zzzz", second.etat)).toEqual(troisieme);
	});

	it("sans tolérance (option), la fermeture est immédiate : même règle que filtrerItems", () => {
		const resultat = filtrerAvecEtat(CATALOGUE, "zz", ETAT_FILTRE_INITIAL, { tolerance: false });
		expect(resultat.fermer).toBe(true);
		expect(resultat.fermer).toBe(filtrerItems(CATALOGUE, "zz").fermer);
	});

	it("le filtre à état produit les mêmes visibles (classés) que filtrerItems", () => {
		const filtre = creerFiltre(CATALOGUE);
		expect(ids(filtre.filtrer("t").visibles)).toEqual(ids(filtrerItems(CATALOGUE, "t").visibles));
	});
});

describe("filtrerItems — robustesse", () => {
	it("une saisie très longue ne lève pas et ferme", () => {
		const longue = "a".repeat(100_000);
		const debut = Date.now();
		const resultat = filtrerItems(CATALOGUE, longue);
		expect(resultat.visibles).toEqual([]);
		expect(resultat.fermer).toBe(true);
		expect(Date.now() - debut).toBeLessThan(2000);
	});

	it("emoji, caractères de contrôle et combinants ne lèvent pas", () => {
		for (const saisie of ["😀", "👨‍👩‍👧", "\u0000", "́", "\n", "\t x", "é́", "ᾳ", "İ", "ß"]) {
			expect(() => filtrerItems(CATALOGUE, saisie)).not.toThrow();
			expect(() => creerFiltre(CATALOGUE).filtrer(saisie)).not.toThrow();
		}
	});

	it("un item sans mots-clés (absents à l'exécution) se filtre sur son label seul", () => {
		const sans = { id: "s", label: "Séparateur" } as unknown as ItemMenu;
		expect(ids(filtrerItems([sans], "separ").visibles)).toEqual(["s"]);
		expect(filtrerItems([sans], "x").visibles).toEqual([]);
		const vide = item("Divers");
		expect(ids(filtrerItems([vide], "div").visibles)).toEqual(["Divers"]);
	});

	it("un label ou un mot-clé vide ne fait rien correspondre à tort", () => {
		const vide = item("", [""], "vide");
		expect(filtrerItems([vide], "a").visibles).toEqual([]);
		expect(ids(filtrerItems([vide], "").visibles)).toEqual(["vide"]);
	});

	it("garde les champs ajoutés par les tâches suivantes (actions, icônes…) et les mêmes objets", () => {
		type Etendu = ItemMenu & { action: () => string };
		const etendu: Etendu = { id: "e", label: "Étiquette", motsCles: [], action: () => "ok" };
		const [premier] = filtrerItems<Etendu>([etendu], "eti").visibles;
		expect(premier).toBe(etendu);
		expect(premier?.action()).toBe("ok");
	});
});
