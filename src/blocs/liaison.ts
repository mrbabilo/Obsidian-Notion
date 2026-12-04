import { Notice, type Component, type TFile } from "obsidian";
import { t } from "../i18n";
import { majEvaluation, majProgression } from "./affichage-donnees";
import {
	avertirUneFois,
	ecrireProprieteNombre,
	effacerAvertissement,
	estNoteMarkdown,
	lireNombreEnCache,
	lireProprieteNombre,
} from "./donnees";
import type { BlocConfig, ContexteRendu, TypeBloc } from "./types";

/*
 * Liaison d'un bloc rendu à la propriété du frontmatter qu'il montre (progress, rating).
 *
 * `creerElementBloc` reste pur : il rend l'état qu'il lit dans le cache d'Obsidian. Ici, une
 * couche à part, appelée une fois par rendu, qui :
 *   1. complète l'affichage si le cache n'était pas prêt (relecture de la note) ;
 *   2. rafraîchit le bloc quand la propriété change ailleurs (panneau Propriétés, Bases, éditeur) ;
 *   3. pour une évaluation, écrit la propriété au clic ou au clavier (affichage optimiste,
 *      retour à l'ancienne valeur si l'écriture échoue).
 *
 * Le `cycle` est le composant dont la durée de vie est celle du bloc : un `MarkdownRenderChild`
 * en lecture, un composant propre au widget en live preview (tâche 6). À son déchargement,
 * l'écouteur `changed` est retiré et plus aucun affichage n'est touché.
 *
 * Aucune fonction d'ici ne lève : un échec devient une `Notice` et le bloc reste en lecture seule.
 *
 * Accessibilité de l'évaluation : les étoiles forment un `radiogroup` de `radio` (une seule valeur
 * choisie parmi n, avec « aucune »), un seul point d'entrée au clavier (tabindex itinérant), les
 * flèches déplacent le focus, Entrée ou Espace activent l'étoile focalisée. Les flèches ne
 * **choisissent** pas : chaque choix écrit dans la note, on ne veut pas une écriture par touche.
 */

/** Étoile 1..max → note écrite : re-cliquer sur la note actuelle la remet à 0 (comme dans Notion). */
export function noteApresClic(rang: number, actuelle: number | null): number {
	return rang === actuelle ? 0 : rang;
}

/**
 * Branche le bloc `el` (rendu par `creerElementBloc`) sur sa propriété. Sans effet pour les autres
 * types de blocs et pour un élément qui n'est pas le rendu attendu (ex. bloc d'erreur).
 */
export function brancherDonnees(
	el: HTMLElement,
	type: TypeBloc,
	config: BlocConfig,
	ctx: ContexteRendu,
	cycle: Component,
): void {
	try {
		if (config.type !== type) return;
		if (config.type === "progress" && el.classList.contains("nf-progress")) {
			brancher(el, ctx, cycle, config.propriete, true, (valeur) => majProgression(el, valeur));
		} else if (config.type === "rating" && el.classList.contains("nf-rating")) {
			brancherEvaluation(el, config.propriete, config.max, ctx, cycle);
		}
	} catch {
		new Notice(t("bloc.erreur.inattendue", { type }));
	}
}

/**
 * Fichier de la note du bloc, ou `null` (bloc laissé en lecture seule : ni écouteur, ni écriture)
 * si la note est introuvable (renommée, supprimée, chemin vide) ou n'est pas une note Markdown
 * (carte de canvas : `processFrontMatter` y corromprait du JSON). Une notice par panne et par
 * chemin, pas une par bloc ni par rendu.
 */
function fichierDuBloc(ctx: ContexteRendu): TFile | null {
	const chemin = ctx.sourcePath;
	let fichier: TFile | null = null;
	try {
		fichier = ctx.app.vault.getFileByPath(chemin);
	} catch {
		fichier = null;
	}
	if (fichier === null) {
		// Chemin vide (aperçu, rendu hors d'une note) : pas de « note «  » introuvable ».
		const message =
			chemin === "" ? t("donnees.fichierIntrouvableSansChemin") : t("donnees.fichierIntrouvable", { note: chemin });
		avertirUneFois(`introuvable:${chemin}`, message);
		return null;
	}
	effacerAvertissement(`introuvable:${chemin}`);
	if (!estNoteMarkdown(fichier)) {
		avertirUneFois(`non-md:${chemin}`, t("donnees.noteNonMarkdown", { note: chemin }));
		return null;
	}
	effacerAvertissement(`non-md:${chemin}`);
	return fichier;
}

