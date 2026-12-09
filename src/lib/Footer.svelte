<script lang="ts">
	import { games, allHubs, getPlayAnchorText } from './games';
</script>

<footer class="seo-footer">
	<div class="footer-content">
		<h2>More Math Games</h2>
		<p>A free collection of interactive logic puzzles, abstract strategy games, and physics simulations designed for students, educators, and curious minds of all ages.</p>
		<nav aria-label="Game Categories">
			<ul class="hub-list">
				<li><a href="/">All Math Games</a></li>
				{#each allHubs as hub}
					<li><a href="/{hub.slug}">{hub.name}</a></li>
				{/each}
			</ul>
		</nav>
		<nav aria-label="All Games">
			<ul>
				{#each games as game}
					<li><a href="/games/{game.id}">{getPlayAnchorText(game)}</a></li>
				{/each}
			</ul>
		</nav>
	</div>
</footer>

<style>
	.seo-footer {
		width: 100%;
		background: var(--bg-deep);
		border-top: 1px solid var(--hairline);
		color: var(--text-muted);
		font-size: 13px;
	}

	.footer-content {
		padding: 36px 24px;
		max-width: 960px;
		margin: 0 auto;
		text-align: center;
	}

	.footer-content h2 {
		font-size: 16px;
		font-weight: 500;
		color: var(--text-primary);
		margin: 0 0 8px;
		letter-spacing: -0.01em;
	}

	.footer-content p {
		margin: 0 auto 20px;
		max-width: 60ch;
		line-height: 1.55;
		color: var(--text-secondary);
	}

	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px 16px;
	}

	ul.hub-list {
		margin-bottom: 16px;
		font-weight: 500;
	}

	li {
		margin: 0;
	}

	a {
		color: var(--text-muted);
		text-decoration: none;
		transition: color 150ms var(--ease-out);
	}

	a:hover {
		color: var(--accent);
	}
</style>
