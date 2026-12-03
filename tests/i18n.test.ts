import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { t } from "../src/i18n";

/** Clés écrites en littéral dans les appels `t("…")` d'un dossier, récursivement. */
function clesAppelees(dossier: string): { fichier: string; cle: string }[] {
	const trouvees: { fichier: string; cle: string }[] = [];
	for (const entree of readdirSync(dossier, { withFileTypes: true })) {
		const chemin = join(dossier, entree.name);
		if (entree.isDirectory()) {
			trouvees.push(...clesAppelees(chemin));
		} else if (entree.name.endsWith(".ts")) {
			const source = readFileSync(chemin, "utf8");
			for (const correspondance of source.matchAll(/\bt\(\s*"([^"]+)"/g)) {
				trouvees.push({ fichier: chemin, cle: correspondance[1] ?? "" });
			}
		}
	}
	return trouvees;
}

describe("t()", () => {
	it("renvoie une chaîne française pour une clé connue", () => {
		const chaine = t("menu.titre");
		expect(chaine).not.toBe("");
		expect(chaine).not.toBe("menu.titre");
	});

	it("renvoie la clé elle-même quand elle est inconnue", () => {
		expect(t("cle.inexistante")).toBe("cle.inexistante");
	});

	it("renvoie la clé elle-même quand elle est un nom hérité d'Object", () => {
		expect(t("constructor")).toBe("constructor");
		expect(t("toString")).toBe("toString");
	});

	it("remplace les marques {nom} par les valeurs fournies", () => {
		const texte = t("bloc.erreur.champManquant", { champ: "label", type: "button" });
		expect(texte).toContain("« label »");
		expect(texte).toContain("« button »");
		expect(texte).not.toContain("{");
	});

	it("insère la valeur littéralement, sans la ré-interpréter ($&, $1, {type}…)", () => {
		for (const piege of ["$&{x}", "$1 $$ $`", "{type}", "{champ}"]) {
			const texte = t("bloc.erreur.champManquant", { champ: piege, type: "button" });
			expect(texte).toBe(`Le champ « ${piege} » est obligatoire dans un bloc « button ».`);
		}
	});

	it("laisse intacte une marque sans valeur", () => {
		expect(t("bloc.erreur.champManquant", { champ: "label" })).toContain("{type}");
	});

	// Les clés composées dynamiquement échappent à ce contrôle.
	it("connaît toutes les clés appelées dans src/", () => {
		const appelees = clesAppelees(join(import.meta.dirname, "../src"));
		expect(appelees.length).toBeGreaterThan(0);
		for (const { fichier, cle } of appelees) {
			expect(t(cle), `${fichier} : ${cle}`).not.toBe(cle);
		}
	});
});
