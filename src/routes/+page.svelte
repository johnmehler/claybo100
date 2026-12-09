<script lang="ts">
	import {
		games,
		getGamesByCategory,
		allHubs,
		getPlayAnchorText,
	} from "$lib/games";
	import { fade } from "svelte/transition";

	const gameCategories = getGamesByCategory();

	const siteUrl = "https://onlinemath.games";
	const pageTitle = "Online Math Games - Free Online Math and Puzzle Games";
	const pageDescription =
		"onlinemath.games: a free collection of interactive logic puzzles, strategy games, and physics simulations designed to challenge your mind and spark curiosity.";

	const homeSchema = JSON.stringify({
		"@context": "https://schema.org",
		"@graph": [
			{
				"@type": "WebSite",
				name: "onlinemath.games",
				url: `${siteUrl}/`,
				description: pageDescription,
				inLanguage: "en",
			},
			{
				"@type": "CollectionPage",
				name: pageTitle,
				url: `${siteUrl}/`,
				description: pageDescription,
				mainEntity: {
					"@type": "ItemList",
					numberOfItems: games.length,
					itemListElement: games.map((g, index) => ({
						"@type": "ListItem",
						position: index + 1,
						name: g.label,
						url: `${siteUrl}/games/${g.id}`,
					})),
				},
			},
		],
	});
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<meta
		name="keywords"
		content="free math games, online logic puzzles, interactive physics simulations, browser strategy games, classroom math games unblocked, math museum games, onlinemath.games"
	/>
	<link rel="canonical" href={`${siteUrl}/`} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:url" content={`${siteUrl}/`} />
	<meta property="og:site_name" content="onlinemath.games" />
	<meta property="og:image" content={`${siteUrl}/favicon-512.png`} />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<meta name="twitter:image" content={`${siteUrl}/favicon-512.png`} />
	{@html `<script type="application/ld+json">${homeSchema}<\/script>`}
</svelte:head>

<main id="main-view" class="main-container">
	<div id="menu-screen" class="menu-screen" in:fade={{ duration: 220 }}>
		<header id="app-header" class="header">
			<h1 id="app-title" class="brand-row">
				<svg
					class="brand-mark"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.75"
					aria-hidden="true"
				>
					<rect x="3" y="3" width="8" height="8" rx="1.5" />
					<rect x="13" y="3" width="8" height="8" rx="1.5" />
					<rect x="3" y="13" width="8" height="8" rx="1.5" />
					<circle cx="17" cy="17" r="4" />
				</svg>
				<span>onlinemath<span class="highlight">.games</span></span>
			</h1>
			<nav class="hub-nav" aria-label="Game Categories">
				{#each allHubs as hub}
					<a href="/{hub.slug}" class="hub-link">{hub.name}</a>
				{/each}
			</nav>
		</header>

		<div id="game-list" class="game-catalog">
			{#each gameCategories as category}
				<section class="category" aria-labelledby="cat-{category.slug}">
					<div class="category-header">
						<h2 id="cat-{category.slug}" class="category-title">
							<a href="/{category.slug}" class="category-link">{category.name}</a>
						</h2>
					</div>
					<div class="game-grid">
						{#each category.games as game}
							<a
								href="/games/{game.id}"
								class="game-card {game.cardClass}"
							>
								<div class="card-icon">{@html game.icon}</div>
								<div class="card-content">
									<h3>{game.label}</h3>
									<p>{game.description}</p>
									<span class="card-cta">{getPlayAnchorText(game)} &rarr;</span>
								</div>
							</a>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	</div>
</main>

<style>
	.main-container {
		min-height: calc(100vh - var(--byline-height, 28px));
		background: var(--bg-page);
		width: 100%;
	}

	.menu-screen {
		max-width: 1280px;
		margin: 0 auto;
		padding: 48px 24px 64px;
	}

	.header {
		margin-bottom: 36px;
	}

	h1.brand-row {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		font-size: clamp(24px, 3vw, 32px);
		font-weight: 600;
		letter-spacing: -0.025em;
		margin: 0 0 16px;
		color: var(--text-primary);
		line-height: 1.1;
	}

	.brand-mark {
		width: 24px;
		height: 24px;
		color: var(--accent);
		flex-shrink: 0;
	}

	.highlight {
		color: var(--accent);
	}

	.hub-nav {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.hub-link {
		display: inline-flex;
		align-items: center;
		height: 32px;
		padding: 0 12px;
		font-size: 13px;
		font-weight: 500;
		color: var(--text-secondary);
		text-decoration: none;
		border-radius: 8px;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		transition:
			color 150ms var(--ease-out),
			border-color 150ms var(--ease-out),
			background-color 150ms var(--ease-out);
	}

	.hub-link:hover {
		color: var(--text-primary);
		background: var(--bg-raised);
		border-color: var(--accent);
	}

	.game-catalog {
		display: flex;
		flex-direction: column;
		gap: 40px;
	}

	.category-header {
		padding-bottom: 12px;
		margin-bottom: 16px;
		border-bottom: 1px solid var(--hairline);
	}

	.category-title {
		font-size: 18px;
		font-weight: 500;
		letter-spacing: -0.01em;
		color: var(--text-primary);
		margin: 0;
	}

	.category-link {
		color: inherit;
		text-decoration: none;
		transition: color 150ms var(--ease-out);
	}

	.category-link:hover {
		color: var(--accent);
	}

	.game-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 12px;
	}

	.game-card {
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 12px;
		padding: 16px;
		display: flex;
		align-items: flex-start;
		gap: 14px;
		cursor: pointer;
		box-shadow: var(--shadow-card);
		transition:
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out);
		text-align: left;
		color: var(--text-primary);
		text-decoration: none;
	}

	.game-card:hover {
		background: var(--bg-raised);
		border-color: var(--accent);
	}

	.card-icon {
		background: var(--bg-raised);
		border: 1px solid var(--hairline);
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 8px;
		color: var(--text-secondary);
		transition:
			color 150ms var(--ease-out),
			border-color 150ms var(--ease-out);
	}

	.game-card:hover .card-icon {
		color: var(--accent);
		border-color: var(--hairline-strong);
	}

	.card-icon :global(svg) {
		width: 20px;
		height: 20px;
	}

	.card-content {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.card-content h3 {
		margin: 0;
		font-size: 15px;
		font-weight: 500;
		line-height: 1.3;
		color: var(--text-primary);
	}

	.card-content p {
		margin: 0;
		font-size: 13px;
		color: var(--text-secondary);
		line-height: 1.45;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.card-cta {
		display: inline-block;
		margin-top: 4px;
		font-size: 13px;
		font-weight: 500;
		color: var(--accent);
	}

	@media (max-width: 700px) {
		.menu-screen {
			padding: 32px 16px 48px;
		}

		.header {
			margin-bottom: 32px;
		}

		.game-catalog {
			gap: 32px;
		}

		.game-grid {
			grid-template-columns: 1fr;
			gap: 8px;
		}
	}
</style>
