import { describe, expect, it, vi } from "vitest";
import type { App } from "obsidian";
import { executerCommandeParId } from "../src/interop-obsidian";

function appAvec(commands: unknown): App {
	return { commands } as unknown as App;
}

describe("executerCommandeParId — API non officielle d'Obsidian", () => {
	it("appelle executeCommandById avec l'id et renvoie true si la commande a tourné", () => {
		const executeCommandById = vi.fn(() => true);
		expect(executerCommandeParId(appAvec({ executeCommandById }), "app:reload")).toBe(true);
		expect(executeCommandById).toHaveBeenCalledExactlyOnceWith("app:reload");
	});

	it("renvoie false quand la commande n'existe pas (ou n'est pas disponible)", () => {
		expect(executerCommandeParId(appAvec({ executeCommandById: () => false }), "inexistante:x")).toBe(false);
	});

	it("renvoie false, sans exception, quand l'API est absente", () => {
		expect(executerCommandeParId({} as App, "a:b")).toBe(false);
		expect(executerCommandeParId(appAvec(undefined), "a:b")).toBe(false);
		expect(executerCommandeParId(appAvec({}), "a:b")).toBe(false);
		expect(executerCommandeParId(appAvec({ executeCommandById: "pas une fonction" }), "a:b")).toBe(false);
	});

	it("renvoie false, sans exception, quand la commande lève", () => {
		const executeCommandById = () => {
			throw new Error("boum");
		};
		expect(executerCommandeParId(appAvec({ executeCommandById }), "a:b")).toBe(false);
	});

	it("garde le `this` de l'objet commands (méthode appelée sur son objet)", () => {
		const commands = {
			vus: [] as string[],
			executeCommandById(this: { vus: string[] }, id: string): boolean {
				this.vus.push(id);
				return true;
			},
		};
		expect(executerCommandeParId(appAvec(commands), "x:y")).toBe(true);
		expect(commands.vus).toEqual(["x:y"]);
	});
});
