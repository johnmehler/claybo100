<script lang="ts">
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import { quintOut } from 'svelte/easing';
	import Instructions from './Instructions.svelte';
	import InGameMenu from './InGameMenu.svelte';
	import GameOverMenu from './GameOverMenu.svelte';
	import { formatEmojiMeter, formatShareCard } from './share';

	let { onBack, registerActions } = $props<{ onBack: () => void, registerActions: any }>();
	let instructions: any;

	const SIZE = 4;
	let mode = $state<'regular' | 'serpentine'>('regular');
	let tiles = $state<number[]>([]);
	let initialTiles = $state<number[]>([]);
	let isWon = $state(false);
	let moves = $state(0);
	let currentRating = $derived.by(() => {
		if (moves < 80) return "GENIUS";
		if (moves <= 90) return "BRILLIANT";
		return "GREAT WORK";
	});

	type SolveResult = {
		path: number[];
		isOptimal: boolean;
	};

	// Solver and playback state
	let solutionPath = $state<number[]>([]);
	let optimalPath = $state<number[] | null>(null);
	let shufflePath = $state<number[]>([]);
	let isSolutionMode = $state(false);
	let isPlaying = $state(false);
	let isCalculating = $state(false);
	let currentStep = $state(0);
	let movesPerSecond = $state(5);
	let playbackInterval: any;

	function getTargetState() {
		if (mode === 'serpentine') {
			return [1, 2, 3, 4, 8, 7, 6, 5, 9, 10, 11, 12, 15, 14, 13, 0];
		}
		return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0];
	}

	function getManhattanDistance(board: number[]) {
		let distance = 0;
		const target = getTargetState();
		const targetIndices = new Array(16);
		for (let i = 0; i < 16; i++) {
			targetIndices[target[i]] = i;
		}

		// Manhattan Distance
		for (let i = 0; i < board.length; i++) {
			const val = board[i];
			if (val === 0) continue;
			const targetIdx = targetIndices[val];
			const targetRow = Math.floor(targetIdx / SIZE);
			const targetCol = targetIdx % SIZE;
			const currentRow = Math.floor(i / SIZE);
			const currentCol = i % SIZE;
			distance += Math.abs(targetRow - currentRow) + Math.abs(targetCol - currentCol);
		}

		// Linear Conflict (Rows)
		for (let r = 0; r < SIZE; r++) {
			for (let c1 = 0; c1 < SIZE; c1++) {
				for (let c2 = c1 + 1; c2 < SIZE; c2++) {
					const val1 = board[r * SIZE + c1];
					const val2 = board[r * SIZE + c2];
					if (val1 === 0 || val2 === 0) continue;
					
					const t1 = targetIndices[val1];
					const t2 = targetIndices[val2];
					const tr1 = Math.floor(t1 / SIZE);
					const tr2 = Math.floor(t2 / SIZE);
					
					if (tr1 === r && tr2 === r) {
						const tc1 = t1 % SIZE;
						const tc2 = t2 % SIZE;
						if (tc1 > tc2) distance += 2;
					}
				}
			}
		}

		// Linear Conflict (Columns)
		for (let c = 0; c < SIZE; c++) {
			for (let r1 = 0; r1 < SIZE; r1++) {
				for (let r2 = r1 + 1; r2 < SIZE; r2++) {
					const val1 = board[r1 * SIZE + c];
					const val2 = board[r2 * SIZE + c];
					if (val1 === 0 || val2 === 0) continue;
					
					const t1 = targetIndices[val1];
					const t2 = targetIndices[val2];
					const tc1 = t1 % SIZE;
					const tc2 = t2 % SIZE;
					
					if (tc1 === c && tc2 === c) {
						const tr1 = Math.floor(t1 / SIZE);
						const tr2 = Math.floor(t2 / SIZE);
						if (tr1 > tr2) distance += 2;
					}
				}
			}
		}

		return distance;
	}

	function solvePuzzle(): SolveResult {
		const startBoard = [...initialTiles];
		const path: number[] = [];
		const limit = 100;
		const MAX_NODES = 500000;
		const MAX_TIME_MS = 3000;
		
		let nodesExplored = 0;
		let startTime = Date.now();
		let threshold = getManhattanDistance(startBoard);
		
		function idaSearch(board: number[], g: number, threshold: number, lastEmpty: number): number | "found" | "timeout" {
			nodesExplored++;
			if (nodesExplored > MAX_NODES || (nodesExplored % 1000 === 0 && Date.now() - startTime > MAX_TIME_MS)) {
				return "timeout";
			}

			const h = getManhattanDistance(board);
			const f = g + h;
			if (f > threshold) return f;
			if (h === 0) return "found";
			
			let min = Infinity;
			const emptyIdx = board.indexOf(0);
			const neighbors = getNeighbors(emptyIdx);
			
			for (const nextEmpty of neighbors) {
				if (nextEmpty === lastEmpty) continue;
				
				// Move
				const nextBoard = [...board];
				[nextBoard[emptyIdx], nextBoard[nextEmpty]] = [nextBoard[nextEmpty], nextBoard[emptyIdx]];
				
				path.push(nextEmpty);
				const result = idaSearch(nextBoard, g + 1, threshold, emptyIdx);
				if (result === "found") return "found";
				if (result === "timeout") return "timeout";
				if (result < min) min = result;
				path.pop();
			}
			return min;
		}

		while (threshold <= limit) {
			const result = idaSearch(startBoard, 0, threshold, -1);
			if (result === "found") return { path: [...path], isOptimal: true };
			if (result === "timeout" || result === Infinity) break;
			threshold = result;
		}
		
		// Fallback: If optimal fails or times out, use the reverse of the shuffle path
		// It's not optimal, but it's guaranteed to work.
		return { path: [...shufflePath].reverse(), isOptimal: false };
	}

	function enterSolutionMode() {
		if (isSolutionMode || isCalculating) return;

		if (!optimalPath || optimalPath.length === 0) {
			alert("Exact optimal path is unavailable for this shuffle.");
			return;
		}

		// Reset to beginning of solution
		tiles = [...initialTiles];
		moves = 0;
		isWon = false;
		solutionPath = [...optimalPath];
		currentStep = 0;
		isSolutionMode = true;
		startAutoPlayback();
	}

	function startAutoPlayback() {
		if (isPlaying) return;
		isPlaying = true;
		runPlaybackStep();
	}

	function runPlaybackStep() {
		if (!isPlaying || currentStep >= solutionPath.length) {
			pausePlayback();
			return;
		}
		
		stepForward();
		playbackInterval = setTimeout(runPlaybackStep, 1000 / movesPerSecond);
	}

	function pausePlayback() {
		isPlaying = false;
		if (playbackInterval) clearTimeout(playbackInterval);
	}

	function stepForward() {
		if (currentStep >= solutionPath.length) return;
		const targetIndex = solutionPath[currentStep];
		move(targetIndex, true);
		currentStep++;
	}

	function stepBackward() {
		if (currentStep <= 0) return;
		
		pausePlayback();
		currentStep--;
		
		// Move empty tile to previous position
		let prevEmptyIdx: number;
		if (currentStep === 0) {
			prevEmptyIdx = initialTiles.indexOf(0);
		} else {
			prevEmptyIdx = solutionPath[currentStep - 1];
		}
		
		move(prevEmptyIdx, true);
		// Reset moves count because move() increments it
		moves -= 2; 
		if (moves < 0) moves = 0;
	}

	function exitSolutionMode() {
		pausePlayback();
		isSolutionMode = false;
		// If they exit, we show game won if they were at the end
		if (currentStep >= solutionPath.length) {
			isWon = true;
		}
	}

	function initGame(newShuffle = true) {
		pausePlayback();
		isSolutionMode = false;
		if (newShuffle || initialTiles.length === 0) {
			let newTiles = [...getTargetState()];
			let emptyIndex = newTiles.indexOf(0);
			let lastMove = -1;
			const sPath: number[] = [];
			for (let i = 0; i < 100; i++) {
				const neighbors = getNeighbors(emptyIndex);
				const validNeighbors = neighbors.filter(n => n !== lastMove);
				const movePool = validNeighbors.length > 0 ? validNeighbors : neighbors;
				const randomNeighbor = movePool[Math.floor(Math.random() * movePool.length)];
				[newTiles[emptyIndex], newTiles[randomNeighbor]] = [newTiles[randomNeighbor], newTiles[emptyIndex]];
				
				// Record the move of the EMPTY tile (which tile was swapped into the empty space)
				sPath.push(emptyIndex);
				
				lastMove = emptyIndex;
				emptyIndex = randomNeighbor;
			}
			initialTiles = [...newTiles];
			tiles = newTiles;
			shufflePath = sPath;
			optimalPath = null;
			
			// No target/optimal number shown in UI.
		} else {
			tiles = [...initialTiles];
		}
		isWon = false;
		moves = 0;
	}

	initGame();

	function getShareText() {
		const modeLabel = mode === 'serpentine' ? 'Serpentine' : '15-Puzzle';
		const optLen = optimalPath?.length;
		const ratio = optLen ? Math.min(1, optLen / Math.max(1, moves)) : moves < 80 ? 1 : moves <= 90 ? 0.8 : 0.6;
		return formatShareCard({
			gameId: 'sliding-tiles',
			header: `🧩 Sliding Tiles (${modeLabel})`,
			lines: [
				`${moves} moves${optLen ? ` (optimal ${optLen})` : ''} • ${currentRating} 🏆`,
				formatEmojiMeter(ratio, 5, '🟩', '⬜')
			]
		});
	}

	$effect(() => {
		registerActions({
			newShuffle: () => initGame(true),
			help: () => instructions.open(),
			share: () => (isWon ? getShareText() : '')
		});

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
			const key = e.key.toLowerCase();
			if (key === 'r') {
				initGame(false);
			} else if (key === 'n') {
				initGame(true);
			}
		};
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	});

	function getNeighbors(index: number) {
		const neighbors = [];
		const row = Math.floor(index / SIZE);
		const col = index % SIZE;
		if (row > 0) neighbors.push(index - SIZE);
		if (row < SIZE - 1) neighbors.push(index + SIZE);
		if (col > 0) neighbors.push(index - 1);
		if (col < SIZE - 1) neighbors.push(index + 1);
		return neighbors;
	}

	function move(index: number, force = false) {
		if ((isWon || isSolutionMode) && !force) return;
		const emptyIndex = tiles.indexOf(0);
		const neighbors = getNeighbors(index);
		if (neighbors.includes(emptyIndex)) {
			const newTiles = [...tiles];
			[newTiles[emptyIndex], newTiles[index]] = [newTiles[index], newTiles[emptyIndex]];
			tiles = newTiles;
			moves++;
			checkWin();
		}
	}

	function checkWin() {
		const target = getTargetState();
		for (let i = 0; i < tiles.length; i++) {
			if (tiles[i] !== target[i]) return;
		}
		isWon = true;
	}
