import type { Component, TFile } from "obsidian";
import { t } from "../i18n";
import { executerActions } from "./actions-bouton";
import { majEvaluation, majProgression } from "./affichage-donnees";
import { nombreDepuisValeur } from "./donnees";
import { brancherDonnees } from "./liaison";
import { parseBloc } from "./registre";
import { construireToc, type TitreNote } from "./toc";
import type { ActionBouton, BlocConfig, ContexteRendu, ErreurBloc, TypeBloc } from "./types";

/*
 * Rendu en lecture des blocs stylés.
 *
 * `creerElementBloc` ne dépend d'aucun état global et ne touche qu'au DOM qu'il crée : au rendu, il
 * lit le coffre (frontmatter, résolution des images) sans jamais y écrire. Seul le **clic** d'un
 * bouton agit (`accrocherActionsBouton` → `actions-bouton.ts`) : il peut lancer une commande
 * Obsidian, ouvrir ou créer une note, ouvrir un lien externe ou insérer un modèle dans l'éditeur.
 * Le live preview (tâche 6) réutilise ce rendu tel quel.
 * Les blocs liés au frontmatter (progress, rating) sont rendus ici depuis le cache d'Obsidian ; leur
 * rafraîchissement et l'écriture de la propriété sont dans `liaison.ts`, branchée par `rendreBloc`
 * quand on lui donne un cycle de vie.
 * Tout texte venu du YAML de la note passe par `textContent` : jamais `innerHTML`.
 */

type Frontmatter = Readonly<Record<string, unknown>>;

/** Chaîne de secours de l'image d'une carte, par ordre de priorité décroissante. */
const PROPRIETES_IMAGE = ["banner", "cover", "image"] as const;

// ───────────────────────── DOM ─────────────────────────

/*
 * Document de création des éléments : toujours **celui du conteneur reçu** (`el.ownerDocument`), jamais
 * `activeDocument`. En live preview, Obsidian appelle notre gestionnaire pendant la construction du
 * widget, **avant** son insertion : `el` est détaché, et la fenêtre qui a le focus à cet instant n'est
 * pas forcément celle où le bloc s'affichera (fenêtres popout). Pour la même raison, le rendu ne mesure
 * rien, ne prend pas le focus et ne lit pas le DOM monté (`isConnected`, `closest`, `getBoundingClientRect`…).
 */

function creer<K extends keyof HTMLElementTagNameMap>(
	doc: Document,
	balise: K,
	classes: readonly string[] = [],
	texte?: string,
): HTMLElementTagNameMap[K] {
	const el = doc.createElement(balise);
	if (classes.length > 0) el.classList.add(...classes);
	if (texte !== undefined) el.textContent = texte;
	return el;
}

/** Bloc d'erreur : le message vient de `ErreurBloc` et peut citer du YAML, donc `textContent` seul. */
export function creerElementErreur(erreur: ErreurBloc, doc: Document): HTMLElement {
	const el = creer(doc, "div", ["nf-erreur"], erreur.message);
	if (erreur.details !== undefined) el.title = erreur.details;
	return el;
}

// ───────────────────────── Lecture du coffre ─────────────────────────

/** Frontmatter de la note qui contient le bloc ; `undefined` si introuvable ou illisible (jamais d'exception). */
function lireFrontmatter(ctx: ContexteRendu): Frontmatter | undefined {
	try {
		const fichier = ctx.app.vault.getFileByPath(ctx.sourcePath);
		if (!fichier) return undefined;
		return ctx.app.metadataCache.getFileCache(fichier)?.frontmatter ?? undefined;
	} catch {
		return undefined;
	}
}

function proprieteFrontmatter(frontmatter: Frontmatter | undefined, nom: string): unknown {
	if (frontmatter === undefined || !Object.hasOwn(frontmatter, nom)) return undefined;
	return frontmatter[nom];
}

/** Nombre fini d'une propriété (nombre, ou texte numérique ; « 40% » si `pourcentage`) ; `null` sinon. */
function nombrePropriete(frontmatter: Frontmatter | undefined, nom: string, pourcentage = false): number | null {
	return nombreDepuisValeur(proprieteFrontmatter(frontmatter, nom), { pourcentage });
}

// ───────────────────────── Images ─────────────────────────

/**
 * Texte d'une valeur de propriété. Un wikilink YAML non guillemeté (`banner: [[img.png]]`)
 * arrive comme une liste imbriquée `[["img.png"]]` : on en prend la première chaîne.
 */
function texteDePropriete(valeur: unknown): string | null {
	if (typeof valeur === "string") return valeur;
	if (Array.isArray(valeur)) {
		for (const element of valeur) {
			const texte = texteDePropriete(element);
			if (texte !== null) return texte;
		}
	}
	return null;
}

