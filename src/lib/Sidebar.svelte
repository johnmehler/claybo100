<script lang="ts">
	import { getGamesByCategory } from './games';
	import { formatGameLinkShare, shareContent } from './share';
	import { fade, fly } from 'svelte/transition';
	import { page } from '$app/stores';
	import { onMount } from 'svelte';

	let { 
		activeGameActions = { restart: null, help: null },
		currentGame = null
	}: {
		activeGameActions?: {
			restart?: (() => void) | null;
			newShuffle?: (() => void) | null;
			help?: (() => void) | null;
			share?: (() => string) | null;
		};
		currentGame?: { id: string; label: string; description?: string } | null;
	} = $props();

	let shareStatus = $state<'idle' | 'copied' | 'shared'>('idle');
	let shareResetTimer: ReturnType<typeof setTimeout> | null = null;

	async function handleSidebarShare() {
		if (!currentGame) return;
		const text = activeGameActions.share?.() || formatGameLinkShare(currentGame);
		const outcome = await shareContent({
			title: `${currentGame.label} | onlinemath.games`,
			text,
			gameId: currentGame.id
		});
		if (outcome === 'copied' || outcome === 'shared') {
			shareStatus = outcome;
			if (shareResetTimer) clearTimeout(shareResetTimer);
			shareResetTimer = setTimeout(() => {
				shareStatus = 'idle';
			}, 2200);
		}
	}

	let isSidebarCollapsed = $state(true);
	let isMobile = $state(false);
	const gameCategories = getGamesByCategory();
	let openCategories = $state(Object.fromEntries(gameCategories.map(c => [c.name, true])));

	const currentPath = $derived($page.url.pathname);

	const handleGameSelect = () => {
		if (isMobile) {
			isSidebarCollapsed = true;
		}
	};

	onMount(() => {
		const syncViewportState = () => {
			isMobile = window.innerWidth <= 1024;
		};

		syncViewportState();
		window.addEventListener("resize", syncViewportState);

		return () => {
			window.removeEventListener("resize", syncViewportState);
		};
	});
</script>

<button 
	class="sidebar-toggle-floating" 
	class:is-collapsed={isSidebarCollapsed}
	onclick={() => isSidebarCollapsed = !isSidebarCollapsed}
	aria-label="Toggle Sidebar"
