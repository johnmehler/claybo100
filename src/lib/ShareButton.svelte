<script lang="ts">
	import { shareContent } from './share';

	let {
		text = '',
		getText,
		title = 'onlinemath.games',
		gameId,
		label = 'SHARE RESULT',
		copiedLabel = 'COPIED!',
		sharedLabel = 'SHARED!',
		variant = 'primary',
		class: className = ''
	}: {
		text?: string;
		getText?: () => string;
		title?: string;
		gameId?: string;
		label?: string;
		copiedLabel?: string;
		sharedLabel?: string;
		variant?: 'primary' | 'secondary' | 'compact' | 'pill' | 'game-over';
		class?: string;
	} = $props();

	let status = $state<'idle' | 'copied' | 'shared' | 'failed'>('idle');
	let resetTimer: ReturnType<typeof setTimeout> | null = null;

	async function handleClick() {
		const content = getText ? getText() : text;
		const outcome = await shareContent({ title, text: content, gameId });
		if (outcome === 'cancelled') return;

		status = outcome === 'shared' ? 'shared' : outcome === 'copied' ? 'copied' : 'failed';
		if (resetTimer) clearTimeout(resetTimer);
		resetTimer = setTimeout(() => {
			status = 'idle';
		}, 2200);
	}

	const displayLabel = $derived(
		status === 'copied'
			? copiedLabel
			: status === 'shared'
				? sharedLabel
				: status === 'failed'
					? 'COPY FAILED'
					: label
	);
</script>

<button
	type="button"
	class="share-btn variant-{variant} {className}"
	class:is-done={status === 'copied' || status === 'shared'}
	onclick={handleClick}
	aria-label={displayLabel}
>
	{#if status === 'copied' || status === 'shared'}
		<svg
			class="share-icon"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2.4"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<polyline points="20 6 9 17 4 12" />
		</svg>
	{:else}
		<svg
			class="share-icon"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<circle cx="18" cy="5" r="3" />
			<circle cx="6" cy="12" r="3" />
			<circle cx="18" cy="19" r="3" />
			<line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
			<line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
		</svg>
	{/if}
	<span>{displayLabel}</span>
</button>

<style>
	.share-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.55em;
		font-family: var(--font-sans, inherit);
		cursor: pointer;
		transition:
			background-color 150ms var(--ease-out, ease),
			border-color 150ms var(--ease-out, ease),
			color 150ms var(--ease-out, ease),
			transform 150ms var(--ease-out, ease),
			filter 150ms var(--ease-out, ease);
		white-space: nowrap;
	}

	.share-icon {
		width: 1.05em;
		height: 1.05em;
		flex-shrink: 0;
	}

	/* Primary result share CTA (inside custom end screens) */
	.variant-primary {
		background: var(--color-apple, #69af4b);
		color: #ffffff;
		border: 1px solid transparent;
		padding: 0.65em 1.25em;
		border-radius: 10px;
		font-size: 0.92rem;
		font-weight: 700;
		letter-spacing: 0.03em;
	}

	.variant-primary:hover {
		filter: brightness(1.1);
		transform: translateY(-1px);
	}

	/* Matches GameOverMenu.svelte button sizing */
	.variant-game-over {
		background: var(--color-apple, #69af4b);
		color: #ffffff;
		border: none;
		padding: 1.5vmin 3.4vmin;
		border-radius: 1vmin;
		font-size: 2.2vmin;
		font-weight: 900;
	}

	.variant-game-over:hover {
		filter: brightness(1.15);
		transform: scale(1.05);
	}

	/* Subtle secondary button */
	.variant-secondary {
		background: transparent;
		border: 1px solid var(--hairline-strong, rgba(255, 255, 255, 0.2));
		color: var(--game-text-primary, #ededed);
		padding: 0.6em 1.15em;
		border-radius: 10px;
		font-size: 0.88rem;
		font-weight: 600;
	}

	.variant-secondary:hover {
		background: var(--bg-raised, rgba(255, 255, 255, 0.08));
		border-color: var(--accent, #ff6e61);
	}

	/* Compact inline button (for tight HUDs / drill result bars) */
	.variant-compact {
		background: var(--color-apple, #69af4b);
		color: #ffffff;
		border: 1px solid transparent;
		padding: 0.45em 0.95em;
		border-radius: 8px;
		font-size: 0.82rem;
		font-weight: 700;
		letter-spacing: 0.02em;
	}

	.variant-compact:hover {
		filter: brightness(1.12);
	}

	/* Floating chrome pill (matches theme-switcher) */
	.variant-pill {
		height: 36px;
		padding: 0 12px;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 8px;
		color: var(--text-primary);
		font-size: 13px;
		font-weight: 500;
		box-shadow: var(--shadow-float);
	}

	.variant-pill:hover {
		background: var(--bg-raised);
		border-color: var(--accent);
		color: var(--accent);
	}

	.variant-pill .share-icon {
		width: 15px;
		height: 15px;
	}

	.share-btn.is-done {
		background: var(--color-apple, #69af4b);
		border-color: var(--color-apple, #69af4b);
		color: #ffffff;
	}

	.variant-pill.is-done:hover {
		background: var(--color-apple, #69af4b);
		border-color: var(--color-apple, #69af4b);
		color: #ffffff;
	}
</style>
