import { describe, expect, it } from "vitest";
import { côtéPalette, HAUTEUR_TOOLBAR, MARGE, MARGE_LATERALE, positionToolbar } from "../../src/toolbar/position";

/*
 * Géométrie de la toolbar, écrite à partir de l'idée seule (« au-dessus de la sélection, en dessous
 * si la sélection touche le haut, jamais hors de la zone visible » — étude UI Notion) : aucune ligne
 * de code provenant d'ailleurs (relecture M3 : idées seules du cœur AppFlowy).
 *
 * Convention : `rect` est en coordonnées relatives à la zone visible de l'éditeur (0 = coin haut
 * gauche du scrollDOM) — le résultat l'est aussi ; l'extension re-additionne l'origine du scrollDOM
 * pour écrire le style. `hauteurEditor` et `largeurEditor` sont les dimensions de cette zone.
 */

interface Cas {
	nom: string;
	rect: { top: number; left: number; bottom: number; right: number; largeur?: number };
	hauteurEditor: number;
	largeurEditor: number;
	largeurToolbar: number;
	attendu: { top: number; left: number };
}

const CAS: readonly Cas[] = [
	{
		nom: "au-dessus quand la place le permet",
		rect: { top: 200, left: 300, bottom: 220, right: 360, largeur: 60 },
		hauteurEditor: 600,
		largeurEditor: 900,
		largeurToolbar: 200,
		attendu: { top: 200 - MARGE - HAUTEUR_TOOLBAR, left: 300 + 30 - 100 },
	},
	{
		nom: "bord haut → en dessous",
		rect: { top: 10, left: 300, bottom: 30, right: 360 },
		hauteurEditor: 600,
		largeurEditor: 900,
		largeurToolbar: 200,
		attendu: { top: 30 + MARGE, left: 300 - 100 },
	},
	{
		nom: "bord bas → au-dessus (l'espace du bas manque, celui du haut suffit)",
		rect: { top: 560, left: 300, bottom: 580, right: 360 },
		hauteurEditor: 600,
		largeurEditor: 900,
		largeurToolbar: 200,
		attendu: { top: 560 - MARGE - HAUTEUR_TOOLBAR, left: 200 },
	},
	{
		nom: "clamp latéral gauche : jamais hors de la zone visible",
		rect: { top: 200, left: 5, bottom: 220, right: 40 },
		hauteurEditor: 600,
		largeurEditor: 900,
		largeurToolbar: 200,
		attendu: { top: 200 - MARGE - HAUTEUR_TOOLBAR, left: MARGE_LATERALE },
	},
	{
		nom: "clamp latéral droit : jamais hors de la zone visible",
		rect: { top: 200, left: 850, bottom: 220, right: 890, largeur: 40 },
		hauteurEditor: 600,
		largeurEditor: 900,
		largeurToolbar: 200,
		attendu: { top: 200 - MARGE - HAUTEUR_TOOLBAR, left: 900 - 200 - MARGE_LATERALE },
	},
	{
		nom: "centrée sur la sélection quand la largeur est connue",
		rect: { top: 300, left: 100, bottom: 320, right: 300, largeur: 200 },
		hauteurEditor: 600,
		largeurEditor: 1000,
		largeurToolbar: 100,
		attendu: { top: 300 - MARGE - HAUTEUR_TOOLBAR, left: 100 + 100 - 50 },
	},
	{
		nom: "exactement au bord haut (place juste suffisante) : au-dessus, collée à la marge — écart nul avec la sélection",
		rect: { top: MARGE + HAUTEUR_TOOLBAR, left: 300, bottom: MARGE + HAUTEUR_TOOLBAR + 20, right: 360 },
		hauteurEditor: 600,
		largeurEditor: 900,
		largeurToolbar: 200,
		attendu: { top: MARGE, left: 200 },
	},
	{
		nom: "toolbar plus large que la fenêtre : calée à la marge gauche (déborde à droite, jamais de position négative)",
		rect: { top: 200, left: 10, bottom: 220, right: 20 },
		hauteurEditor: 600,
		largeurEditor: 300,
		largeurToolbar: 400,
		attendu: { top: 200 - MARGE - HAUTEUR_TOOLBAR, left: MARGE_LATERALE },
	},
	{
		nom: "les deux côtés manquent (éditeur trop petit) : la toolbar reste dans la zone, côté le plus spacieux",
		rect: { top: 8, left: 100, bottom: 20, right: 140 },
		hauteurEditor: 44,
		largeurEditor: 300,
		largeurToolbar: 200,
		attendu: { top: MARGE, left: MARGE_LATERALE },
	},
];

