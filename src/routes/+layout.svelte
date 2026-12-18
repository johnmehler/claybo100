<script lang="ts">
	import Footer from "$lib/Footer.svelte";
	import ShareToast from "$lib/ShareToast.svelte";
	import { metrics } from "$lib/metrics";
	import { onMount, tick } from "svelte";
	import { afterNavigate } from "$app/navigation";

	let { children } = $props();
	const THEME_STORAGE_KEY = "mathmuseum-theme";
	let theme = $state<"light" | "dark">("dark");

	function applyTheme(nextTheme: "light" | "dark") {
		theme = nextTheme;
		document.documentElement.dataset.theme = nextTheme;
		localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
	}

	afterNavigate(async ({ to }) => {
		await tick();
		const path = window.location.pathname + window.location.search;
		const gameId =
			to?.route?.id === "/games/[id]" ? (to.params?.id ?? null) : null;
		metrics.trackPageView(path, gameId);

		if (
			typeof window !== "undefined" &&
			typeof window.gtag === "function"
		) {
			window.gtag("event", "page_view", {
				page_title: document.title,
				page_location: window.location.href,
				page_path: path,
			});
		}
	});

	onMount(() => {
		const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
		applyTheme(savedTheme === "light" ? "light" : "dark");

		const stopMetricsLifecycle = metrics.initLifecycle();

		// Load Google Fonts asynchronously to avoid render-blocking
		const fontLink = document.createElement("link");
		fontLink.rel = "stylesheet";
		fontLink.href =
			"https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap";
		document.head.appendChild(fontLink);

		return () => {
			stopMetricsLifecycle();
		};
	});

	$effect(() => {
		function blockArrowScroll(e: KeyboardEvent) {
			if (
				e.target instanceof HTMLInputElement ||
				e.target instanceof HTMLTextAreaElement
			)
				return;
			if (
				["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
					e.key,
				)
			) {
				e.preventDefault();
			}
		}
		window.addEventListener("keydown", blockArrowScroll, {
			passive: false,
		});
		return () => window.removeEventListener("keydown", blockArrowScroll);
	});
</script>

<svelte:head>
	<link rel="icon" href="/favicon.ico" sizes="any" />
	<link rel="shortcut icon" href="/favicon.ico" />
	<link rel="icon" type="image/png" sizes="32x32" href="/favicon.png" />
	<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
	<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
	<link rel="manifest" href="/site.webmanifest" />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link
		rel="preconnect"
		href="https://fonts.gstatic.com"
		crossorigin="anonymous"
	/>
	<link
		rel="preload"
		as="style"
		href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap"
	/>
</svelte:head>

<div class="byline-bar">
	<span
		>By <a
			href="https://www.johnmehler.io"
			target="_blank"
			rel="noopener noreferrer">John Mehler</a
		></span
	>
</div>

<div class="theme-switcher" role="group" aria-label="Color theme">
	<button
		type="button"
		class="theme-btn"
		class:active={theme === "light"}
		onclick={() => applyTheme("light")}
		aria-label="Light mode"
	>
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<circle cx="12" cy="12" r="4" />
			<path
				d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
			/>
		</svg>
		<span>Light</span>
	</button>
	<button
		type="button"
		class="theme-btn"
		class:active={theme === "dark"}
		onclick={() => applyTheme("dark")}
		aria-label="Dark mode"
	>
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
		</svg>
		<span>Dark</span>
	</button>
</div>

{@render children()}
<Footer />
<ShareToast />