/**
 * Référence nettoyée d'une valeur d'image : `[[cible|alias]]` et `![[cible]]` → `cible` ;
 * URL http(s) et chemins tels quels. `null` si vide ou dangereuse (tout schéma autre que
 * http/https : javascript:, data:, file:, vbscript:… ; ou URL relative au protocole `//hôte`).
 *
 * Le schéma est lu après retrait des espaces et caractères de contrôle, que les navigateurs
 * ignorent (`java\\tscript:`). Un chemin qui ressemble à un schéma (« Titre: suite.png »,
 * sans dossier) est refusé par prudence ; une lettre de lecteur (`C:\\`) reste un chemin.
 */
function referenceImage(brute: unknown): string | null {
	const texte = texteDePropriete(brute);
	if (texte === null) return null;
	let reference = texte.trim();
	if (reference.startsWith("!")) reference = reference.slice(1);
	if (reference.startsWith("[[") && reference.endsWith("]]")) {
		reference = reference.slice(2, -2).split("|")[0] ?? "";
	}
	reference = reference.trim();
	if (reference === "") return null;

	// eslint-disable-next-line no-control-regex
	const normalisee = reference.replace(/[\u0000-\u0020\u007f-\u009f]/g, "").toLowerCase();
	if (normalisee.startsWith("//")) return null;
	const schema = /^([a-z][a-z0-9+.-]*):/.exec(normalisee)?.[1];
	if (schema !== undefined && schema.length > 1 && schema !== "http" && schema !== "https") return null;
	return reference;
}

/**
 * Choisit la référence d'image d'une carte (fonction pure, sans accès au coffre).
 *
 * Priorité : l'`image` propre de la carte, puis le frontmatter de la note : `banner` → `cover` →
 * `image`. Une valeur vide, non textuelle ou dangereuse est sautée au profit de la suivante.
 * Renvoie une référence (URL http(s), chemin ou cible de wikilink) à passer à {@link urlImage}, ou `null`.
 * Les bannières de note restent l'affaire de Pixel Banner : on ne fait que les réutiliser ici.
 */
export function resoudreImage(imageConfig: string | undefined, frontmatter: Frontmatter | undefined): string | null {
	const propre = referenceImage(imageConfig);
	if (propre !== null) return propre;
	for (const nom of PROPRIETES_IMAGE) {
		const reference = referenceImage(proprieteFrontmatter(frontmatter, nom));
		if (reference !== null) return reference;
	}
	return null;
}

/** URL affichable d'une référence d'image : http(s) telle quelle, sinon fichier du coffre → URL de ressource. */
export function urlImage(reference: string, ctx: ContexteRendu): string | null {
	if (/^https?:/i.test(reference)) return reference;
	try {
		const fichier: TFile | null = ctx.app.metadataCache.getFirstLinkpathDest(reference, ctx.sourcePath);
		return fichier ? ctx.app.vault.getResourcePath(fichier) : null;
	} catch {
		return null;
	}
}

// ───────────────────────── Blocs ─────────────────────────

/**
 * Un clic exécute les actions du bouton dans l'ordre, une à la fois ({@link executerActions}) ;
 * une action en échec est signalée par une notice et n'empêche pas les suivantes.
 * Anti-double-clic : le bouton est désactivé pendant l'exécution, puis réactivé quoi qu'il arrive.
 */
export function accrocherActionsBouton(
	bouton: HTMLButtonElement,
	actions: readonly ActionBouton[],
	ctx: ContexteRendu,
): void {
	bouton.addEventListener("click", (evenement) => {
		// Dans un callout, Obsidian bascule en source au clic sauf si l'événement est déjà traité.
		evenement.preventDefault();
		if (bouton.disabled) return;
		bouton.disabled = true;
		bouton.setAttribute("aria-busy", "true");
		// `executerActions` ne rejette jamais ; `finally` garantit malgré tout la réactivation.
		void executerActions(actions, ctx.app, ctx.sourcePath)
			.finally(() => {
				bouton.disabled = false;
				bouton.removeAttribute("aria-busy");
			})
			// Jamais de promesse rejetée non gérée, même si une évolution de `executerActions` venait à lever.
			.catch(() => {});
	});
}

function rendreBouton(config: Extract<BlocConfig, { type: "button" }>, ctx: ContexteRendu, doc: Document): HTMLElement {
	const racine = creer(doc, "div", ["nf-button"]);
	const bouton = creer(doc, "button", ["nf-button__bouton"], config.label);
	bouton.type = "button";
	racine.append(bouton);
	accrocherActionsBouton(bouton, config.actions, ctx);
	return racine;
}

