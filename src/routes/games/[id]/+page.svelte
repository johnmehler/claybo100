<script lang="ts">
	import { browser } from "$app/environment";
	import { page } from "$app/stores";
	import { goto } from "$app/navigation";
	import { getGameById, getCategoryByGameId, getPlayAnchorText } from "$lib/games";
	import { gameGuides } from "$lib/guides";
	import { gameSEO, gameHowTo, type HowToStep } from "$lib/seo";
	import Sidebar from "$lib/Sidebar.svelte";
	import ShareButton from "$lib/ShareButton.svelte";
	import { formatGameLinkShare } from "$lib/share";
	import { fade } from "svelte/transition";
	import type { Component } from "svelte";

	const id = $derived($page.params.id ?? "");
	const game = $derived(getGameById(id));
	const category = $derived(getCategoryByGameId(id));
	const relatedGames = $derived(
		category ? category.games.filter((g) => g.id !== id) : [],
	);
	const featuredGameIds = [
		"blockdude",
		"hanoi",
		"lemonadestand",
		"krypto",
		"lunarlander",
		"lasermaze",
	];
	const popularGames = $derived(
		featuredGameIds
			.filter((fid) => fid !== id && !relatedGames.some((r) => r.id === fid))
			.map((fid) => getGameById(fid))
			.filter((g): g is NonNullable<ReturnType<typeof getGameById>> => Boolean(g)),
	);

	let activeGameActions = $state({
		restart: null as (() => void) | null,
		newShuffle: null as (() => void) | null,
		help: null as (() => void) | null,
		share: null as (() => string) | null,
	});

	function registerActions(actions: {
		restart?: (() => void) | null;
		newShuffle?: (() => void) | null;
		help?: (() => void) | null;
		share?: (() => string) | null;
	}) {
		activeGameActions.restart = actions.restart || null;
		activeGameActions.newShuffle = actions.newShuffle || null;
		activeGameActions.help = actions.help || null;
		activeGameActions.share = actions.share || null;
	}

	function getPageShareText() {
		if (activeGameActions.share) {
			const custom = activeGameActions.share();
			if (custom) return custom;
		}
		if (game) return formatGameLinkShare(game);
		return `Play on onlinemath.games\n${canonical}`;
	}

	function onBack() {
		goto("/");
	}

	const gameLoaders: Record<string, () => Promise<{ default: Component<any> }>> = {
		"sliding-tiles": () => import("$lib/SlidingTiles.svelte"),
		pegboard: () => import("$lib/Pegboard.svelte"),
		hanoi: () => import("$lib/Hanoi.svelte"),
		shotsim: () => import("$lib/ShotSim.svelte"),
		nim: () => import("$lib/Nim.svelte"),
		"knights-tour": () => import("$lib/KnightsTour.svelte"),
		hex: () => import("$lib/Hex.svelte"),
		krypto: () => import("$lib/Krypto.svelte"),
		set: () => import("$lib/SetGame.svelte"),
		dotsandboxes: () => import("$lib/DotsAndBoxes.svelte"),
		vectorracing: () => import("$lib/VectorRacing.svelte"),
		tracksofgalileo: () => import("$lib/TracksOfGalileo.svelte"),
		lunarlander: () => import("$lib/LunarLander.svelte"),
		iceslider: () => import("$lib/IceSlider.svelte"),
		epidemicsim: () => import("$lib/EpidemicSim.svelte"),
		lasermaze: () => import("$lib/LaserMaze.svelte"),
		blockdude: () => import("$lib/BlockDude.svelte"),
		lemonadestand: () => import("$lib/LemonadeStand.svelte"),
		apexindustries: () => import("$lib/ApexIndustries.svelte"),
		arithmetic: () => import("$lib/MathDrill.svelte"),
		calculus: () => import("$lib/CalculusGame.svelte"),
		trig: () => import("$lib/TrigGame.svelte"),
		kakuro: () => import("$lib/Kakuro.svelte"),
		challenge24: () => import("$lib/Challenge24.svelte"),
		"addition-subtraction": () => import("$lib/MathDrill.svelte"),
		"multiplication-drills": () => import("$lib/MathDrill.svelte"),
		"division-drills": () => import("$lib/MathDrill.svelte"),
		"mixed-math-drills": () => import("$lib/MathDrill.svelte"),
	};

	const hasGame = $derived(Boolean(gameLoaders[id]));
	let LoadedGameComponent = $state<Component<any> | null>(null);

	$effect(() => {
		const loader = gameLoaders[id];
		if (!browser || !loader) {
			LoadedGameComponent = null;
			return;
		}
		let cancelled = false;
		LoadedGameComponent = null;
		loader().then((mod) => {
			if (!cancelled) {
				LoadedGameComponent = mod.default;
			}
		});
		return () => {
			cancelled = true;
		};
	});
	const guide = $derived(gameGuides[id] || "");
	const seo = $derived(gameSEO[id]);
	const canonical = $derived(`https://onlinemath.games/games/${id}`);
	const ogImage = $derived(`https://onlinemath.games/og/${id}.png`);
	const pageTitle = $derived(
		seo?.title ??
			(game
				? `${game.label} | onlinemath.games`
				: "Game Not Found | onlinemath.games"),
	);
	const pageDescription = $derived(
		seo?.description ??
			(game
				? `${game.description} Play ${game.label} online for free at onlinemath.games.`
				: ""),
	);
	const schema = $derived(
		game && seo
			? JSON.stringify({
					"@context": "https://schema.org",
					"@type": ["VideoGame", "WebApplication"],
					name: game.label,
					url: canonical,
					description: seo.description,
					genre: seo.genre,
					applicationCategory: "Game",
					operatingSystem: "Any (web browser)",
					browserRequirements: "Requires JavaScript. Requires HTML5.",
					gamePlatform: ["Web browser", "Mobile", "Desktop"],
					inLanguage: "en",
					isAccessibleForFree: true,
					keywords: seo.keywords.join(", "),
					publisher: {
						"@type": "Organization",
						name: "onlinemath.games",
						url: "https://onlinemath.games",
					},
					image: ogImage,
					offers: {
						"@type": "Offer",
						price: "0",
						priceCurrency: "USD",
					},
					...(game.updated ? { dateModified: game.updated } : {}),
				})
			: "",
	);
	const breadcrumbSchema = $derived(
		game
			? JSON.stringify({
					"@context": "https://schema.org",
					"@type": "BreadcrumbList",
					itemListElement: [
						{
							"@type": "ListItem",
							position: 1,
							name: "Online Math Games",
							item: "https://onlinemath.games/",
						},
						...(category
							? [
									{
										"@type": "ListItem",
										position: 2,
										name: category.name,
										item: `https://onlinemath.games/${category.slug}`,
									},
									{
										"@type": "ListItem",
										position: 3,
										name: game.label,
										item: canonical,
									},
								]
							: [
									{
										"@type": "ListItem",
										position: 2,
										name: game.label,
										item: canonical,
									},
								]),
					],
				})
			: "",
	);
	const howTo = $derived(gameHowTo[id]);
	const howToSchema = $derived(
		game && howTo
			? JSON.stringify({
					"@context": "https://schema.org",
					"@type": "HowTo",
					name: howTo.name,
					description: howTo.description,
					inLanguage: "en",
					totalTime: "PT5M",
					image: ogImage,
					step: howTo.steps.map((s: HowToStep, i: number) => ({
						"@type": "HowToStep",
						position: i + 1,
						name: s.name,
						text: s.text,
						url: `${canonical}#step-${i + 1}`,
					})),
				})
			: "",
	);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	{#if game}
		<meta name="description" content={pageDescription} />
		{#if seo?.keywords?.length}
			<meta name="keywords" content={seo.keywords.join(", ")} />
		{/if}
		<link rel="canonical" href={canonical} />
		<meta property="og:type" content="website" />
		<meta property="og:title" content={pageTitle} />
		<meta property="og:description" content={pageDescription} />
		<meta property="og:url" content={canonical} />
		<meta property="og:site_name" content="onlinemath.games" />
		<meta property="og:image" content={ogImage} />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:image" content={ogImage} />
		<meta name="twitter:title" content={pageTitle} />
		<meta name="twitter:description" content={pageDescription} />
		<meta name="twitter:image:alt" content={pageTitle} />
		{#if schema}
			{@html `<script type="application/ld+json">${schema}<\/script>`}
		{/if}
		{#if breadcrumbSchema}
			{@html `<script type="application/ld+json">${breadcrumbSchema}<\/script>`}
		{/if}
		{#if howToSchema}
			{@html `<script type="application/ld+json">${howToSchema}<\/script>`}
		{/if}
	{/if}
</svelte:head>

<main class="main-container in-game">
	<Sidebar {activeGameActions} currentGame={game ?? null} />

	{#if game}
		<div class="floating-share-wrap">
			<ShareButton
				getText={getPageShareText}
				title={pageTitle}
				gameId={game.id}
				variant="pill"
				label="Share"
				copiedLabel="Copied!"
				sharedLabel="Shared!"
			/>
		</div>
	{/if}

	<div class="view-content">
		{#if hasGame}
			<div
				id="game-viewport"
				class="game-mat"
				in:fade={{ duration: 300 }}
			>
				<div class="game-frame-adaptive">
					{#if browser && LoadedGameComponent}
						<LoadedGameComponent {registerActions} {onBack} gameId={id} />
					{/if}
				</div>
			</div>
			<header class="game-info-header">
				<nav class="breadcrumbs" aria-label="Breadcrumb">
					<a href="/">All Games</a>
					{#if category}
						<span aria-hidden="true">/</span>
						<a href="/{category.slug}">{category.name}</a>
					{/if}
					<span aria-hidden="true">/</span>
					<span aria-current="page">{game?.label}</span>
				</nav>
				<h1 class="game-title">{seo?.h1 ?? game?.label}</h1>
			</header>
			{#if seo?.about}
				<p class="game-about">{seo.about}</p>
			{/if}
			{#if guide}
				<article class="game-guide" aria-label="{game?.label} Guide">
					{@html guide}
				</article>
			{/if}
			{#if relatedGames.length > 0 && category}
				<section class="related-games" aria-label="More {category.name}">
					<h2>More {category.name}</h2>
					<div class="related-grid">
						{#each relatedGames as rel}
							<a href="/games/{rel.id}" class="related-card">
								<span class="related-name">{getPlayAnchorText(rel)}</span>
								<span class="related-desc">{rel.description}</span>
							</a>
						{/each}
					</div>
				</section>
			{/if}
			{#if popularGames.length > 0}
				<section class="related-games" aria-label="More Math Games">
					<h2>More Math Games</h2>
					<div class="related-grid">
						{#each popularGames as pop}
							<a href="/games/{pop.id}" class="related-card">
								<span class="related-name">{getPlayAnchorText(pop)}</span>
								<span class="related-desc">{pop.description}</span>
							</a>
						{/each}
					</div>
				</section>
			{/if}
			{#if game?.updated}
				<p class="updated-line">
					Last updated <time datetime={game.updated}
						>{new Date(game.updated).toLocaleDateString("en-US", {
							year: "numeric",
							month: "long",
							day: "numeric",
						})}</time
					>
				</p>
			{/if}
		{:else}
			<div class="error-view">
				<h1>Game not found</h1>
				<a href="/">Return to Menu</a>
			</div>
		{/if}
	</div>
</main>

<style>
	.main-container {
		width: 100%;
		min-height: calc(100vh - var(--byline-height, 28px));
		background: var(--bg-page);
		display: flex;
	}

	.main-container.in-game {
		flex-direction: row;
	}

	.floating-share-wrap {
		position: fixed;
		top: calc(var(--byline-height, 28px) + 12px);
		left: 60px;
		z-index: 900;
	}

	.view-content {
		flex: 1;
		min-width: 0;
		position: relative;
		display: flex;
		flex-direction: column;
	}

	.game-mat {
		flex: 1;
		min-height: calc(100vh - var(--byline-height, 28px));
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
		background: transparent;
		overflow: hidden;
	}

	.game-frame-adaptive {
		width: 96vmin;
		height: 96vmin;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 16px;
		box-shadow: var(--shadow-card);
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
		overflow-x: auto;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
		max-width: 98%;
		max-height: 98%;
	}

	.error-view {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 100%;
		padding: 48px 24px;
		color: var(--text-primary);
	}

	.error-view h1 {
		font-weight: 500;
		margin: 0;
	}

	.error-view a {
		color: var(--accent);
		margin-top: 16px;
		font-weight: 500;
	}

	.game-info-header {
		max-width: 720px;
		width: 100%;
		margin: 40px auto 0;
		padding: 0 24px;
	}

	.breadcrumbs {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: var(--text-muted);
		margin-bottom: 8px;
	}

	.breadcrumbs a {
		color: var(--accent);
		text-decoration: none;
		font-weight: 500;
	}

	.breadcrumbs a:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.game-title {
		font-size: clamp(24px, 3vw, 32px);
		font-weight: 500;
		color: var(--text-primary);
		margin: 0;
		letter-spacing: -0.02em;
		line-height: 1.15;
	}

	.game-about {
		max-width: 720px;
		width: 100%;
		margin: 16px auto 0;
		padding: 0 24px;
		color: var(--text-secondary);
		font-size: 15px;
		line-height: 1.6;
		font-weight: 400;
	}

	.game-guide {
		max-width: 720px;
		width: 100%;
		margin: 0 auto;
		padding: 24px 24px 36px;
		color: var(--text-secondary);
		font-size: 14px;
		line-height: 1.7;
	}

	.game-guide :global(h2) {
		font-size: 20px;
		font-weight: 500;
		color: var(--text-primary);
		margin: 28px 0 12px;
		letter-spacing: -0.015em;
	}

	.game-guide :global(h3) {
		font-size: 16px;
		font-weight: 500;
		color: var(--text-primary);
		margin: 20px 0 8px;
	}

	.game-guide :global(p) {
		margin: 0 0 16px;
	}

	.related-games {
		max-width: 720px;
		width: 100%;
		margin: 0 auto 32px;
		padding: 0 24px;
	}

	.related-games h2 {
		font-size: 18px;
		font-weight: 500;
		color: var(--text-primary);
		margin: 0 0 12px;
		letter-spacing: -0.01em;
	}

	.related-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
		gap: 12px;
	}

	.related-card {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 14px 16px;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 12px;
		text-decoration: none;
		color: var(--text-primary);
		box-shadow: var(--shadow-card);
		transition:
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out);
	}

	.related-card:hover {
		background: var(--bg-raised);
		border-color: var(--accent);
	}

	.related-name {
		font-size: 14px;
		font-weight: 500;
		color: var(--text-primary);
	}

	.related-desc {
		font-size: 13px;
		color: var(--text-secondary);
		line-height: 1.4;
	}

	.updated-line {
		max-width: 720px;
		width: 100%;
		margin: 0 auto 36px;
		padding: 0 24px;
		font-family: var(--font-mono);
		font-size: 12px;
		color: var(--text-muted);
	}

	@media (max-width: 1024px) {
		.main-container {
			--mobile-top-clearance: 60px;
		}

		.main-container,
		.main-container.in-game,
		.view-content {
			min-height: 100dvh;
		}

		.game-mat {
			min-height: calc(100dvh - var(--mobile-top-clearance));
			height: calc(100dvh - var(--mobile-top-clearance));
			margin-top: var(--mobile-top-clearance);
			padding-top: 0;
			align-items: stretch;
			justify-content: stretch;
			overflow: hidden;
		}

		.game-frame-adaptive {
			width: 100%;
			height: 100%;
			max-width: 100%;
			max-height: 100%;
			border-radius: 0;
			border: none;
			box-shadow: none;
			overflow-x: auto;
			overflow-y: auto;
			-webkit-overflow-scrolling: touch;
		}

		.game-frame-adaptive :global(*) {
			max-height: 100%;
		}
	}

	@media (min-width: 1025px) {
		.game-mat {
			padding-top: 32px;
			min-height: calc(100vh - var(--byline-height, 28px));
			height: calc(100vh - var(--byline-height, 28px));
		}

		.game-frame-adaptive {
			width: min(88vmin, 900px);
			height: min(88vmin, 900px);
		}
	}
</style>
