/**
 * Modèles automatiques par dossier (tâche 14) : une nouvelle note `.md` **vide** créée dans
 * un dossier réglé est remplie depuis le modèle associé à ce dossier.
 *
 * Le cœur est pur (`remplirModele`, `contextePour`, `reglePour`, `chevauchent`,
 * `reglesCorrigees`) : les tests le characterisent sans Obsidian. `brancherModelesAuto`
 * pose le hook `vault.on("create")` avec ses deux gardes anti-flood (indexation initiale,
 * ctime ancien), et `desactiverReglesTemplater` retire les règles qui chevauchent les
 * dossiers gérés par Templater (détection dans `interop-obsidian.ts`).
 */
import { Notice, type App, type TAbstractFile, type TFile } from "obsidian";
import { t } from "../i18n";
import { templaterInfo } from "../interop-obsidian";
import type NotionFlowPlugin from "../main";

/** Une règle « dossier → modèle » : les deux champs sont des chemins non vides. */
export interface RegleModele {
	dossier: string;
	modele: string;
}

/** Valeurs substituées dans un modèle : `{{titre}}`, `{{date}}` (ISO), `{{heure}}` (HH:mm). */
export interface ContexteModele {
	titre: string;
	date: string;
	heure: string;
}

/**
 * Chemin normalisé pour les comparaisons : blancs rognés, `\` et `/+` réduits à `/`,
 * casse ignorée, Unicode replié en forme composée NFC (macOS écrit les chemins en NFD,
 * un dossier réglé tapé « Café » doit trouver « Cafe◌́ »), slash final retiré
 * (« / » reste la racine). Obsidian ne produit que des `/`, mais les réglages viennent
 * de data.json (édité à la main) et de Windows parfois.
 */
export function normaliserChemin(chemin: string): string {
	const coupe = chemin.trim().normalize("NFC").replace(/\\/g, "/").replace(/\/{2,}/g, "/").toLowerCase();
	const sansSlashFinal = coupe.length > 1 ? coupe.replace(/\/+$/, "") : coupe;
	return sansSlashFinal.length === 0 && chemin.trim().length > 0 ? "/" : sansSlashFinal;
}

/** Nombre de segments d'un chemin (« a/b/c » → 3) — la profondeur qui départage les règles. */
function profondeur(cheminNormalise: string): number {
	return cheminNormalise === "/" ? 0 : cheminNormalise.split("/").length;
}

/**
 * Remplace les placeholders `{{titre}}`, `{{date}}` et `{{heure}}` par les valeurs du
 * contexte, toutes les occurrences. Tout autre `{{…}}` reste tel quel (jamais d'interprétation
 * d'un gabarit d'un autre plugin : Templater a ses propres `<% %>` et les garde).
 */
export function remplirModele(modele: string, contexte: ContexteModele): string {
	return modele.replace(/\{\{(titre|date|heure)\}\}/g, (_entier, cle: string) => contexte[cle as keyof ContexteModele]);
}

/**
 * Le contexte de remplissage pour une note créée « maintenant » : son titre est le nom du
 * fichier sans extension, la date en `YYYY-MM-DD` et l'heure en `HH:mm` (heure locale,
 * zéros de tête compris).
 */
export function contextePour(titre: string, maintenant: Date): ContexteModele {
	const deux = (n: number): string => String(n).padStart(2, "0");
	return {
		titre,
		date: `${maintenant.getFullYear()}-${deux(maintenant.getMonth() + 1)}-${deux(maintenant.getDate())}`,
		heure: `${deux(maintenant.getHours())}:${deux(maintenant.getMinutes())}`,
	};
}

/**
 * La règle qui s'applique à un chemin de fichier : correspondance **par segments de chemin**
 * (`chemin === dossier` ou `chemin` commence par `dossier + "/"`, casse et séparateurs
 * normalisés) — jamais un préfixe de caractères (« 02 » ne capte pas « 0203 X »).
 * La règle la plus profonde (le plus de segments) gagne ; `null` si aucune.
 */