describe("positionToolbar", () => {
	for (const cas of CAS) {
		it(cas.nom, () => {
			expect(positionToolbar(cas.rect, cas.hauteurEditor, cas.largeurToolbar, cas.largeurEditor)).toEqual(cas.attendu);
		});
	}

	it("place toujours la toolbar dans la zone visible, quelles que soient les bornes extrêmes", () => {
		for (let top = -50; top <= 650; top += 37) {
			for (let left = -50; left <= 950; left += 41) {
				const resultat = positionToolbar(
					{ top, left, bottom: top + 22, right: left + 44, largeur: 44 },
					600,
					180,
					900,
				);
				expect(resultat.top).toBeGreaterThanOrEqual(MARGE);
				expect(resultat.top).toBeLessThanOrEqual(600 - HAUTEUR_TOOLBAR - MARGE);
				expect(resultat.left).toBeGreaterThanOrEqual(MARGE_LATERALE);
				expect(resultat.left).toBeLessThanOrEqual(900 - 180 - MARGE_LATERALE);
			}
		}
	});
});

/*
 * Côté d'ouverture du panneau de couleurs (clamp bas, épinglé en réel le 2026-12-09 : le panneau
 * de 328 px débordait de la zone visible quand la rangée était posée bas). Mêmes conventions que
 * `positionToolbar` : coordonnées relatives à la zone visible de l'éditeur (600 px ici).
 */
describe("côtéPalette", () => {
	it("tient sous la rangée : ouvert vers le bas", () => {
		expect(côtéPalette(500, 164, 600)).toBe("bas");
	});

	it("déborde du bas et tient au-dessus : ouvert vers le haut", () => {
		expect(côtéPalette(768, 164, 600)).toBe("haut");
	});

	it("ni dessous ni dessus (éditeur trop petit) : vers le bas, rien de pire qu'avant le clamp", () => {
		expect(côtéPalette(700, -50, 600)).toBe("bas");
	});

	it("aux bornes : le bas garde l'égalité, le haut l'emporte dès qu'il tient à la marge", () => {
		expect(côtéPalette(600 - MARGE, 164, 600)).toBe("bas"); // exactement la place : vers le bas
		expect(côtéPalette(600 - MARGE + 1, 200, 600)).toBe("haut"); // un pixel de trop : retourne
		expect(côtéPalette(600, MARGE, 600)).toBe("haut"); // le haut tient pile à la marge
		expect(côtéPalette(600, MARGE - 1, 600)).toBe("bas"); // pas tout à fait : reste en bas
	});

	it("n'ouvre vers le haut que si le bas déborde ET le haut tient (invariant exhaustif)", () => {
		for (let bas = -100; bas <= 900; bas += 37) {
			for (let haut = -100; haut <= 500; haut += 41) {
				const côté = côtéPalette(bas, haut, 600);
				if (côté === "haut") {
					expect(bas).toBeGreaterThan(600 - MARGE);
					expect(haut).toBeGreaterThanOrEqual(MARGE);
				} else {
					expect(bas <= 600 - MARGE || haut < MARGE).toBe(true);
				}
			}
		}
	});
});