interface Liaison {
	fichier: TFile;
	/** Relit la propriété et l'affiche (sauf si une écriture est en cours ou si le bloc est déchargé). */
	rafraichir: () => Promise<void>;
	/** Vrai tant que le bloc n'est pas déchargé. */
	vivant: () => boolean;
	/**
	 * `enEcriture` : une écriture est en cours, le rafraîchissement n'écrase pas l'affichage optimiste.
	 * `aRelire` : un `changed` (éventuellement externe) est arrivé pendant l'écriture ; à relire dès
	 * qu'elle se termine.
	 */
	etat: { enEcriture: boolean; aRelire: boolean };
}

/**
 * Socle commun : résolution du fichier, premier rafraîchissement, écoute de `changed`.
 * Renvoie `null` (bloc laissé en lecture seule) si la note est introuvable.
 */
function brancher(
	el: HTMLElement,
	ctx: ContexteRendu,
	cycle: Component,
	propriete: string,
	pourcentage: boolean,
	afficher: (valeur: number | null) => void,
): Liaison | null {
	const fichier = fichierDuBloc(ctx);
	if (fichier === null) return null;

	let vivant = true;
	const etat = { enEcriture: false, aRelire: false };
	let generation = 0;
	cycle.register(() => {
		vivant = false;
	});

	const rafraichir = async (): Promise<void> => {
		// Une lecture plus récente l'emporte sur une plus ancienne qui se termine après elle.
		const numero = ++generation;
		const valeur = await lireProprieteNombre(ctx.app, fichier, propriete, { pourcentage });
		if (!vivant || numero !== generation) return;
		// Pendant une écriture, l'affichage optimiste n'est pas écrasé.
		if (etat.enEcriture) return;
		afficher(valeur);
	};

	// L'identité du fichier survit à un renommage ; le chemin, lui, est relu au besoin.
	cycle.registerEvent(
		ctx.app.metadataCache.on("changed", (modifie: TFile) => {
			if (modifie !== fichier && modifie.path !== fichier.path) return;
			// Un `changed` pendant une écriture (modification externe, ou écho de la nôtre) n'est pas
			// affiché maintenant : on le relira à la fin de l'écriture. Le premier rafraîchissement
			// (lancé au rendu) n'est pas un `changed` : il ne déclenche pas de relecture.
			if (etat.enEcriture) etat.aRelire = true;
			void rafraichir().catch(() => {});
		}),
	);
	void rafraichir().catch(() => {});

	return {
		fichier,
		rafraichir,
		vivant: () => vivant,
		etat,
	};
}

