/**
 * Le client de l'API Notion pour l'import.
 *
 * Références : §7 et §10.3 de docs/audits/etude-api-bases-notion.md, et le piège SavoirIA
 * « notion-api-pieges-dates-importeur ». Points datés respectés :
 * - authentification par **jeton d'intégration interne** (aucune connexion navigateur —
 *   l'erreur « Ce navigateur ou cette application ne sont peut-être pas sécurisés » de
 *   Google ne peut pas se produire dans ce flux) ;
 * - modèle **data source** (version d'API épinglée 2025-09-03, où une query renvoie
 *   toutes les propriétés — le comportement « title seul » date de 2026-12-01) ;
 * - file d'attente ~3 req/s (180 req/min hors plans Business) ;
 * - 429/529 repris en respectant `Retry-After` ; une panne réseau est reprise 3 fois ;
 * - **404 = non partagé** avec la connexion (modèle de partage strict) : ce n'est pas une
 *   erreur fatale, c'est un guide utilisateur ;
 * - query de data source plafonnée à 10 000 résultats avec `request_status: incomplete` →
 *   fenêtrage par `created_time` croissant, dédoublonnage par id.
 *
 * Le requêteur HTTP est injecté (Obsidian `requestUrl` en production, scénario de test
 * sinon) : la logique de reprise et de pagination se teste sans réseau.
 */

export const VERSION_API = "2025-09-03";
const BASE = "https://api.notion.com";

/** Le genre d'un refus de l'API : chaque genre a sa notice française dans l'importeur. */
export type GenreErreur = "authentification" | "nonPartage" | "validation" | "limite" | "reseau" | "inconnu";

/** Une erreur classée : l'importeur la transforme en notice claire selon le genre. */
export class ErreurNotion extends Error {
	constructor(
		message: string,
		readonly genre: GenreErreur,
		readonly statut?: number,
	) {
		super(message);
		this.name = "ErreurNotion";
	}
}

/** Une réponse HTTP minimale (le vrai transport est Obsidian `requestUrl`). */
export interface ReponseHttp {
	statut: number;
	texte: string;
	entete(nom: string): string | null;
}

/** Un appel HTTP prêt à partir. */
export interface AppelHttp {
	url: string;
	methode: "GET" | "POST" | "PATCH";
	entetes: Record<string, string>;
	corps?: string;
}

/** Le transport injectable : Obsidian en production, un scénario de test sinon. */
export type Requeteur = (appel: AppelHttp) => Promise<ReponseHttp>;

export interface OptionsClient {
	/** L'intervalle minimal entre deux envois (340 ms ≈ 3 req/s, la limite des queries). */
	tempoMs?: number;
	/** Le nombre maximal d'essais d'une requête (reprises 429/529/réseau comprises). */
	maxEssais?: number;
	/** L'attente injectable (les tests enregistrent au lieu de dormir). */
	attendre?: (ms: number) => Promise<void>;
}

export interface ClientNotion {
	requete<T = Record<string, unknown>>(methode: "GET" | "POST" | "PATCH", chemin: string, corps?: unknown): Promise<T>;
	chercherBases(): Promise<Array<{ id: string; titre: string }>>;
	chargerBase(idBase: string): Promise<Record<string, unknown>>;
	chargerDataSource(id: string): Promise<Record<string, unknown>>;
	pagesDeDataSource(id: string): Promise<Array<Record<string, unknown>>>;
	blocsDePage(idPage: string): Promise<Array<Record<string, unknown>>>;
}

/** L'attente par défaut : un vrai `setTimeout`. */
const ATTENDRE: (ms: number) => Promise<void> = (ms) => new Promise((resoudre) => setTimeout(resoudre, ms));

/** Le titre lisible d'un objet Notion (rich text `title`), ou « Sans titre ». */
export function titreDeObjet(objet: Record<string, unknown>): string {
	const titre = objet.title;
	if (!Array.isArray(titre)) return "Sans titre";
	const texte = titre
		.map((segment) => (typeof segment === "object" && segment !== null ? String((segment as Record<string, unknown>).plain_text ?? "") : ""))
		.join("")
		.trim();
	return texte.length > 0 ? texte : "Sans titre";
}

/**
 * Le client : une file d'attente espace les envois d'au moins `tempoMs` ; chaque requête
 * est reprise jusqu'à `maxEssais` (429/529 selon `Retry-After`, réseau avec pauses
 * croissantes) ; les refus 4xx ne sont **pas** repris — ils sont classés.
 */
