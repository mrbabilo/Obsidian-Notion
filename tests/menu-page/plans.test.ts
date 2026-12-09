import { describe, expect, it } from "vitest";
import { nomCopie } from "../../src/menu-page/plans";

describe("nom de la copie d'une note (plan pur)", () => {
	it("même dossier, même extension, suffixe « (copie) »", () => {
		expect(nomCopie("Notes/Note.md", [])).toBe("Notes/Note (copie).md");
		expect(nomCopie("Note.md", [])).toBe("Note (copie).md");
		expect(nomCopie("B/B.canvas", [])).toBe("B/B (copie).canvas");
	});

	it("le premier suffixe libre gagne : « (copie) », puis « (copie 2) », « (copie 3) »…", () => {
		const existants = ["Notes/Note.md", "Notes/Note (copie).md"];
		expect(nomCopie("Notes/Note.md", existants)).toBe("Notes/Note (copie 2).md");
		const toutPris = [...existants, "Notes/Note (copie 2).md"];
		expect(nomCopie("Notes/Note.md", toutPris)).toBe("Notes/Note (copie 3).md");
	});

	it("sans collision, « (copie) » tout court — même si un « (copie 2) » existe déjà", () => {
		expect(nomCopie("Notes/Note.md", ["Notes/Note (copie 2).md"])).toBe("Notes/Note (copie).md");
	});

	it("un fichier sans extension garde son nom entier comme base ; un nom caché aussi", () => {
		expect(nomCopie("Dossier/Makefile", [])).toBe("Dossier/Makefile (copie)");
		expect(nomCopie("Dossier/.env", [])).toBe("Dossier/.env (copie)");
	});

	it("les dossiers voisins ne comptent pas : seul le chemin complet existe déjà", () => {
		expect(nomCopie("Notes/Note.md", ["Autres/Note (copie).md"])).toBe("Notes/Note (copie).md");
	});
});
