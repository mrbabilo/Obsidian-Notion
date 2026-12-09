import { describe, expect, it } from "vitest";
import {
	VERSION_API,
	creerClient,
	type AppelHttp,
	type Requeteur,
	type ReponseHttp,
} from "../../src/import/cliente";

/*
 * Le client de l'API Notion : en-têtes du jeton d'intégration (aucune connexion navigateur),
 * limite de débit (~3 req/s, la file d'attente), reprises 429/529 avec Retry-After, erreurs
 * classées (404 = base non partagée, 401 = jeton invalide), pagination et fenêtrage
 * `created_time` pour les bases de plus de 10 000 lignes (§7 et §10.3 de l'étude API).
 */

const Jeton = "secret_test";

/** Une réponse HTTP de l'API, fabriquée pour le test. */
const reponse = (statut: number, texte = "", entetes: Record<string, string> = {}): ReponseHttp => ({
	statut,
	texte,
	entete: (nom: string) => {
		const trouve = Object.entries(entetes).find(([cle]) => cle.toLowerCase() === nom.toLowerCase());
		return trouve ? trouve[1] : null;
	},
});

const json = (objet: unknown): string => JSON.stringify(objet);

/** Un requêteur qui déroule un scénario d'appels (réponse ou exception) et enregistre tout. */
function requeteurScenarisé(
	scénario: Array<ReponseHttp | Error>,
): { requeteur: Requeteur; appels: AppelHttp[]; attentes: number[] } {
	const appels: AppelHttp[] = [];
	const attentes: number[] = [];
	let rang = 0;
	const requeteur: Requeteur = async (appel) => {
		appels.push(appel);
		const étape = scénario[Math.min(rang, scénario.length - 1)]!;
		rang += 1;
		if (étape instanceof Error) throw étape;
		return étape;
	};
	return { requeteur, appels, attentes: attentes };
}

/** Un client de test : file d'attente instantanée (les attentes sont juste enregistrées). */
function clientDe(scénario: ReponseHttp[] | Array<ReponseHttp | Error>, options: { tempoMs?: number; maxEssais?: number } = {}) {
	const { requeteur, appels, attentes } = requeteurScenarisé(scénario as Array<ReponseHttp | Error>);
	const client = creerClient(Jeton, requeteur, {
		tempoMs: options.tempoMs ?? 340,
		maxEssais: options.maxEssais ?? 3,
		attendre: async (ms: number) => {
			attentes.push(ms);
		},
	});
	return { client, appels, attentes };
}

const ok = (corps: unknown): ReponseHttp => reponse(200, json(corps));

describe("creerClient — en-têtes et transport", () => {
	it("appelle api.notion.com avec le jeton en Bearer et la version d'API épinglée", async () => {
		const { client, appels } = clientDe([ok({ id: "abc" })]);
		await client.requete("GET", "/v1/databases/abc");
		expect(appels).toHaveLength(1);
		expect(appels[0]!.url).toBe("https://api.notion.com/v1/databases/abc");
		expect(appels[0]!.entetes.Authorization).toBe(`Bearer ${Jeton}`);
		expect(appels[0]!.entetes["Notion-Version"]).toBe(VERSION_API);
	});

	it("un POST porte le corps en JSON et le Content-Type", async () => {
		const { client, appels } = clientDe([ok({ results: [] })]);
		await client.requete("POST", "/v1/search", { page_size: 100 });
		expect(appels[0]!.methode).toBe("POST");
		expect(appels[0]!.entetes["Content-Type"]).toBe("application/json");
		expect(JSON.parse(appels[0]!.corps ?? "{}")).toEqual({ page_size: 100 });
	});

	it("respecte la file d'attente (~3 req/s) entre deux requêtes", async () => {
		const { client, attentes } = clientDe([ok({}), ok({})]);
		await client.requete("GET", "/v1/users/me");
		await client.requete("GET", "/v1/users/me");
		expect(attentes.length).toBeGreaterThanOrEqual(1);
		expect(attentes.some((ms) => ms >= 300)).toBe(true);
	});
});

describe("creerClient — erreurs classées", () => {
	it("401 → authentification (jeton invalide), sans reprise", async () => {
		const { client, appels } = clientDe([reponse(401, json({ message: "API token is invalid." }))]);
		await expect(client.requete("GET", "/v1/users/me")).rejects.toMatchObject({ genre: "authentification" });
		expect(appels).toHaveLength(1);
	});

	it("404 → base non partagée avec la connexion", async () => {
		const { client } = clientDe([reponse(404, json({ message: "Could not find database" }))]);
		await expect(client.requete("GET", "/v1/databases/x")).rejects.toMatchObject({ genre: "nonPartage" });
	});

	it("400 validation_error → validation avec le message de l'API", async () => {
		const { client } = clientDe([reponse(400, json({ message: "Body failed validation", code: "validation_error" }))]);
		const erreur = await client.requete("GET", "/v1/databases/x").catch((e: Error) => e);
		expect((erreur as { genre: string }).genre).toBe("validation");
		expect(erreur.message).toContain("Body failed validation");
	});
});

