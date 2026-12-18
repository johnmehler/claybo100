<script lang="ts">
	import { onMount } from 'svelte';
	import { fly, fade } from 'svelte/transition';
	import { onShareComplete, type ShareToastEvent } from './share';

	const AUTO_DISMISS_MS = 5500;

	let activeToast = $state<ShareToastEvent | null>(null);
	let dismissTimer: ReturnType<typeof setTimeout> | null = null;
	let isHovered = $state(false);

	function clearTimer() {
		if (dismissTimer) {
			clearTimeout(dismissTimer);
			dismissTimer = null;
		}
	}

	function scheduleDismiss() {
		clearTimer();
		if (isHovered || !activeToast) return;
		dismissTimer = setTimeout(() => {
			activeToast = null;
		}, AUTO_DISMISS_MS);
	}

	function dismiss() {
		clearTimer();
		activeToast = null;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && activeToast) {
			dismiss();
		}
	}

	onMount(() => {
		const unsubscribe = onShareComplete((event) => {
			activeToast = event;
			scheduleDismiss();
		});
		return () => {
			unsubscribe();
			clearTimer();
		};
	});
</script>

<svelte:window onkeydown={handleKeydown} />

{#if activeToast}
	{#key activeToast.id}
		<div
			class="share-toast"
			role="status"
			aria-live="polite"
			in:fly={{ y: 18, duration: 200 }}
			out:fade={{ duration: 150 }}
			onmouseenter={() => {
				isHovered = true;
				clearTimer();
			}}
			onmouseleave={() => {
				isHovered = false;
				scheduleDismiss();
			}}
		>
			<div class="toast-header">
				<div class="toast-badge">
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.5"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<polyline points="20 6 9 17 4 12" />
					</svg>
					<span>
						{activeToast.outcome === 'shared' ? 'Shared!' : 'Copied to clipboard'}
					</span>
				</div>
				<button
					type="button"
					class="toast-close"
					onclick={dismiss}
					aria-label="Dismiss copied preview"
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>
			<pre class="toast-preview">{activeToast.text}</pre>
		</div>
	{/key}
{/if}

<style>
	.share-toast {
		position: fixed;
		bottom: calc(20px + env(safe-area-inset-bottom, 0px));
		left: 50%;
		transform: translateX(-50%);
		z-index: 2000;
		width: min(92vw, 420px);
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 14px;
		box-shadow: 0 14px 36px rgba(0, 0, 0, 0.36);
		padding: 12px 14px 14px;
		color: var(--text-primary);
		font-family: var(--font-sans);
	}

	.toast-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 10px;
	}

	.toast-badge {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-size: 13px;
		font-weight: 600;
		color: var(--color-apple, #69af4b);
	}

	.toast-badge svg {
		width: 15px;
		height: 15px;
		flex-shrink: 0;
	}

	.toast-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		padding: 0;
		border: none;
		border-radius: 6px;
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
		transition:
			background-color 150ms var(--ease-out, ease),
			color 150ms var(--ease-out, ease);
	}

	.toast-close:hover {
		background: var(--bg-raised);
		color: var(--text-primary);
	}

	.toast-close svg {
		width: 15px;
		height: 15px;
	}

	.toast-preview {
		margin: 0;
		padding: 10px 12px;
		background: var(--bg-deep);
		border: 1px solid var(--hairline);
		border-radius: 9px;
		font-family: var(--font-mono);
		font-size: 12.5px;
		line-height: 1.5;
		color: var(--text-primary);
		white-space: pre-wrap;
		word-break: break-word;
		max-height: 40vh;
		overflow-y: auto;
		user-select: all;
	}
</style>