function rendreCarte(config: Extract<BlocConfig, { type: "card" }>, ctx: ContexteRendu, doc: Document): HTMLElement {
	const racine = creer(doc, "div", ["nf-card"]);
	// Le frontmatter n'est lu que si la carte n'a pas d'image propre utilisable.
	const reference = resoudreImage(config.image, referenceImage(config.image) === null ? lireFrontmatter(ctx) : undefined);
	const url = reference === null ? null : urlImage(reference, ctx);
	if (url !== null) {
		const image = creer(doc, "img", ["nf-card__image"]);
		// Une image distante ne doit pas apprendre quelle note de l'utilisateur l'affiche.
		// Posé avant `src` : le chargement démarre dès que `src` est défini.
		if (/^https?:/i.test(url)) image.setAttribute("referrerpolicy", "no-referrer");
		image.src = url;
		image.alt = config.titre ?? "";
		image.loading = "lazy";
		racine.append(image);
	}
	if (config.titre !== undefined) racine.append(creer(doc, "div", ["nf-card__titre"], config.titre));
	return racine;
}

/** Nom de classe sûr pour une couleur venue du YAML : minuscules ASCII et tirets, sinon aucune classe. */
function classeCouleur(couleur: string | undefined): string | null {
	const nom = couleur?.trim().toLowerCase();
	return nom !== undefined && /^[a-z][a-z0-9-]*$/.test(nom) ? `nf-label--${nom}` : null;
}

function rendreEtiquette(config: Extract<BlocConfig, { type: "label" }>, doc: Document): HTMLElement {
	const couleur = classeCouleur(config.couleur);
	return creer(doc, "span", couleur === null ? ["nf-label"] : ["nf-label", couleur], config.texte);
}

/**
 * Rendu initial, **synchrone**, à partir du cache de métadonnées d'Obsidian. Si le cache n'est pas
 * encore prêt, le bloc s'affiche à l'état vide ; la liaison aux données ({@link brancherDonnees})
 * relit alors la note et complète l'affichage.
 */
function rendreProgression(config: Extract<BlocConfig, { type: "progress" }>, ctx: ContexteRendu, doc: Document): HTMLElement {
	const racine = creer(doc, "div", ["nf-progress"]);
	const piste = creer(doc, "div", ["nf-progress__piste"]);
	piste.setAttribute("role", "progressbar");
	piste.setAttribute("aria-label", t("bloc.progress.libelle", { propriete: config.propriete }));
	piste.setAttribute("aria-valuemin", "0");
	piste.setAttribute("aria-valuemax", "100");
	piste.append(creer(doc, "div", ["nf-progress__remplissage"]));
	racine.append(piste, creer(doc, "span", ["nf-progress__valeur"]));
	majProgression(racine, nombrePropriete(lireFrontmatter(ctx), config.propriete, true));
	return racine;
}

function rendreEvaluation(config: Extract<BlocConfig, { type: "rating" }>, ctx: ContexteRendu, doc: Document): HTMLElement {
	const racine = creer(doc, "div", ["nf-rating"]);
	racine.setAttribute("role", "img");
	for (let rang = 1; rang <= config.max; rang++) {
		const etoile = creer(doc, "span", ["nf-rating__etoile"]);
		etoile.setAttribute("aria-hidden", "true");
		racine.append(etoile);
	}
	majEvaluation(racine, nombrePropriete(lireFrontmatter(ctx), config.propriete), config.max);
	return racine;
}

// ───────────────────────── Table des matières ─────────────────────────

/**
 * Titres de la note qui contient le bloc, depuis le cache d'Obsidian, mappés fidèlement
 * (`HeadingCache.level` → `niveau`, `HeadingCache.heading` → `texte`). Liste vide (jamais
 * d'exception) si la note est introuvable, le cache absent ou le cache lève.
 */
function lireTitres(ctx: ContexteRendu): TitreNote[] {
	try {
		const fichier = ctx.app.vault.getFileByPath(ctx.sourcePath);
		const headings = fichier ? ctx.app.metadataCache.getFileCache(fichier)?.headings ?? [] : [];
		return headings.map((heading) => ({ niveau: heading.level, texte: heading.heading }));
	} catch {
		return [];
	}
}

/**
 * Un clic sur une entrée ouvre le titre par l'API d'Obsidian (`workspace.openLinkText("#Titre",
 * cheminDeLaNote)`) : la résolution du sous-chemin est la sienne — **première occurrence** d'un
 * titre dupliqué, défilement sans recharger la note, même pour un titre contenant « | » ou
 * « [[…]] » (un lien `[[#…]]` écrit en Markdown serait avalé par la syntaxe). L'ancre `href="#…"`
 * reste posée pour la sémantique et les lecteurs d'écran ; le clic natif est intercepté, et
 * `preventDefault` empêche aussi un callout de basculer en source (même garde que les boutons).
 */
