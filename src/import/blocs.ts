/**
 * Conversion du corps d'une page Notion (blocs → Markdown Obsidian).
 *
 * Référence : table de correspondance de docs/audits/inventaire-blocs-notion.md.
 * Les blocs courants sont convertis fidèlement ; un bloc sans équivalent devient un
 * appelant visible (`> [!warning] …`) qui nomme son type — jamais du silence. Les
 * pertes globales (couleurs de blocs, URL signées, etc.) sont documentées par le
 * rapport d'import. Fonctions pures, testées sans Obsidian.
 */

/** Un bloc Notion ramené en arbre : le type, les données du bloc, ses enfants. */
export interface BlocArbre {
	type: string;
	bloc: Record<string, unknown>;
	enfants: BlocArbre[];
	/** L'id du bloc (utile pour résoudre une base inline, dont l'id est celui du bloc). */
	id?: string;
}

/** Résolveurs branchés par l'importeur : un identifiant → sa cible importée (ou rien). */
export interface OptionsBlocs {
	lienPage?: (idPage: string) => string | null;
	lienBase?: (idBase: string) => string | null;
}

/** Les types de blocs qui forment des listes : items consécutifs sans ligne vide entre eux. */
const TYPES_LISTE = new Set(["bulleted_list_item", "numbered_list_item", "to_do", "toggle"]);

/** Les annotations d'un segment (à son niveau, ou imbriquées sous `text` comme dans l'API). */
function annotationsDe(segment: Record<string, unknown>): Record<string, unknown> {
	const directes = segment.annotations;
	if (typeof directes === "object" && directes !== null) return directes as Record<string, unknown>;
	const texte = segment.text;
	if (typeof texte === "object" && texte !== null) {
		const imbriquees = (texte as Record<string, unknown>).annotations;
		if (typeof imbriquees === "object" && imbriquees !== null) return imbriquees as Record<string, unknown>;
	}
	return {};
}

/** Le lien d'un segment (au niveau du segment, ou sous `text`). */
function hrefDe(segment: Record<string, unknown>): string | undefined {
	const direct = segment.href;
	if (typeof direct === "string") return direct;
	const texte = segment.text;
	if (typeof texte === "object" && texte !== null) {
		const imbrique = (texte as Record<string, unknown>).href;
		if (typeof imbrique === "string") return imbrique;
	}
	return undefined;
}

/**
 * Le Markdown d'un tableau de rich text : gras, italique, barré, code et liens sont
 * portés en Markdown ; les mentions de page suivent le registre des notes importées
 * (un texte « @… » sinon), les mentions d'utilisateur et de date restent du texte.
 */