function brancherEvaluation(el: HTMLElement, propriete: string, max: number, ctx: ContexteRendu, cycle: Component): void {
	// Valeur affichée (optimiste) et dernière valeur confirmée par une écriture réussie ou une lecture.
	let affichee: number | null = null;
	let confirmee: number | null = null;
	const afficher = (valeur: number | null): void => {
		affichee = valeur === null ? null : Math.min(max, Math.max(0, Math.round(valeur)));
		confirmee = affichee;
		majEvaluation(el, valeur, max);
	};
	const liaison = brancher(el, ctx, cycle, propriete, false, afficher);
	if (liaison === null) return;
	const { fichier, vivant, etat, rafraichir } = liaison;

	// Valeur déjà visible (cache d'Obsidian) : un clic avant la fin de la première relecture s'appuie dessus.
	const dansLeCache = lireNombreEnCache(ctx.app, fichier, propriete);
	if (dansLeCache !== null) {
		affichee = Math.min(max, Math.max(0, Math.round(dansLeCache)));
		confirmee = affichee;
	}
	const etoiles = [...el.querySelectorAll<HTMLElement>(".nf-rating__etoile")];

	// Bloc interactif.
	el.setAttribute("role", "radiogroup");
	el.setAttribute("aria-label", t("bloc.rating.groupe", { propriete }));
	el.classList.add("nf-rating--interactif");
	etoiles.forEach((etoile, index) => {
		const rang = index + 1;
		etoile.removeAttribute("aria-hidden");
		etoile.setAttribute("role", "radio");
		etoile.setAttribute("aria-label", t("bloc.rating.etoile", { n: rang, max }));
		etoile.addEventListener("click", (evenement) => {
			// Dans un callout, Obsidian bascule en source au clic sauf si l'événement est déjà traité.
			evenement.preventDefault();
			void choisir(rang);
		});
		etoile.addEventListener("keydown", (evenement) => {
			// Un raccourci d'Obsidian (Ctrl/Cmd/Alt + touche) doit rester disponible étoile focalisée.
			if (evenement.ctrlKey || evenement.metaKey || evenement.altKey) return;
			const cible = (): HTMLElement | undefined => {
				switch (evenement.key) {
					case "ArrowRight":
					case "ArrowUp":
						return etoiles[Math.min(etoiles.length - 1, index + 1)];
					case "ArrowLeft":
					case "ArrowDown":
						return etoiles[Math.max(0, index - 1)];
					case "Home":
						return etoiles[0];
					case "End":
						return etoiles[etoiles.length - 1];
					default:
						return undefined;
				}
			};
			if (evenement.key === "Enter" || evenement.key === " ") {
				evenement.preventDefault();
				// Obsidian a des raccourcis au niveau du document : une touche traitée ici ne les atteint pas.
				evenement.stopPropagation();
				void choisir(rang);
				return;
			}
			const suivante = cible();
			if (suivante === undefined) return;
			evenement.preventDefault();
			evenement.stopPropagation();
			// Le point d'entrée suit le focus (tabindex itinérant) jusqu'au prochain affichage.
			for (const autre of etoiles) autre.tabIndex = autre === suivante ? 0 : -1;
			suivante.focus();
		});
	});
	majEvaluation(el, affichee, max);

	let enAttente: number | null = null;

	/**
	 * Écrit la note choisie. Les écritures sont **sérialisées** : un second clic pendant une écriture
	 * remplace la valeur en attente (le dernier clic gagne). Sur échec, retour à la dernière valeur
	 * confirmée ; `ecrireProprieteNombre` a déjà montré la notice.
	 */
	async function choisir(rang: number): Promise<void> {
		if (!vivant()) return;
		const nouvelle = noteApresClic(rang, affichee);
		affichee = nouvelle;
		majEvaluation(el, nouvelle, max);
		if (etat.enEcriture) {
			enAttente = nouvelle;
			return;
		}
		etat.enEcriture = true;
		el.setAttribute("aria-busy", "true");
		let echec = false;
		try {
			let cible: number | null = nouvelle;
			while (cible !== null) {
				const reussi = await ecrireProprieteNombre(ctx.app, fichier, propriete, cible);
				if (reussi) {
					confirmee = cible;
					cible = enAttente;
					enAttente = null;
				} else {
					echec = true;
					enAttente = null;
					affichee = confirmee;
					if (vivant()) majEvaluation(el, confirmee, max);
					cible = null;
				}
			}
		} catch {
			// `ecrireProprieteNombre` ne rejette pas ; garde-fou : on revient à la valeur confirmée.
			echec = true;
			enAttente = null;
			affichee = confirmee;
			if (vivant()) majEvaluation(el, confirmee, max);
		} finally {
			etat.enEcriture = false;
			el.removeAttribute("aria-busy");
			// Relecture **seulement après un échec** : un `changed` reçu pendant l'écriture a été mis de
			// côté, et on revient à la dernière valeur confirmée, peut-être périmée. Après une écriture
			// réussie, `processFrontMatter` a lu le fichier frais et l'écho de la dernière écriture
			// arrive de toute façon (son `changed` déclenche son propre rafraîchissement) : relire ici
			// lirait un cache pas encore ré-indexé (écho d'une écriture précédente) et ferait clignoter
			// une valeur intermédiaire.
			const aRelire = etat.aRelire;
			etat.aRelire = false;
			if (echec && aRelire && vivant()) void rafraichir().catch(() => {});
		}
	}
}