function accrocherLienToc(lien: HTMLAnchorElement, cible: string, ctx: ContexteRendu): void {
	lien.addEventListener("click", (evenement) => {
		evenement.preventDefault();
		void ctx.app.workspace.openLinkText(`#${cible}`, ctx.sourcePath).catch(() => {});
	});
}

/**
 * Rendu initial, **synchrone**, depuis le cache de titres d'Obsidian. v1 : le bloc se rend à
 * l'affichage (et à chaque re-rendu du bloc lui-même, quand son propre texte change) — il ne se
 * re-rend pas quand les titres **ailleurs** dans la note changent : Obsidian re-rend une section
 * d'un document seulement quand elle-même change, et la table des matières n'écoute pas la note
 * entière (limite assumée de Notion Flow v1).
 */
function rendreTableMatieres(config: Extract<BlocConfig, { type: "toc" }>, ctx: ContexteRendu, doc: Document): HTMLElement {
	const nav = creer(doc, "nav", ["nf-toc"]);
	nav.setAttribute("aria-label", t("bloc.toc.libelle"));
	const entrees = construireToc(lireTitres(ctx), config);
	if (entrees.length === 0) {
		nav.append(creer(doc, "p", ["nf-toc__vide"], t("bloc.toc.vide")));
		return nav;
	}
	const liste = creer(doc, "ul", ["nf-toc__liste"]);
	for (const entree of entrees) {
		const entreeEl = creer(doc, "li", ["nf-toc__entree"]);
		// L'indentation est une variable CSS posée par entrée : styles.css ne connaît qu'un niveau.
		entreeEl.style.setProperty("--nf-toc-niveau", String(entree.niveau));
		if (entree.numero !== undefined) entreeEl.append(creer(doc, "span", ["nf-toc__numero"], entree.numero));
		const lien = creer(doc, "a", ["nf-toc__lien"], entree.texte) as HTMLAnchorElement;
		lien.href = `#${entree.cible}`;
		accrocherLienToc(lien, entree.cible, ctx);
		entreeEl.append(lien);
		liste.append(entreeEl);
	}
	nav.append(liste);
	return nav;
}

/**
 * Élément d'un bloc stylé déjà validé. Ne lève jamais : un problème imprévu devient un bloc d'erreur.
 * `type` est le langage du fence ; il doit correspondre à `config.type`. `doc` est le document dans
 * lequel créer les éléments : `el.ownerDocument` du conteneur pour {@link rendreBloc}.
 */
export function creerElementBloc(type: TypeBloc, config: BlocConfig, ctx: ContexteRendu, doc: Document): HTMLElement {
	try {
		if (config.type !== type) return creerElementErreur({ message: t("bloc.erreur.inattendue", { type }) }, doc);
		switch (config.type) {
			case "button":
				return rendreBouton(config, ctx, doc);
			case "card":
				return rendreCarte(config, ctx, doc);
			case "label":
				return rendreEtiquette(config, doc);
			case "progress":
				return rendreProgression(config, ctx, doc);
			case "rating":
				return rendreEvaluation(config, ctx, doc);
			case "toc":
				return rendreTableMatieres(config, ctx, doc);
		}
	} catch {
		return creerElementErreur({ message: t("bloc.erreur.inattendue", { type }) }, doc);
	}
}

/**
 * Du texte d'un fence à l'élément affiché : lit, valide, rend. Remplace le contenu de `el`.
 * Ne lève jamais (appelé par Obsidian dans le rendu d'une note).
 *
 * Avec `cycle` (le composant dont la durée de vie est celle du bloc : un `MarkdownRenderChild` en
 * lecture), les blocs liés au frontmatter (progress, rating) sont branchés sur leurs données :
 * rafraîchissement quand la propriété change, écriture au clic. Sans `cycle`, le rendu reste
 * statique (lu une fois). Le live preview (tâche 6) fournit son propre `cycle`.
 */
export function rendreBloc(
	type: TypeBloc,
	source: string,
	el: HTMLElement,
	ctx: ContexteRendu,
	cycle?: Component,
): void {
	const doc = el.ownerDocument;
	let rendu: HTMLElement;
	let config: BlocConfig | undefined;
	try {
		const analyse = parseBloc(type, source);
		rendu = analyse.ok ? creerElementBloc(type, analyse.valeur, ctx, doc) : creerElementErreur(analyse.erreur, doc);
		if (analyse.ok) config = analyse.valeur;
	} catch {
		rendu = creerElementErreur({ message: t("bloc.erreur.inattendue", { type }) }, doc);
	}
	el.replaceChildren(rendu);
	if (config === undefined || cycle === undefined) return;
	try {
		brancherDonnees(rendu, type, config, ctx, cycle);
	} catch {
		// Le bloc reste affiché tel que rendu (lecture seule) : la liaison est un confort, pas une condition.
	}
}