export function richTextVersMarkdown(valeur: unknown, options: OptionsBlocs = {}): string {
	if (!Array.isArray(valeur)) return "";
	let sortie = "";
	const pousser = (texte: string): void => {
		// Deux segments annotés qui se collent (« **a***b* ») seraient illisibles : un espace
		// les sépare quand le précédent se termine par un marqueur et que le suivant commence par un.
		if (sortie.length > 0 && /[*`~]$/.test(sortie) && /^[*`~[]/.test(texte)) sortie += " ";
		sortie += texte;
	};
	for (const brut of valeur) {
		if (brut === null || typeof brut !== "object") continue;
		const segment = brut as Record<string, unknown>;

		if (segment.type === "equation") {
			const expression = (segment.equation as Record<string, unknown> | undefined)?.expression;
			pousser(`$${typeof expression === "string" ? expression : String(segment.plain_text ?? "")}$`);
			continue;
		}
		if (segment.type === "mention") {
			const mention = segment.mention as Record<string, unknown> | undefined;
			const page = mention?.page as Record<string, unknown> | undefined;
			if (mention?.type === "page" && typeof page?.id === "string") {
				const lien = options.lienPage?.(page.id);
				const texte = String(segment.plain_text ?? "");
				pousser(typeof lien === "string" && lien.length > 0 ? lien : texte.startsWith("@") ? texte : `@${texte}`);
			} else {
				pousser(String(segment.plain_text ?? ""));
			}
			continue;
		}

		let texte = String(segment.plain_text ?? "");
		if (texte.length === 0) continue;
		const a = annotationsDe(segment);
		if (a.code === true) texte = `\`${texte}\``;
		if (a.strikethrough === true) texte = `~~${texte}~~`;
		if (a.italic === true) texte = `*${texte}*`;
		if (a.bold === true) texte = `**${texte}**`;
		const href = hrefDe(segment);
		if (href !== undefined && href.length > 0) texte = `[${texte}](${href})`;
		pousser(texte);
	}
	return sortie;
}

/** Le texte brut d'un rich text, sans mise en forme (le contenu d'un bloc de code). */
function texteBrut(valeur: unknown): string {
	if (!Array.isArray(valeur)) return "";
	return valeur
		.map((segment) => (typeof segment === "object" && segment !== null ? String((segment as Record<string, unknown>).plain_text ?? "") : ""))
		.join("");
}

/** L'URL d'un média Notion (`{ type: "external"|"file", external|file: { url } }`). */
function urlMedia(source: unknown): string {
	if (typeof source !== "object" || source === null) return "";
	const s = source as Record<string, unknown>;
	const externe = s.external as Record<string, unknown> | undefined;
	const fichier = s.file as Record<string, unknown> | undefined;
	const url = externe?.url ?? fichier?.url;
	return typeof url === "string" ? url : "";
}

/** Préfixe chaque ligne d'un texte multi-lignes (l'indentation des sous-listes). */
function prefixer(texte: string, prefixe: string): string {
	if (texte.length === 0) return "";
	return texte
		.split("\n")
		.map((ligne) => prefixe + ligne)
		.join("\n");
}

/** Rend un bloc en texte Markdown (multi-lignes) ; `numero` ne sert qu'aux listes numérotées. */
function rendreBloc(arbre: BlocArbre, options: OptionsBlocs, numero: number): string {
	const { type, bloc, enfants } = arbre;
	const texte = richTextVersMarkdown(bloc.rich_text, options);
	const enfantsRendus = enfants.length > 0 ? blocsVersMarkdown(enfants, options) : "";
	const avecEnfantsIndentes = (premiere: string, indent: number): string =>
		enfantsRendus.length > 0 ? `${premiere}\n${prefixer(enfantsRendus, " ".repeat(indent))}` : premiere;

	switch (type) {
		case "paragraph":
			return texte.length > 0 ? (enfantsRendus.length > 0 ? `${texte}\n\n${enfantsRendus}` : texte) : enfantsRendus;

		case "heading_1":
		case "heading_2":
		case "heading_3": {
			const niveau = type === "heading_1" ? 1 : type === "heading_2" ? 2 : 3;
			const titre = `${"#".repeat(niveau)} ${texte}`;
			return enfantsRendus.length > 0 ? `${titre}\n\n${enfantsRendus}` : titre;
		}

		case "bulleted_list_item":
			return avecEnfantsIndentes(`- ${texte}`, 2);
		case "numbered_list_item":
			return avecEnfantsIndentes(`${numero}. ${texte}`, 3);
		case "to_do":
			return `${bloc.checked === true ? "- [x] " : "- [ ] "}${texte}`;
		case "toggle":
			return avecEnfantsIndentes(`- ${texte}`, 2);

		case "quote": {
			const parties = [texte, enfantsRendus].filter((partie) => partie.length > 0);
			return parties.length > 0 ? prefixer(parties.join("\n"), "> ") : "";
		}
		case "callout": {
			const emoji = (bloc.icon as Record<string, unknown> | undefined)?.emoji;
			const lignes = [`> [!note]${typeof emoji === "string" && emoji.length > 0 ? ` ${emoji}` : ""}`];
			if (texte.length > 0) lignes.push(`> ${texte}`);
			if (enfantsRendus.length > 0) lignes.push(prefixer(enfantsRendus, "> "));
			return lignes.join("\n");
		}

		case "code": {
			const langage = typeof bloc.language === "string" && bloc.language !== "plain text" ? bloc.language : "";
			return `\`\`\`${langage}\n${texteBrut(bloc.rich_text)}\n\`\`\``;
		}
		case "divider":
			return "---";
		case "equation":
			return `$$\n${typeof bloc.expression === "string" ? bloc.expression : ""}\n$$`;
		case "table_of_contents":
			return "```toc\n```";

		case "image": {
			const url = urlMedia(bloc.image);
			const legende = texteBrut(bloc.caption);
			// Une image externe est intégrée ; une image hébergée par Notion (URL signée qui
			// expire) reste un lien simple — le rapport d'import le signale globalement.
			const source = bloc.image as Record<string, unknown> | undefined;
			const embed = legende.length > 0 || (source !== null && typeof source === "object" && source.type === "external");
			return `${embed ? "!" : ""}[${legende}](${url})`;
		}
		case "video":
		case "file":
		case "pdf": {
			const url = urlMedia(bloc[type]);
			const legende = texteBrut(bloc.caption) || (type === "pdf" ? "doc.pdf" : type === "video" ? "vidéo" : "fichier");
			return `[${legende}](${url})`;
		}
		case "bookmark": {
			const url = typeof (bloc.bookmark as Record<string, unknown> | undefined)?.url === "string" ? ((bloc.bookmark as Record<string, unknown>).url as string) : "";
			const legende = texteBrut(bloc.caption) || url;
			return `[${legende}](${url})`;
		}
		case "embed":
		case "link_preview": {
			const url = typeof (bloc[type] as Record<string, unknown> | undefined)?.url === "string" ? ((bloc[type] as Record<string, unknown>).url as string) : "";
			const legende = texteBrut(bloc.caption) || url;
			return `[${legende}](${url})`;
		}

		case "link_to_page": {
			const cible = (bloc.link_to_page ?? {}) as Record<string, unknown>;
			if (cible.type === "page_id" && typeof cible.page_id === "string") {
				const lien = options.lienPage?.(cible.page_id);
				return lien !== undefined && lien !== null && lien.length > 0
					? lien
					: `> [!warning] page « ${cible.page_id} » non importée (hors périmètre ou non partagée avec la connexion)`;
			}
			if (cible.type === "database_id" && typeof cible.database_id === "string") {
				const lien = options.lienBase?.(cible.database_id);
				return lien !== undefined && lien !== null && lien.length > 0
					? lien
					: `> [!warning] base « ${cible.database_id} » non importée`;
			}
			return "> [!warning] lien interne illisible, non importé";
		}
		case "child_page": {
			const titre = (bloc.child_page as Record<string, unknown> | undefined)?.title;
			return `[[${typeof titre === "string" && titre.length > 0 ? titre : "page"}]]`;
		}
		case "child_database": {
			const titre = (bloc.child_database as Record<string, unknown> | undefined)?.title;
			const nom = typeof titre === "string" && titre.length > 0 ? titre : "base";
			const cle = typeof bloc.id === "string" ? bloc.id : nom;
			const lien = options.lienBase?.(cle);
			if (lien !== undefined && lien !== null && lien.length > 0) return lien;
			return `> [!warning] base « ${nom} » non importée (lancez son import depuis la liste des bases pour créer le fichier .base)`;
		}

		case "table": {
			const lignes = arbre.enfants
				.filter((enfant) => enfant.type === "table_row")
				.map((enfant) =>
					`| ${(Array.isArray(enfant.bloc.cells) ? enfant.bloc.cells : [])
						.map((cellule) => richTextVersMarkdown(cellule, options).replace(/\n/g, " "))
						.join(" | ")} |`,
				);
			if (lignes.length === 0) return "";
			const sortie = [lignes[0]!];
			if (bloc.has_column_header === true) {
				const premiereRangee = arbre.enfants.find((enfant) => enfant.type === "table_row");
				const largeur = Array.isArray(premiereRangee?.bloc.cells) ? premiereRangee.bloc.cells.length : 1;
				sortie.push(`| ${Array.from({ length: largeur }, () => "---").join(" | ")} |`);
				sortie.push(...lignes.slice(1));
			} else {
				sortie.push(...lignes.slice(1));
			}
			return sortie.join("\n");
		}

		case "synced_block": {
			if (bloc.synced_from !== null && bloc.synced_from !== undefined) {
				return "> [!warning] bloc synchronisé non importé (source non partagée avec la connexion, contenu inaccessible)";
			}
			return enfantsRendus;
		}
		case "column_list":
		case "column":
			return enfantsRendus;

		case "breadcrumb":
		case "template":
			return "";

		default:
			return `> [!warning] bloc Notion « ${type} » non converti`;
	}
}

/**
 * Le Markdown du corps d'une page : les blocs sont séparés d'une ligne vide ; les items
 * de liste consécutifs forment une seule liste (le Markdown ne pardonne pas la ligne
 * vide entre deux items), et une liste numérotée compte ses items puis recommence à 1
 * dans ses sous-niveaux.
 */
export function blocsVersMarkdown(blocs: readonly BlocArbre[], options: OptionsBlocs = {}): string {
	const morceaux: string[] = [];
	let listeEnCours: string[] = [];
	let compteurNumerote = 0;

	const cloreListe = (): void => {
		if (listeEnCours.length > 0) morceaux.push(listeEnCours.join("\n"));
		listeEnCours = [];
		compteurNumerote = 0;
	};

	for (const arbre of blocs) {
		if (TYPES_LISTE.has(arbre.type)) {
			if (arbre.type === "numbered_list_item") compteurNumerote += 1;
			else compteurNumerote = 0;
			const numero = arbre.type === "numbered_list_item" ? compteurNumerote : 0;
			const rendu = rendreBloc(arbre, options, numero);
			if (rendu.length > 0) listeEnCours.push(rendu);
			continue;
		}
		cloreListe();
		const rendu = rendreBloc(arbre, options, 0);
		if (rendu.length > 0) morceaux.push(rendu);
	}
	cloreListe();

	return morceaux.join("\n\n");
}
