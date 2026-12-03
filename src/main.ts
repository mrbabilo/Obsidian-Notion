import { Plugin } from "obsidian";
import { DEFAULT_SETTINGS, NotionFlowSettings, NotionFlowSettingTab } from "./settings";

export default class NotionFlowPlugin extends Plugin {
	settings: NotionFlowSettings = { ...DEFAULT_SETTINGS };

	async onload(): Promise<void> {
		await this.loadSettings();
		this.addSettingTab(new NotionFlowSettingTab(this.app, this));
		this.chargementExtensions();
	}

	/**
	 * Point d'accroche des tâches suivantes : c'est ici que s'enregistrent les
	 * extensions CodeMirror et les processeurs de blocs. Vide au squelette.
	 */
	chargementExtensions(): void {}

	async loadSettings(): Promise<void> {
		const enregistres: unknown = await this.loadData();
		const partiels = typeof enregistres === "object" && enregistres !== null ? enregistres : {};
		this.settings = { ...DEFAULT_SETTINGS, ...partiels };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