<style>
	:global(:root) {
		--byline-height: 28px;
		--font-sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
		--font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
		--ease-out: cubic-bezier(0.22, 1, 0.36, 1);

		/* Tinted neutral ramp (Dark: Graphite) */
		--bg-deep: #0f0f10;
		--bg-page: #141415;
		--bg-card: #19191b;
		--bg-raised: #232325;
		--hairline: rgba(237, 237, 237, 0.08);
		--hairline-strong: rgba(237, 237, 237, 0.14);
		--text-primary: #ededed;
		--text-secondary: #a1a1a6;
		--text-muted: #85858b;
		--accent: #ff6e61;
		--accent-fg: #141415;
		--accent-soft: rgba(255, 110, 97, 0.12);
		--shadow-card: none;
		--shadow-float: 0 8px 24px rgba(0, 0, 0, 0.32);

		/* Legacy game-component tokens mapped to new system */
		--color-bittersweet: #ff6e61;
		--color-golden: #ffcb5c;
		--color-apple: #69af4b;
		--color-indigo: #4b6abe;
		--color-illusion: #ff6e61;
		--app-bg: var(--bg-page);
		--app-text: var(--text-primary);
		--app-muted-text: var(--text-secondary);
		--game-text-primary: var(--text-primary);
		--game-text-muted: var(--text-secondary);
		--game-text-soft: var(--text-muted);
		--game-text-on-accent: var(--accent-fg);
		--panel-bg: var(--bg-card);
		--panel-border: var(--hairline);
		--game-frame-bg: var(--bg-card);
		--game-frame-border: var(--hairline-strong);
		--game-frame-inner-border: var(--hairline);
		--game-mat-glow: transparent;
	}

	:global(html[data-theme="light"]) {
		/* Tinted neutral ramp (Light: Warm drafting paper) */
		--bg-deep: #efe9df;
		--bg-page: #f7f4ee;
		--bg-card: #fdfbf7;
		--bg-raised: #efe9df;
		--hairline: rgba(31, 27, 22, 0.09);
		--hairline-strong: rgba(31, 27, 22, 0.16);
		--text-primary: #1f1b16;
		--text-secondary: #5e554a;
		--text-muted: #6d6458;
		--accent: #c83e32;
		--accent-fg: #fdfbf7;
		--accent-soft: rgba(200, 62, 50, 0.1);
		--shadow-card: 0 1px 2px rgba(31, 27, 22, 0.05);
		--shadow-float: 0 8px 24px rgba(31, 27, 22, 0.08);

		--color-bittersweet: #c83e32;
		--color-illusion: #c83e32;
		--app-bg: var(--bg-page);
		--app-text: var(--text-primary);
		--app-muted-text: var(--text-secondary);
		--game-text-primary: var(--text-primary);
		--game-text-muted: var(--text-secondary);
		--game-text-soft: var(--text-muted);
		--game-text-on-accent: var(--accent-fg);
		--panel-bg: var(--bg-card);
		--panel-border: var(--hairline-strong);
		--game-frame-bg: var(--bg-card);
		--game-frame-border: var(--hairline-strong);
		--game-frame-inner-border: var(--hairline);
		--game-mat-glow: transparent;
	}

	:global(html, body) {
		margin: 0;
		padding: 0;
		background: var(--bg-page);
		font-family: var(--font-sans);
		color: var(--text-primary);
		-webkit-font-smoothing: antialiased;
		text-rendering: optimizeLegibility;
		caret-color: var(--accent);
	}

	:global(*) {
		box-sizing: border-box;
	}

	:global(::selection) {
		background: var(--accent-soft);
		color: var(--text-primary);
	}

	:global(:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	:global(*::-webkit-scrollbar) {
		width: 6px;
		height: 6px;
	}

	:global(*::-webkit-scrollbar-track) {
		background: transparent;
	}

	:global(*::-webkit-scrollbar-thumb) {
		background: var(--hairline-strong);
		border-radius: 999px;
	}

	.byline-bar {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		width: 100%;
		height: calc(var(--byline-height) + env(safe-area-inset-top, 0px));
		padding: env(safe-area-inset-top, 0px) 16px 0;
		flex-shrink: 0;
		background: var(--bg-deep);
		border-bottom: 1px solid var(--hairline);
		color: var(--text-muted);
		font-family: var(--font-mono);
		font-size: 12px;
		line-height: 1;
	}

	.byline-bar a {
		color: var(--text-secondary);
		text-decoration: underline;
		text-decoration-color: var(--hairline-strong);
		text-underline-offset: 3px;
		transition:
			color 150ms var(--ease-out),
			text-decoration-color 150ms var(--ease-out);
	}

	.byline-bar a:hover {
		color: var(--text-primary);
		text-decoration-color: var(--text-primary);
	}

	.theme-switcher {
		position: fixed;
		top: calc(var(--byline-height) + 12px);
		right: 16px;
		z-index: 900;
		display: inline-flex;
		gap: 4px;
		padding: 4px;
		background: var(--bg-card);
		border: 1px solid var(--hairline-strong);
		border-radius: 999px;
		box-shadow: var(--shadow-float);
	}

	.theme-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 28px;
		padding: 0 10px;
		border: none;
		border-radius: 999px;
		background: transparent;
		color: var(--text-muted);
		font-family: var(--font-sans);
		font-size: 12px;
		font-weight: 500;
		cursor: pointer;
		transition:
			background-color 150ms var(--ease-out),
			color 150ms var(--ease-out);
	}

	.theme-btn:hover {
		color: var(--text-primary);
	}

	.theme-btn.active {
		background: var(--text-primary);
		color: var(--bg-page);
	}

	.theme-btn svg {
		width: 14px;
		height: 14px;
		stroke-width: 1.5;
		flex-shrink: 0;
	}

	@media (max-width: 700px) {
		.theme-btn span {
			display: none;
		}

		.theme-btn {
			padding: 0 8px;
		}
	}
</style>
