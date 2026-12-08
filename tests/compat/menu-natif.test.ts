/**
 * Coexistence avec le menu slash natif d'Obsidian (voir `src/compat/menu-natif.ts`).
 *
 * Le module natif est simulé : aucun test ne lance Obsidian. Ce qui compte ici est le contrat
 * « je n'ai désactivé que ce qui était actif, et je le rends tel qu'il était ».
 */
import { describe, expect, it, vi } from "vitest";
import type { App } from "obsidian";
import { desactiverMenuNatif, menuNatifActif, reactiverMenuNatif } from "../../src/compat/menu-natif";

function moduleNatif(actif: boolean) {
	const module = {
		enabled: actif,
		disable: vi.fn(() => {
			module.enabled = false;
		}),
		enable: vi.fn(() => {
			module.enabled = true;
		}),
	};
	return module;
}

function appAvec(module: unknown): App {
	return { internalPlugins: { plugins: { "slash-command": module } } } as unknown as App;
}

describe("menu slash natif d'Obsidian", () => {
	it("dit actif seulement si le module existe et est activé", () => {
		expect(menuNatifActif(appAvec(moduleNatif(true)))).toBe(true);
		expect(menuNatifActif(appAvec(moduleNatif(false)))).toBe(false);
		expect(menuNatifActif(appAvec(undefined))).toBe(false);
		expect(menuNatifActif({} as unknown as App)).toBe(false);
	});

	it("désactive un module actif et le dit", () => {
		const module = moduleNatif(true);
		expect(desactiverMenuNatif(appAvec(module))).toBe(true);
		expect(module.disable).toHaveBeenCalledOnce();
		expect(module.enabled).toBe(false);
	});

	it("ne touche pas un module déjà désactivé (rien à restaurer en se déchargeant)", () => {
		const module = moduleNatif(false);
		expect(desactiverMenuNatif(appAvec(module))).toBe(false);
		expect(module.disable).not.toHaveBeenCalled();
	});

	it("sans module ou sans API, ne lève pas et ne promet rien", () => {
		expect(desactiverMenuNatif(appAvec(undefined))).toBe(false);
		expect(desactiverMenuNatif(appAvec({ enabled: true }))).toBe(false);
		const casse = {
			enabled: true,
			disable: () => {
				throw new Error("boum");
			},
		};
		expect(desactiverMenuNatif(appAvec(casse))).toBe(false);
		expect(desactiverMenuNatif({} as unknown as App)).toBe(false);
	});

	it("réactive un module désactivé, laisse un module actif tranquille", () => {
		const module = moduleNatif(false);
		expect(reactiverMenuNatif(appAvec(module))).toBe(true);
		expect(module.enable).toHaveBeenCalledOnce();
		const actif = moduleNatif(true);
		expect(reactiverMenuNatif(appAvec(actif))).toBe(true);
		expect(actif.enable).not.toHaveBeenCalled();
		expect(reactiverMenuNatif(appAvec(undefined))).toBe(false);
	});
});