export function reglePour(chemin: string, regles: readonly RegleModele[]): RegleModele | null {
	const cheminNormalise = normaliserChemin(chemin);
	let retenue: RegleModele | null = null;
	let profondeurRetenue = -1;
	for (const regle of regles) {
		const dossier = normaliserChemin(regle.dossier);
		// « / » règle tout le coffre (sémantique Templater) ; sinon correspondance par segments.
		const dedans = dossier === "/" || cheminNormalise === dossier || cheminNormalise.startsWith(`${dossier}/`);
		if (dedans && profondeur(dossier) > profondeurRetenue) {
			retenue = regle;
			profondeurRetenue = profondeur(dossier);
		}
	}
	return retenue;
}

/**
 * Deux dossiers se chevauchent-ils ? (identiques, ou l'un contient l'autre ; la racine
 * « / » chevauche tout). Symétrique — sert au conflit Templater dans les deux sens.
 */
export function chevauchent(a: string, b: string): boolean {
	const x = normaliserChemin(a);
	const y = normaliserChemin(b);
	if (x === "/" || y === "/") return true;
	return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
}

/**
 * Assainit les règles lues dans data.json : une liste d'objets `dossier`/`modele` textuels
 * non vides (rognés). Tout le reste est jeté — un réglage mal édité ne doit jamais casser
 * le chargement ni écrire au mauvais endroit.
 */
export function reglesCorrigees(valeur: unknown): RegleModele[] {
	if (!Array.isArray(valeur)) return [];
	const regles: RegleModele[] = [];
	for (const entree of valeur) {
		if (typeof entree !== "object" || entree === null) continue;
		const { dossier, modele } = entree as Record<string, unknown>;
		if (typeof dossier !== "string" || typeof modele !== "string") continue;
		const dossierNet = dossier.trim();
		const modeleNet = modele.trim();
		if (dossierNet.length === 0 || modeleNet.length === 0) continue;
		regles.push({ dossier: dossierNet, modele: modeleNet });
	}
	return regles;
}

/** Un « create » est-il un fichier Markdown (pas un dossier, pas une pièce jointe) ? */
function estFichierMd(fichier: TAbstractFile): fichier is TFile & { stat: { size: number; ctime: number } } {
	return (
		"extension" in fichier &&
		(fichier as TFile).extension === "md" &&
		typeof (fichier as TFile).basename === "string" &&
		typeof (fichier as TFile & { stat: { size: number } }).stat?.size === "number"
	);
}

/**
 * Marge de fraîcheur du ctime (ms) : une note créée « maintenant » a un ctime à l'instant ;
 * les fichiers de l'indexation initiale ont un ctime ancien. Cinq secondes couvrent un
 * léger décalage d'horloge sans devenir un second filet pour l'indexation (déjà bloquée
 * par le drapeau « layout prêt »).
 */
const MARGE_CTIME_MS = 5_000;

/** Résout le chemin d'un modèle en fichier Markdown, ou `null` (introuvable, pas un .md). */
function resoudreGabarit(app: App, cheminModele: string): TFile | null {
	const fichier = app.vault.getAbstractFileByPath(cheminModele) ?? app.vault.getAbstractFileByPath(`${cheminModele}.md`);
	if (!fichier || !("extension" in fichier) || (fichier as TFile).extension !== "md") return null;
	return fichier as TFile;
}