describe("creerClient — reprises", () => {
	it("un 429 est réessayé après le Retry-After de l'API", async () => {
		const { client, appels, attentes } = clientDe([
			reponse(429, json({ code: "rate_limited" }), { "Retry-After": "2" }),
			ok({ id: "abc" }),
		]);
		const résultat = await client.requete("GET", "/v1/databases/abc");
		expect(résultat).toEqual({ id: "abc" });
		expect(appels).toHaveLength(2);
		expect(attentes).toContain(2000);
	});

	it("un 529 (service surchargé) est réessayé comme un 429", async () => {
		const { client, appels } = clientDe([
			reponse(529, "", {}),
			ok({ id: "abc" }),
		]);
		await client.requete("GET", "/v1/databases/abc");
		expect(appels).toHaveLength(2);
	});

	it("une panne réseau est réessayée, puis classée réseau si elle persiste", async () => {
		const panne = new Error("network error");
		const { client, appels } = clientDe([panne, panne, panne]);
		await expect(client.requete("GET", "/v1/users/me")).rejects.toMatchObject({ genre: "reseau" });
		expect(appels).toHaveLength(3);
	});

	it("un 429 persistant finit en erreur limite après le nombre d'essais", async () => {
		const limite = reponse(429, json({ code: "rate_limited" }), { "Retry-After": "0" });
		const { client, appels } = clientDe([limite, limite], { maxEssais: 2 });
		await expect(client.requete("GET", "/v1/users/me")).rejects.toMatchObject({ genre: "limite" });
		expect(appels).toHaveLength(2);
	});
});

describe("client.chercherBases", () => {
	it("listent les bases partagées (recherche paginée) avec leur titre", async () => {
		const { client, appels } = clientDe([
			ok({
				results: [
					{ object: "database", id: "b1", title: [{ plain_text: "MATHS • Fiches" }] },
					{ object: "database", id: "b2", title: [] },
				],
				has_more: true,
				next_cursor: "c2",
			}),
			ok({ results: [{ object: "database", id: "b3", title: [{ plain_text: "Journal" }] }], has_more: false }),
		]);
		const bases = await client.chercherBases();
		expect(bases).toEqual([
			{ id: "b1", titre: "MATHS • Fiches" },
			{ id: "b2", titre: "Sans titre" },
			{ id: "b3", titre: "Journal" },
		]);
		expect(appels[0]!.url).toBe("https://api.notion.com/v1/search");
		const corps2 = JSON.parse(appels[1]!.corps ?? "{}");
		expect(corps2.start_cursor).toBe("c2");
	});
});

describe("client.pagesDeDataSource", () => {
	it("pagine une data source triée par created_time croissant et dédoublonne par id", async () => {
		const { client, appels } = clientDe([
			ok({ results: [{ id: "p1", created_time: "2026-01-01T00:00:00Z" }], has_more: true, next_cursor: "c2" }),
			ok({ results: [{ id: "p1", created_time: "2026-01-01T00:00:00Z" }, { id: "p2", created_time: "2026-01-02T00:00:00Z" }], has_more: false }),
		]);
		const pages = await client.pagesDeDataSource("ds1");
		expect(pages.map((p) => p.id)).toEqual(["p1", "p2"]);
		const corps = JSON.parse(appels[0]!.corps ?? "{}");
		expect(appels[0]!.url).toBe("https://api.notion.com/v1/data_sources/ds1/query");
		expect(corps.page_size).toBe(100);
		expect(corps.sorts).toEqual([{ timestamp: "created_time", direction: "ascending" }]);
		expect(JSON.parse(appels[1]!.corps ?? "{}").start_cursor).toBe("c2");
	});

	it("fenêtre par created_time quand la réponse est incomplète (plafond 10 000)", async () => {
		const { client, appels } = clientDe([
			ok({
				results: [
					{ id: "p1", created_time: "2026-01-01T00:00:00Z" },
					{ id: "p2", created_time: "2026-01-02T00:00:00Z" },
				],
				has_more: false,
				request_status: { type: "incomplete" },
			}),
			ok({
				results: [
					{ id: "p3", created_time: "2026-01-03T00:00:00Z" },
				],
				has_more: false,
			}),
		]);
		const pages = await client.pagesDeDataSource("ds1");
		expect(pages.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
		const corps2 = JSON.parse(appels[1]!.corps ?? "{}");
		expect(corps2.filter).toEqual({
			and: [{ timestamp: "created_time", created_time: { after: "2026-01-02T00:00:00Z" } }],
		});
	});

	it("une fenêtre qui n'avance plus s'arrête avec une erreur explicite", async () => {
		const incomplet = ok({
			results: [{ id: "p1", created_time: "2026-01-01T00:00:00Z" }],
			has_more: false,
			request_status: { type: "incomplete" },
		});
		const { client, appels } = clientDe([incomplet, incomplet]);
		await expect(client.pagesDeDataSource("ds1")).rejects.toMatchObject({ genre: "inconnu" });
		expect(appels.length).toBeGreaterThanOrEqual(2);
	});
});

describe("client.blocsDePage", () => {
	it("pagine les enfants d'un bloc", async () => {
		const { client, appels } = clientDe([
			ok({ results: [{ id: "b1", type: "paragraph", paragraph: {} }], has_more: true, next_cursor: "c2" }),
			ok({ results: [{ id: "b2", type: "divider", divider: {} }], has_more: false }),
		]);
		const blocs = await client.blocsDePage("page1");
		expect(blocs.map((b) => b.id)).toEqual(["b1", "b2"]);
		expect(appels[0]!.url).toBe("https://api.notion.com/v1/blocks/page1/children?page_size=100");
		expect(appels[1]!.url).toContain("start_cursor=c2");
	});
});
