/**
 * L'écran de l'import Notion : le choix de la base (recherche filtrée, dans la continuité
 * de la grille d'images et du menu de la page) puis l'import lui-même. La modal n'est
 * qu'un mince hôte ; le transport HTTP réel (`requestUrl` d'Obsidian) est chargé à la
 * demande, et l'environnement de coffre (`vault`) est construit ici, hors des modules
 * purs testés.
 *
 * **Aucune connexion navigateur** : l'authentification passe par le jeton d'intégration
 * réglé par la personne — l'erreur Google « Ce navigateur ou cette application ne sont
 * peut-être pas sécurisés » ne peut pas se produire dans ce flux.
 */
import { Modal, Notice, type App } from "obsidian";
import { t } from "../i18n";
import { ErreurNotion, creerClient, type ClientNotion, type Requeteur } from "./cliente";
import { importerBaseDeDonnees, type EnvironnementImport } from "./importeur";

/** Une base de données accessible à la connexion (résultat de la recherche Notion). */
export interface BaseAccessible {
	id: string;
	titre: string;
}

/** Le message français d'un échec : les genres connus ont leur clé, le reste est dit tel quel. */
function messageDEchec(cause: unknown): string {
	if (cause instanceof ErreurNotion) {
		const cle = `import.erreur.${cause.genre}`;
		const texte = t(cle, { message: cause.message });
		if (texte !== cle) return texte;
		return cause.message;
	}
	return cause instanceof Error ? cause.message : String(cause);
}

/** Le transport HTTP réel dans Obsidian (chargé à la demande, hors des tests). */
async function creerTransportReel(): Promise<Requeteur> {
	const { requestUrl } = await import("obsidian");
	return async (appel) => {
		const reponse = await requestUrl({
			url: appel.url,
			method: appel.methode,
			headers: appel.entetes,
			body: appel.corps,
			throw: false,
		});
		return { statut: reponse.status, texte: reponse.text, entete: (nom: string) => reponse.headers[nom.toLowerCase()] ?? null };
	};
}

/** L'environnement de coffre : dossiers, écritures et notices passent par l'API Obsidian. */
function environnementCoffre(app: App): EnvironnementImport {
	return {
		async creerDossier(chemin: string) {
			try {
				await app.vault.createFolder(chemin);
			} catch {
				// Le dossier existe déjà (ré-import) : rien à faire.
			}
		},
		async ecrire(chemin: string, contenu: string) {
			const existant = app.vault.getAbstractFileByPath(chemin);
			if (existant) await app.vault.modify(existant as Parameters<typeof app.vault.modify>[0], contenu);
			else await app.vault.create(chemin, contenu);
		},
		notifier(message: string) {
			new Notice(message, 6000);
		},
	};
}

/**
 * La liste des bases dans `conteneur` : un champ de recherche au-dessus d'une liste de
 * boutons (une base chacun), filtrée au fil de la saisie sans accents ni casse, un
 * message « aucune base » hors de la liste. Renvoie le champ de recherche (focus posé).
 */
function creerListeBases(conteneur: HTMLElement, bases: readonly BaseAccessible[], onChoix: (base: BaseAccessible) => void): HTMLInputElement {
	const document_ = conteneur.ownerDocument;
	const recherche = document_.createElement("input");
	recherche.type = "search";
	recherche.placeholder = t("import.modal.recherche");
	recherche.setAttribute("aria-label", t("import.modal.recherche"));
	conteneur.appendChild(recherche);

	const liste = document_.createElement("div");
	liste.setAttribute("role", "listbox");
	liste.setAttribute("aria-label", t("import.modal.grille.aria"));
	conteneur.appendChild(liste);

	const sansResultat = document_.createElement("p");
	sansResultat.textContent = t("import.modal.aucune");
	sansResultat.style.opacity = "0.7";
	conteneur.appendChild(sansResultat);

	const normalise = (texte: string): string => texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

	const afficher = (): void => {
		const filtre = normalise(recherche.value.trim());
		const visibles = bases.filter((base) => filtre.length === 0 || normalise(base.titre).includes(filtre));
		liste.empty();
		for (const base of visibles) {
			const bouton = document_.createElement("button");
			bouton.type = "button";
			bouton.className = "nf-import-base";
			bouton.textContent = base.titre;
			bouton.addEventListener("click", () => onChoix(base));
			liste.appendChild(bouton);
		}
		sansResultat.style.display = visibles.length > 0 ? "none" : "block";
	};
	recherche.addEventListener("input", afficher);
	afficher();
	return recherche;
}

/** La modal hôte : titre, liste des bases, choix → l'import démarre. */
class ModalChoixBase extends Modal {
	constructor(
		app: App,
		private readonly bases: readonly BaseAccessible[],
		private readonly onChoix: (base: BaseAccessible) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.textContent = t("import.modal.titre");
		this.contentEl.empty();
		const recherche = creerListeBases(this.contentEl, this.bases, (base) => {
			this.close();
			this.onChoix(base);
		});
		recherche.focus();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** L'import d'une base choisie : notices de progression, panne classée en message clair. */
async function lancerImport(app: App, client: ClientNotion, base: BaseAccessible, dossierRacine: string): Promise<void> {
	const env = environnementCoffre(app);
	try {
		const resultat = await importerBaseDeDonnees(client, base.id, env, { dossier: dossierRacine });
		new Notice(t("import.fait", { notes: resultat.notes, dossier: resultat.dossier }), 15000);
	} catch (cause) {
		new Notice(t("import.echec", { message: messageDEchec(cause) }), 20000);
	}
}

/**
 * Le point d'entrée de la commande « Import Notion » : jeton requis (notice sinon),
 * recherche des bases partagées, choix dans la modal, import dans le dossier réglé.
 */
export async function ouvrirImportNotion(app: App, jeton: string, dossierRacine: string): Promise<void> {
	const jetonNettoye = jeton.trim();
	if (jetonNettoye.length === 0) {
		new Notice(t("import.sansJeton"), 15000);
		return;
	}
	new Notice(t("import.recherche"), 5000);
	const client = creerClient(jetonNettoye, await creerTransportReel());
	let bases: BaseAccessible[];
	try {
		bases = await client.chercherBases();
	} catch (cause) {
		new Notice(t("import.echec", { message: messageDEchec(cause) }), 20000);
		return;
	}
	if (bases.length === 0) {
		new Notice(t("import.aucuneBase"), 15000);
		return;
	}
	new ModalChoixBase(app, bases, (base) => void lancerImport(app, client, base, dossierRacine.replace(/\/+$/, ""))).open();
}