</script>

<div id="sliding-tiles-game" class="game-inner">
	<Instructions bind:this={instructions} gameId="sliding_tiles" title="Sliding Tiles">
		<p><strong>Goal:</strong> Order the numbered tiles from 1 to 15.</p>
		<p>Click a tile adjacent to the empty space to slide it into the empty space. Arrange them in numerical order with the empty space at the bottom right.</p>
		<p><strong>Shortcuts:</strong> Press <strong>R</strong> to restart the current puzzle, or <strong>N</strong> for a new shuffle.</p>
	</Instructions>

	<div class="board-wrapper">
		<div class="game-stats">
			<div class="stat">
				<span class="label">MODE</span>
				<select class="mode-select" bind:value={mode} onchange={() => initGame(true)}>
					<option value="regular">REGULAR</option>
					<option value="serpentine">SERPENTINE</option>
				</select>
			</div>
			<div class="stat">
				<span class="label">MOVES</span>
				<span class="value">{moves}</span>
			</div>
			<button class="reshuffle-btn" onclick={() => initGame(true)}>RESHUFFLE</button>
			{#if isWon}
				<div class="stat" transition:fade>
					<span class="label">RATING</span>
					<span class="value rating-value">{currentRating}</span>
				</div>
			{/if}
		</div>
		<div id="sliding-board-container" class="board-container">
			<div id="sliding-grid" class="grid">
				{#each tiles as tile, index (tile)}
					<div
						id="tile-{tile}"
						animate:flip={{ duration: 300, easing: quintOut }}
						class="tile {tile === 0 ? 'empty' : ''}"
						role="button"
						tabindex={tile === 0 ? -1 : 0}
						onclick={() => move(index)}
						onkeydown={(e) => e.key === 'Enter' && move(index)}
					>
						{tile !== 0 ? tile : ''}
					</div>
				{/each}
			</div>
			{#if isWon}
				<div class="completion-overlay" transition:fade></div>
			{/if}
		</div>
	</div>

	<div class="bottom-bar">
		{#if isCalculating}
			<div class="calculating-indicator" transition:fade>
				<span class="pulse">CALCULATING OPTIMAL PATH...</span>
			</div>
		{:else if isSolutionMode}
			<div class="playback-controls" transition:fade>
				<div class="playback-toolbar">
					<button class="tool-btn" onclick={stepBackward} disabled={currentStep === 0} title="Backward">
						<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/></svg>
					</button>
					
					{#if isPlaying}
						<button class="tool-btn main" onclick={pausePlayback} title="Pause">
							<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
						</button>
					{:else}
						<button class="tool-btn main" onclick={startAutoPlayback} disabled={currentStep >= solutionPath.length} title="Play">
							<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
						</button>
					{/if}

					<button class="tool-btn" onclick={stepForward} disabled={currentStep >= solutionPath.length} title="Forward">
						<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M13 6v12l8.5-6L13 6zM4 6v12l8.5-6L4 6z"/></svg>
					</button>

					<div class="divider"></div>
					
					<button class="tool-btn exit" onclick={exitSolutionMode} title="Exit Solution">
						<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
					</button>
				</div>
				
				<div class="speed-control">
					<span class="speed-label">SPEED: {movesPerSecond} M/S • STEP {currentStep}/{solutionPath.length}</span>
					<input type="range" min="1" max="20" bind:value={movesPerSecond} class="speed-slider" />
				</div>
			</div>
		{:else if isWon}
			<GameOverMenu
				onPlayAgain={initGame}
				onMenu={onBack}
				onShowOptimal={optimalPath ? enterSolutionMode : undefined}
				shareText={getShareText}
				shareTitle="Sliding Tiles | onlinemath.games"
				gameId="sliding-tiles"
				delay={800}
			/>
		{/if}
	</div>
</div>


<style>
	.game-inner {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		color: var(--game-text-primary);
		--sliding-pad-bg: rgba(255, 255, 255, 0.02);
		--sliding-pad-border: rgba(255, 255, 255, 0.08);
		--sliding-pad-inset-shadow: rgba(0, 0, 0, 0.5);
	}

	:global(html[data-theme='light']) .game-inner {
		--sliding-pad-bg: rgba(255, 245, 228, 0.9);
		--sliding-pad-border: rgba(120, 94, 62, 0.24);
		--sliding-pad-inset-shadow: rgba(123, 94, 58, 0.2);
	}

	.board-wrapper {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		width: 100%;
		padding: 1vmin 2vmin;
		box-sizing: border-box;
		overflow: hidden;
	}

	.game-stats {
		display: flex;
		justify-content: center;
		align-items: end;
		gap: 8vmin;
		margin-bottom: 2vmin;
		width: 100%;
		position: relative;
	}

	.reshuffle-btn {
		position: absolute;
		right: 0;
		top: 50%;
		transform: translateY(-50%);
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		color: var(--app-text);
		padding: 1vmin 2.5vmin;
		border-radius: 1.5vmin;
		cursor: pointer;
		font-weight: 900;
		font-size: 1.8vmin;
		transition: all 0.2s;
	}

	.reshuffle-btn:hover {
		background: color-mix(in srgb, var(--panel-bg) 85%, var(--app-text) 15%);
	}

	.stat {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.stat .label {
		font-size: 1.4vmin;
		color: var(--game-text-soft);
		font-weight: 800;
		letter-spacing: 0.2vmin;
		text-transform: uppercase;
	}

	.stat .value {
		font-size: 5vmin;
		font-weight: 900;
		color: var(--app-text);
	}

	.mode-select {
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		color: var(--app-text);
		padding: 0.5vmin 1vmin;
		border-radius: 1vmin;
		font-weight: 800;
		font-size: 1.8vmin;
		outline: none;
		cursor: pointer;
		margin-top: 0.5vmin;
	}

	.bottom-bar {
		height: 10vmin;
		display: flex;
		justify-content: center;
		align-items: center;
		width: 100%;
	}

	.board-container {
		width: min(75vmin, calc(100vw - 6vmin), calc(100dvh - 40vmin), calc(100% - 2vmin));
		aspect-ratio: 1 / 1;
		height: auto;
		max-width: 100%;
		max-height: calc(100% - 2vmin);
		box-sizing: border-box;
		padding: 1.5vmin;
		background: var(--sliding-pad-bg);
		border: 1px solid var(--sliding-pad-border);
		border-radius: 3vmin;
		box-shadow: inset 0 2px 20px var(--sliding-pad-inset-shadow);
		position: relative;
		overflow: hidden;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		grid-template-rows: repeat(4, 1fr);
		gap: 1vmin;
		width: 100%;
		height: 100%;
	}

	.tile {
		display: flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 1 / 1;
		font-size: 5vmin;
		font-weight: 800;
		border-radius: 1vmin;
		background: var(--color-bittersweet);
		color: var(--game-text-on-accent);
		cursor: pointer;
		user-select: none;
		transition: background 0.2s, filter 0.2s;
	}
	.stat .value.rating-value {
		font-size: 3.5vmin;
		color: var(--color-bittersweet);
		text-shadow: 0 0 15px rgba(255, 110, 97, 0.4);
	}

	.tile:hover:not(.empty) {
		background: color-mix(in srgb, var(--panel-bg) 85%, var(--app-text) 15%);
		filter: brightness(1.1);
	}
	.tile:active:not(.empty) {
		filter: brightness(0.9);
	}

	.empty {
		background: transparent;
		cursor: default;
	}

	.completion-overlay {
		position: absolute;
		top: 0;
		left: -150%;
		width: 150%;
		height: 100%;
		background: rgba(255, 255, 255, 0.3);
		transform: skewX(-25deg);
		animation: swoosh 0.8s ease-in-out forwards;
		pointer-events: none;
		z-index: 20;
	}

	@keyframes swoosh {
		0% { left: -150%; }
		100% { left: 150%; }
	}

	.playback-controls {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.2vmin;
		background: rgba(15, 23, 42, 0.8);
		padding: 1.5vmin 3vmin;
		border-radius: 2.5vmin;
		border: 1px solid rgba(255, 255, 255, 0.1);
		backdrop-filter: blur(20px);
		box-shadow: 0 10px 40px rgba(0,0,0,0.4);
	}

	.playback-toolbar {
		display: flex;
		align-items: center;
		gap: 1.5vmin;
	}

	.tool-btn {
		background: transparent;
		border: none;
		color: var(--game-text-muted);
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1vmin;
		border-radius: 1vmin;
		transition: all 0.2s;
	}

	.tool-btn:hover:not(:disabled) {
		background: rgba(255,255,255,0.1);
		color: var(--game-text-primary);
	}

	.tool-btn:disabled {
		opacity: 0.2;
		cursor: default;
	}

	.tool-btn.main {
		background: var(--color-bittersweet);
		color: var(--game-text-on-accent);
		padding: 1.2vmin;
		border-radius: 50%;
		box-shadow: 0 4px 12px rgba(255, 110, 97, 0.3);
	}

	.tool-btn.main:hover {
		transform: scale(1.1);
		background: var(--app-text);
	}

	.tool-btn.exit {
		color: var(--game-text-soft);
	}

	.tool-btn.exit:hover {
		color: var(--color-bittersweet);
	}

	.divider {
		width: 1px;
		height: 3vmin;
		background: rgba(255,255,255,0.1);
		margin: 0 1vmin;
	}

	.speed-control {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5vmin;
		width: 35vmin;
	}

	.speed-label {
		font-size: 1.1vmin;
		font-weight: 800;
		color: var(--game-text-soft);
		letter-spacing: 0.1vmin;
	}

	.speed-slider {
		width: 100%;
		accent-color: var(--color-bittersweet);
		cursor: pointer;
		height: 0.4vmin;
	}

	.calculating-indicator {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--app-text);
		font-weight: 900;
		font-size: 2vmin;
		letter-spacing: 0.3vmin;
	}

	.pulse {
		animation: pulse 1.5s infinite ease-in-out;
	}

	@keyframes pulse {
		0%, 100% { opacity: 0.4; transform: scale(0.98); }
		50% { opacity: 1; transform: scale(1); }
	}
</style>