export function creerClient(jeton: string, requeteur: Requeteur, options: OptionsClient = {}): ClientNotion {
	const tempoMs = options.tempoMs ?? 340;
	const maxEssais = options.maxEssais ?? 3;
	const attendre = options.attendre ?? ATTENDRE;
	let premierEnvoi = true;
	let file: Promise<void> = Promise.resolve();

	/** Espace cet envoi des précédents (le premier part tout de suite). */
	function freiner(): Promise<void> {
		const tour = file.then(async () => {
			if (premierEnvoi) {
				premierEnvoi = false;
				return;
			}
			if (tempoMs > 0) await attendre(tempoMs);
		});
		file = tour.catch(() => undefined);
		return tour;
	}

	/** Classe un refus HTTP (hors 429/529) selon le code. */
	function classer(reponse: ReponseHttp): ErreurNotion {
		let message = "";
		try {
			const corps: unknown = JSON.parse(reponse.texte);
			if (corps !== null && typeof corps === "object" && typeof (corps as Record<string, unknown>).message === "string") {
				message = (corps as Record<string, unknown>).message as string;
			}
		} catch {
			// Le corps n'est pas du JSON : le message reste vide.
		}
		const detail = message.length > 0 ? ` : ${message}` : "";
		if (reponse.statut === 401) {
			return new ErreurNotion(`Notion a refusé le jeton (401${detail}) — vérifiez le jeton d'intégration dans les réglages.`, "authentification", 401);
		}
		if (reponse.statut === 404) {
			return new ErreurNotion(`Introuvable (404${detail}) : cette page ou base n'est pas partagée avec l'intégration — dans Notion, menu « ••• » → Connexions → ajoutez votre intégration.`, "nonPartage", 404);
		}
		if (reponse.statut === 400 || reponse.statut === 422) {
			return new ErreurNotion(`Notion a refusé la requête (400${detail})`, "validation", reponse.statut);
		}
		return new ErreurNotion(`Erreur HTTP ${reponse.statut}${detail}`, "inconnu", reponse.statut);
	}

	async function requete<T = Record<string, unknown>>(methode: "GET" | "POST" | "PATCH", chemin: string, corps?: unknown): Promise<T> {
		const corpsTexte = corps === undefined ? undefined : JSON.stringify(corps);
		const entetes: Record<string, string> = {
			Authorization: `Bearer ${jeton}`,
			"Notion-Version": VERSION_API,
		};
		if (corpsTexte !== undefined) entetes["Content-Type"] = "application/json";
		const appel: AppelHttp = { url: `${BASE}${chemin}`, methode, entetes, corps: corpsTexte };

		let dernierGenre: GenreErreur = "inconnu";
		for (let essai = 1; essai <= maxEssais; essai++) {
			await freiner();
			let reponse: ReponseHttp;
			try {
				reponse = await requeteur(appel);
			} catch (cause) {
				dernierGenre = "reseau";
				if (essai < maxEssais) {
					await attendre(1000 * essai);
					continue;
				}
				throw new ErreurNotion(`Notion est injoignable après ${maxEssais} essais (${cause instanceof Error ? cause.message : String(cause)})`, "reseau");
			}
			if (reponse.statut >= 200 && reponse.statut < 300) {
				if (reponse.texte.length === 0) return {} as T;
				try {
					return JSON.parse(reponse.texte) as T;
				} catch {
					throw new ErreurNotion("La réponse de Notion est illisible (JSON invalide)", "inconnu", reponse.statut);
				}
			}
			if (reponse.statut === 429 || reponse.statut === 529) {
				dernierGenre = "limite";
				const seconde = Number.parseFloat(reponse.entete("Retry-After") ?? "");
				await attendre(Number.isFinite(seconde) ? seconde * 1000 : 1000);
				continue;
			}
			throw classer(reponse);
		}
		if (dernierGenre === "limite") {
			throw new ErreurNotion(`Notion limite le rythme des requêtes même après ${maxEssais} essais : réessayez dans quelques minutes.`, "limite");
		}
		throw new ErreurNotion(`La requête a échoué après ${maxEssais} essais.`, dernierGenre);
	}

	async function chercherBases(): Promise<Array<{ id: string; titre: string }>> {
		const bases: Array<{ id: string; titre: string }> = [];
		let curseur: string | undefined = undefined;
		do {
			const corps: Record<string, unknown> = { filter: { property: "object", value: "database" }, page_size: 100 };
			if (curseur !== undefined) corps.start_cursor = curseur;
			const reponse = await requete<{ results?: Array<Record<string, unknown>>; has_more?: boolean; next_cursor?: string }>("POST", "/v1/search", corps);
			for (const objet of reponse.results ?? []) {
				if (objet.object !== "database" || typeof objet.id !== "string") continue;
				bases.push({ id: objet.id, titre: titreDeObjet(objet) });
			}
			curseur = reponse.has_more === true && typeof reponse.next_cursor === "string" ? reponse.next_cursor : undefined;
		} while (curseur !== undefined);
		return bases;
	}

	async function chargerBase(idBase: string): Promise<Record<string, unknown>> {
		return requete("GET", `/v1/databases/${idBase}`);
	}

	async function chargerDataSource(id: string): Promise<Record<string, unknown>> {
		return requete("GET", `/v1/data_sources/${id}`);
	}

	/**
	 * Toutes les lignes d'une data source, triées par `created_time` croissant. Si l'API
	 * répond `request_status: incomplete` (plafond de 10 000 résultats), la requête est
	 * **fenêtrée** par `created_time` (jamais par `last_edited_time`) et les pages sont
	 * dédoublonnées par id ; une fenêtre qui n'avance plus s'arrête avec une erreur claire
	 * plutôt que de tourner en rond.
	 */
	async function pagesDeDataSource(id: string): Promise<Array<Record<string, unknown>>> {
		const pages = new Map<string, Record<string, unknown>>();
		let filtreTemps: Record<string, unknown> | undefined = undefined;
		for (let passe = 0; passe < 50; passe++) {
			let dernierTemps: string | undefined = undefined;
			let nouveau = 0;
			let incomplet = false;
			let curseur: string | undefined = undefined;
			do {
				const corps: Record<string, unknown> = { page_size: 100, sorts: [{ timestamp: "created_time", direction: "ascending" }] };
				if (filtreTemps !== undefined) corps.filter = filtreTemps;
				if (curseur !== undefined) corps.start_cursor = curseur;
				const reponse = await requete<{ results?: Array<Record<string, unknown>>; has_more?: boolean; next_cursor?: string; request_status?: { type?: string } }>(
					"POST",
					`/v1/data_sources/${id}/query`,
					corps,
				);
				for (const page of reponse.results ?? []) {
					if (typeof page.id !== "string") continue;
					if (!pages.has(page.id)) nouveau += 1;
					pages.set(page.id, page);
					const temps = typeof page.created_time === "string" ? page.created_time : undefined;
					if (temps !== undefined && (dernierTemps === undefined || temps > dernierTemps)) dernierTemps = temps;
				}
				incomplet = reponse.request_status?.type === "incomplete";
				curseur = reponse.has_more === true && typeof reponse.next_cursor === "string" ? reponse.next_cursor : undefined;
			} while (curseur !== undefined);
			if (!incomplet) return [...pages.values()];
			if (nouveau === 0 || dernierTemps === undefined) {
				throw new ErreurNotion(
					"Cette base dépasse 10 000 lignes et le découpage par date de création n'a plus progressé : importez-la par plages de dates (filtre Notion), ou contactez le support du plugin.",
					"inconnu",
				);
			}
			filtreTemps = { and: [{ timestamp: "created_time", created_time: { after: dernierTemps } }] };
		}
		throw new ErreurNotion("Cette base dépasse le découpage possible (50 passes par created_time) : importez-la par plages de dates.", "inconnu");
	}

	async function blocsDePage(idPage: string): Promise<Array<Record<string, unknown>>> {
		const blocs: Array<Record<string, unknown>> = [];
		let curseur: string | undefined = undefined;
		do {
			const chemin: string = `/v1/blocks/${idPage}/children?page_size=100${curseur !== undefined ? `&start_cursor=${encodeURIComponent(curseur)}` : ""}`;
			const reponse: { results?: Array<Record<string, unknown>>; has_more?: boolean; next_cursor?: string } = await requete("GET", chemin);
			for (const bloc of reponse.results ?? []) blocs.push(bloc);
			curseur = reponse.has_more === true && typeof reponse.next_cursor === "string" ? reponse.next_cursor : undefined;
		} while (curseur !== undefined);
		return blocs;
	}

	return { requete, chercherBases, chargerBase, chargerDataSource, pagesDeDataSource, blocsDePage };
}