/** Remplit une note vide d'après sa règle ; prévient en cas de gabarit manquant, ne lève jamais. */
async function appliquerSurCreation(plugin: NotionFlowPlugin, fichier: TAbstractFile): Promise<void> {
	try {
		if (!plugin.settings.modelesAutoActives) return;
		if (!estFichierMd(fichier)) return;
		// Garde « fichier vide » : une note qui a déjà du contenu n'est jamais touchée.
		if (fichier.stat.size !== 0) return;
		// Garde anti-flood : ctime ancien ⇒ fichier d'indexation, pas une création réelle.
		if (fichier.stat.ctime < Date.now() - MARGE_CTIME_MS) return;
		const regle = reglePour(fichier.path, plugin.settings.modelesAuto);
		if (!regle) return;
		// Coexistence Templater, lue **au moment de l'événement** (pas seulement au chargement) :
		// une règle ajoutée en session sur un dossier que Templater gère ne doit jamais produire
		// une double application, et Templater peut charger après nous.
		if (templaterInfo(plugin.app).dossiers.some((dossier) => chevauchent(regle.dossier, dossier))) return;
		const gabarit = resoudreGabarit(plugin.app, regle.modele);
		if (!gabarit) {
			new Notice(t("modeles.gabaritIntrouvable", { cible: regle.modele }), 15000);
			return;
		}
		// Le modèle ne s'applique jamais à lui-même (créer le modèle dans son dossier réglé).
		if (gabarit.path === fichier.path) return;
		const modele = await plugin.app.vault.cachedRead(gabarit);
		const rempli = remplirModele(modele, contextePour(fichier.basename, new Date()));
		// `process` protège la course lecture-écriture : du contenu arrivé entre l'événement et
		// ici (frappe très rapide, synchro) est préservé — on n'écrit que sur une note restée vide.
		await plugin.app.vault.process(fichier, (data) => (data.length === 0 ? rempli : data));
	} catch {
		new Notice(t("modeles.echec", { note: "path" in fichier ? String(fichier.path) : "?" }), 15000);
	}
}

/**
 * Branche le remplissage automatique sur `vault.on("create")`. Deux gardes anti-flood :
 * les « create » antérieurs au layout prêt (l'indexation initiale d'Obsidian rejoue
 * `create` pour chaque fichier existant) sont ignorés par drapeau, et un ctime ancien
 * est ignoré aussi — ceinture et bretelles, car une réindexation tardive n'est pas
 * impossible. L'écriture passe par `vault.process` (pas de course avec un autre éditeur).
 */
export function brancherModelesAuto(plugin: NotionFlowPlugin): void {
	let pret = false;
	plugin.app.workspace.onLayoutReady(() => {
		pret = true;
	});
	plugin.registerEvent(
		plugin.app.vault.on("create", (fichier) => {
			if (!pret) return;
			void appliquerSurCreation(plugin, fichier);
		}),
	);
}

/**
 * Coexistence Templater : si Templater est actif avec ses modèles par dossier et que des
 * dossiers réglés chez nous sont aussi les siens, **nos** règles pour ces dossiers sont
 * retirées (et sauvegardées) avec une `Notice` — jamais de double application. Renvoie
 * la liste des dossiers désactivés (vide : rien à faire, Templater absent ou inactif).
 */
export async function desactiverReglesTemplater(plugin: NotionFlowPlugin): Promise<string[]> {
	const info = templaterInfo(plugin.app);
	if (!info.actif) return [];
	const enChevauchement = plugin.settings.modelesAuto.filter((regle) =>
		info.dossiers.some((dossier) => chevauchent(regle.dossier, dossier)),
	);
	if (enChevauchement.length === 0) return [];
	const dossiersRetenus = new Set(enChevauchement.map((regle) => normaliserChemin(regle.dossier)));
	const dossiersAnnonces: string[] = [];
	for (const regle of enChevauchement) {
		const normalise = normaliserChemin(regle.dossier);
		if (!dossiersAnnonces.some((d) => normaliserChemin(d) === normalise)) dossiersAnnonces.push(regle.dossier);
	}
	plugin.settings.modelesAuto = plugin.settings.modelesAuto.filter(
		(regle) => !dossiersRetenus.has(normaliserChemin(regle.dossier)),
	);
	await plugin.saveSettings();
	new Notice(t("modeles.templater", { dossiers: dossiersAnnonces.join(", ") }), 15000);
	return dossiersAnnonces;
}
