import { Plugin } from "obsidian";
import { rendreBloc } from "./blocs/rendu";
import { TYPES_BLOC } from "./blocs/types";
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
	chargementExtensions(): void {
		this.enregistrerBlocsStyles();
	}

	/**
	 * Un processeur par langage de bloc de code (```button, ```card…) : lecture de la source
	 * du fence → validation → élément DOM. `rendreBloc` ne lève jamais, une config invalide
	 * s'affiche comme un bloc d'erreur dans la note.
	 */
	private enregistrerBlocsStyles(): void {
		for (const type of TYPES_BLOC) {
			this.registerMarkdownCodeBlockProcessor(type, (source, el, ctx) => {
				rendreBloc(type, source, el, { app: this.app, plugin: this, sourcePath: ctx.sourcePath });
			});
		}
	}

	async loadSettings(): Promise<void> {
		const enregistres: unknown = await this.loadData();
		const partiels = typeof enregistres === "object" && enregistres !== null ? enregistres : {};
		this.settings = { ...DEFAULT_SETTINGS, ...partiels };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