>
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" role="img" aria-label="Menu Toggle Icon">
		{#if isSidebarCollapsed}
			<path d="M4 6h16M4 12h16M4 18h16" />
		{:else}
			<path d="M18 6L6 18M6 6l12 12" />
		{/if}
	</svg>
</button>

{#if isMobile && !isSidebarCollapsed}
	<button
		type="button"
		class="sidebar-backdrop"
		onclick={() => (isSidebarCollapsed = true)}
		aria-label="Close sidebar"
	></button>
{/if}

<aside class="sidebar" class:collapsed={isSidebarCollapsed} in:fly={{ x: -24, duration: 240 }}>
	<div class="sidebar-header">
		<a href="/" class="logo-wrapper">
			<span class="sidebar-title">onlinemath<span class="highlight">.games</span></span>
		</a>
	</div>

	<nav class="sidebar-nav">
		{#if activeGameActions.help || activeGameActions.restart || currentGame}
			<div class="nav-section controls-section" in:fade={{ duration: 150 }}>
				<p class="controls-label">Game controls</p>
				<div class="nav-list">
					{#if activeGameActions.help}
						<button class="nav-button control-btn help" onclick={() => { activeGameActions.help?.(); handleGameSelect(); }}>
							<div class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" role="img" aria-label="Help Icon"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/></svg></div>
							<span class="nav-label-text">How to play</span>
						</button>
					{/if}
					{#if activeGameActions.restart}
						<button class="nav-button control-btn restart" onclick={() => { activeGameActions.restart?.(); handleGameSelect(); }}>
							<div class="nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" role="img" aria-label="Restart Icon"><path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg></div>
							<span class="nav-label-text">Restart game</span>
						</button>
					{/if}
					{#if currentGame}
						<button class="nav-button control-btn share" class:is-done={shareStatus !== 'idle'} onclick={handleSidebarShare}>
							<div class="nav-icon">
								{#if shareStatus !== 'idle'}
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="Copied Icon"><polyline points="20 6 9 17 4 12"/></svg>
								{:else}
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" role="img" aria-label="Share Icon"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
								{/if}
							</div>
							<span class="nav-label-text">
								{shareStatus === 'copied' ? 'Link copied!' : shareStatus === 'shared' ? 'Shared!' : 'Share game'}
							</span>
						</button>
					{/if}
				</div>
			</div>
		{/if}

		<div class="nav-section">
			{#each gameCategories as category}
				<div class="sidebar-category">
					<button class="dropdown-toggle" onclick={() => openCategories[category.name] = !openCategories[category.name]}>
						<span class="sidebar-category-label">{category.name}</span>
						<svg class="chevron" class:open={openCategories[category.name]} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="Toggle {category.name} List"><polyline points="6 9 12 15 18 9"></polyline></svg>
					</button>
					
					{#if openCategories[category.name]}
						<div class="nav-list category-list" transition:fade={{ duration: 150 }}>
							{#each category.games as game}
								<a 
									href="/games/{game.id}"
									class="nav-button" 
									class:active={currentPath === `/games/${game.id}`}
									onclick={handleGameSelect}
								>
									<div class="nav-icon">{@html game.icon}</div>
									<span class="nav-label-text">{game.label}</span>
								</a>
							{/each}
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</nav>

	<div class="sidebar-footer">
		<a href="/" class="menu-back-btn">
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" role="img" aria-label="Exit Icon"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M13.8 12H3"/></svg>
			<span>All games</span>
		</a>
	</div>
</aside>

<style>
	.sidebar {
		width: 264px;
		height: 100vh;
		background: var(--bg-deep);
		border-right: 1px solid var(--hairline);
		display: flex;
		flex-direction: column;
		padding: 16px 12px;
		z-index: 1000;
		transition:
			transform 240ms var(--ease-out),
			opacity 200ms var(--ease-out);
		position: fixed;
		top: 0;
		left: 0;
		flex-shrink: 0;
	}

	.sidebar.collapsed {
		transform: translateX(-100%);
		opacity: 0;
		pointer-events: none;
	}

	.sidebar-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(9, 9, 11, 0.56);
		border: none;
		padding: 0;
		margin: 0;
		z-index: 990;
	}

	.sidebar-toggle-floating {
		position: fixed;
		top: calc(var(--byline-height) + 12px);
		left: 212px;
		width: 36px;
		height: 36px;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 8px;
		color: var(--text-secondary);
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		z-index: 1100;
		transition:
			left 240ms var(--ease-out),
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out),
			color 150ms var(--ease-out);
	}

	.sidebar-toggle-floating:hover {
		background: var(--bg-raised);
		color: var(--text-primary);
	}

	.sidebar-toggle-floating.is-collapsed {
		left: 16px;
		background: var(--bg-card);
		border-color: var(--hairline-strong);
		color: var(--text-primary);
		box-shadow: var(--shadow-float);
	}

	.sidebar-toggle-floating.is-collapsed:hover {
		border-color: var(--accent);
		color: var(--accent);
	}

	.sidebar-toggle-floating svg {
		width: 18px;
		height: 18px;
		stroke-width: 1.75;
	}

	.sidebar-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 40px;
		padding: 4px 8px;
		margin-bottom: 16px;
	}

	.logo-wrapper {
		text-decoration: none;
		color: var(--text-primary);
		cursor: pointer;
		transition: opacity 150ms var(--ease-out);
		white-space: nowrap;
	}

	.logo-wrapper:hover {
		opacity: 0.8;
	}

	.sidebar-title {
		font-size: 16px;
		font-weight: 600;
		letter-spacing: -0.02em;
		margin: 0;
	}

	.sidebar-nav {
		flex: 1;
		overflow-y: auto;
		padding-right: 4px;
	}

	.nav-section {
		margin-bottom: 20px;
	}

	.sidebar-category {
		margin-bottom: 8px;
	}

	.sidebar-category-label,
	.controls-label {
		font-size: 12px;
		color: var(--text-muted);
		font-weight: 500;
		margin: 0;
	}

	.controls-label {
		padding: 4px 8px 8px;
	}

	.dropdown-toggle {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		height: 32px;
		padding: 0 8px;
		background: transparent;
		border: none;
		cursor: pointer;
		margin-bottom: 2px;
		border-radius: 6px;
		transition: background-color 150ms var(--ease-out);
	}

	.dropdown-toggle:hover {
		background: var(--bg-raised);
	}

	.chevron {
		width: 14px;
		height: 14px;
		color: var(--text-muted);
		transition:
			transform 200ms var(--ease-out),
			color 150ms var(--ease-out);
	}

	.chevron.open {
		transform: rotate(180deg);
		color: var(--text-secondary);
	}

	.nav-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
		overflow: hidden;
	}

	.nav-button {
		display: flex;
		align-items: center;
		gap: 10px;
		height: 36px;
		padding: 0 10px;
		border-radius: 8px;
		border: 1px solid transparent;
		background: transparent;
		color: var(--text-secondary);
		font-family: var(--font-sans);
		cursor: pointer;
		transition:
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out),
			color 150ms var(--ease-out);
		text-align: left;
		position: relative;
		text-decoration: none;
	}

	.nav-button:hover {
		background: var(--bg-raised);
		color: var(--text-primary);
	}

	.nav-button.active {
		background: var(--bg-raised);
		color: var(--text-primary);
		border-color: var(--hairline-strong);
	}

	.control-btn.help {
		color: var(--text-primary);
	}

	.control-btn.restart {
		color: var(--accent);
	}

	.control-btn.share {
		color: var(--text-primary);
	}

	.control-btn.share.is-done {
		color: var(--color-apple);
	}

	.nav-icon {
		width: 18px;
		height: 18px;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-muted);
		transition: color 150ms var(--ease-out);
	}

	.nav-button:hover .nav-icon,
	.control-btn .nav-icon {
		color: inherit;
	}

	.nav-button.active .nav-icon {
		color: var(--accent);
	}

	.nav-icon :global(svg) {
		width: 18px;
		height: 18px;
	}

	.nav-label-text {
		font-size: 14px;
		font-weight: 500;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.sidebar-footer {
		margin-top: auto;
		padding-top: 12px;
		border-top: 1px solid var(--hairline);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.menu-back-btn {
		width: 100%;
		height: 36px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 0 12px;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 8px;
		color: var(--text-secondary);
		font-weight: 500;
		font-size: 14px;
		cursor: pointer;
		transition:
			background-color 150ms var(--ease-out),
			border-color 150ms var(--ease-out),
			color 150ms var(--ease-out);
		text-decoration: none;
	}

	.menu-back-btn:hover {
		background: var(--bg-raised);
		border-color: var(--accent);
		color: var(--text-primary);
	}

	.menu-back-btn svg {
		width: 16px;
		height: 16px;
	}

	.highlight {
		color: var(--accent);
	}

	@media (max-width: 1024px) {
		.sidebar {
			width: min(84vw, 300px);
		}

		.sidebar-toggle-floating {
			left: calc(min(84vw, 300px) - 48px);
		}

		.sidebar-toggle-floating.is-collapsed {
			left: 16px;
		}
	}
</style>
