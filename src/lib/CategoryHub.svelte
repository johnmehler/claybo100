<script lang="ts">
	import { allHubs, getHubBySlug, getPlayAnchorText } from '$lib/games';

	let { slug }: { slug: string } = $props();

	const hub = $derived(getHubBySlug(slug));
	const otherHubs = $derived(allHubs.filter((h) => h.slug !== slug));
	const siteUrl = 'https://onlinemath.games';
	const canonical = $derived(`${siteUrl}/${slug}`);

	const hubSchema = $derived(
		hub
			? JSON.stringify({
					'@context': 'https://schema.org',
					'@graph': [
						{
							'@type': 'CollectionPage',
							name: hub.hubTitle,
							url: canonical,
							description: hub.hubDescription,
							inLanguage: 'en',
							mainEntity: {
								'@type': 'ItemList',
								numberOfItems: hub.games.length,
								itemListElement: hub.games.map((g, index) => ({
									'@type': 'ListItem',
									position: index + 1,
									name: g.label,
									url: `${siteUrl}/games/${g.id}`
								}))
							}
						},
						{
							'@type': 'BreadcrumbList',
							itemListElement: [
								{
									'@type': 'ListItem',
									position: 1,
									name: 'Online Math Games',
									item: `${siteUrl}/`
								},
								{
									'@type': 'ListItem',
									position: 2,
									name: hub.name,
									item: canonical
								}
							]
						}
					]
				})
			: ''
	);
</script>

<svelte:head>
	{#if hub}
		<title>{hub.hubTitle} | onlinemath.games</title>
		<meta name="description" content={hub.hubDescription} />
		<link rel="canonical" href={canonical} />
		<meta property="og:type" content="website" />
		<meta property="og:title" content={`${hub.hubTitle} | onlinemath.games`} />
		<meta property="og:description" content={hub.hubDescription} />
		<meta property="og:url" content={canonical} />
		<meta property="og:site_name" content="onlinemath.games" />
		<meta property="og:image" content={`${siteUrl}/favicon-512.png`} />
		{@html `<script type="application/ld+json">${hubSchema}<\/script>`}
	{/if}
</svelte:head>

{#if hub}
	<main class="hub-container">
		<div class="hub-inner">
			<nav class="breadcrumbs" aria-label="Breadcrumb">
				<a href="/">All Math Games</a>
				<span aria-hidden="true">/</span>
				<span aria-current="page">{hub.name}</span>
			</nav>

			<header class="hub-header">
				<h1>{hub.name}</h1>
				<p class="hub-intro">{hub.hubIntro}</p>
			</header>

			<section class="hub-grid" aria-label={hub.name}>
				{#each hub.games as game}
					<a href="/games/{game.id}" class="hub-card">
						<div class="card-icon">{@html game.icon}</div>
						<div class="card-body">
							<h2>{game.label}</h2>
							<p>{game.description}</p>
							<span class="play-cta">{getPlayAnchorText(game)} &rarr;</span>
						</div>
					</a>
				{/each}
			</section>

			<section class="other-hubs" aria-label="More Math Game Categories">
				<h2>Explore More Categories</h2>
				<div class="hub-pills">
					<a href="/" class="hub-pill">All Math Games</a>
					{#each otherHubs as other}
						<a href="/{other.slug}" class="hub-pill">{other.name}</a>
					{/each}
				</div>
			</section>
		</div>
	</main>
{/if}

<style>
	.hub-container {
		min-height: calc(100vh - var(--byline-height, 28px));
		width: 100%;
		background: var(--bg-page);
		padding: 48px 24px 64px;
	}

	.hub-inner {
		max-width: 1040px;
		margin: 0 auto;
	}

	.breadcrumbs {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: var(--text-muted);
		margin-bottom: 16px;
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

	.hub-header h1 {
		font-size: clamp(28px, 3.6vw, 36px);
		font-weight: 500;
		margin: 0 0 12px;
		color: var(--text-primary);
		letter-spacing: -0.025em;
		line-height: 1.15;
	}

	.hub-intro {
		font-size: 16px;
		line-height: 1.55;
		color: var(--text-secondary);
		max-width: 65ch;
		margin: 0 0 32px;
	}

	.hub-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 12px;
		margin-bottom: 48px;
	}

	.hub-card {
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 12px;
		padding: 16px;
		display: flex;
		align-items: flex-start;
		gap: 14px;
		text-decoration: none;
		color: var(--text-primary);
		box-shadow: var(--shadow-card);
		transition:
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out);
	}

	.hub-card:hover {
		background: var(--bg-raised);
		border-color: var(--accent);
	}

	.card-icon {
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		border-radius: 8px;
		background: var(--bg-raised);
		border: 1px solid var(--hairline);
		color: var(--text-secondary);
		display: flex;
		align-items: center;
		justify-content: center;
		transition: color 150ms var(--ease-out);
	}

	.hub-card:hover .card-icon {
		color: var(--accent);
	}

	.card-icon :global(svg) {
		width: 20px;
		height: 20px;
	}

	.card-body {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.card-body h2 {
		font-size: 15px;
		font-weight: 500;
		margin: 0;
		line-height: 1.3;
	}

	.card-body p {
		font-size: 13px;
		color: var(--text-secondary);
		margin: 0;
		line-height: 1.45;
	}

	.play-cta {
		display: inline-block;
		margin-top: 4px;
		font-size: 13px;
		font-weight: 500;
		color: var(--accent);
	}

	.other-hubs {
		padding-top: 24px;
		border-top: 1px solid var(--hairline);
	}

	.other-hubs h2 {
		font-size: 16px;
		font-weight: 500;
		margin: 0 0 12px;
		color: var(--text-primary);
	}

	.hub-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.hub-pill {
		display: inline-flex;
		align-items: center;
		height: 32px;
		padding: 0 12px;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 8px;
		color: var(--text-secondary);
		text-decoration: none;
		font-size: 13px;
		font-weight: 500;
		transition:
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out),
			color 150ms var(--ease-out);
	}

	.hub-pill:hover {
		background: var(--bg-raised);
		border-color: var(--accent);
		color: var(--text-primary);
	}

	@media (max-width: 700px) {
		.hub-container {
			padding: 32px 16px 48px;
		}

		.hub-grid {
			grid-template-columns: 1fr;
			gap: 8px;
		}
	}
</style>
