<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import Instructions from './Instructions.svelte';
	import ShareButton from './ShareButton.svelte';
	import { formatEmojiMeter, formatShareCard } from './share';

	type TrigMode = 'unit-circle' | 'radians' | 'identities' | 'mixed';
	type Difficulty = 'easy' | 'medium' | 'hard';
	type Format = 'sprint' | 'fifteen';

	type Question = {
		prompt: string;
		sublabel: string;
		answer: string;
		choices: string[];
		angleDeg?: number;
	};

	type MissedItem = {
		question: string;
		yourAnswer: string;
		correctAnswer: string;
	};

	let {
		onBack,
		registerActions,
		gameId = 'trig'
	} = $props<{
		onBack?: () => void;
		registerActions?: (actions: {
			restart?: (() => void) | null;
			newShuffle?: (() => void) | null;
			help?: (() => void) | null;
			share?: (() => string) | null;
		}) => void;
		gameId?: string;
	}>();

	let instructions = $state<{ open: () => void } | null>(null);
	let mode = $state<TrigMode>('mixed');
	let difficulty = $state<Difficulty>('medium');
	let format = $state<Format>('sprint');
	let showCircle = $state(true);
	let phase = $state<'playing' | 'done'>('playing');

	let currentQuestion = $state<Question>({
		prompt: 'sin(π/6)',
		sublabel: 'Unit Circle',
		answer: '1/2',
		choices: ['1/2', '√3/2', '√2/2', '0'],
		angleDeg: 30
	});
	let solved = $state(0);
	let attempts = $state(0);
	let streak = $state(0);
	let bestStreak = $state(0);
	let missed = $state<MissedItem[]>([]);

	let worksheetQuestions = $state<Question[]>([]);
	let worksheetSelected = $state<(string | null)[]>([]);
	let activeRow = $state(0);
	let lastCorrection = $state<string | null>(null);

	let timeLeft = $state(60);
	let elapsedMs = $state(0);
	let startTimestamp = 0;
	let timerHandle: ReturnType<typeof setInterval> | null = null;

	let feedback = $state<'none' | 'correct' | 'wrong'>('none');
	let feedbackTimeout: ReturnType<typeof setTimeout> | null = null;
	let isNewBest = $state(false);
	let bestRecord = $state<number | null>(null);

	const TOTAL_QUESTIONS = 15;
	const SPRINT_SECONDS = 60;

	interface UnitEntry {
		deg: number;
		rad: string;
		sin: string;
		cos: string;
		tan: string;
	}

	const UNIT_CIRCLE: UnitEntry[] = [
		{ deg: 0, rad: '0', sin: '0', cos: '1', tan: '0' },
		{ deg: 30, rad: 'π/6', sin: '1/2', cos: '√3/2', tan: '√3/3' },
		{ deg: 45, rad: 'π/4', sin: '√2/2', cos: '√2/2', tan: '1' },
		{ deg: 60, rad: 'π/3', sin: '√3/2', cos: '1/2', tan: '√3' },
		{ deg: 90, rad: 'π/2', sin: '1', cos: '0', tan: 'undef' },
		{ deg: 120, rad: '2π/3', sin: '√3/2', cos: '−1/2', tan: '−√3' },
		{ deg: 135, rad: '3π/4', sin: '√2/2', cos: '−√2/2', tan: '−1' },
		{ deg: 150, rad: '5π/6', sin: '1/2', cos: '−√3/2', tan: '−√3/3' },
		{ deg: 180, rad: 'π', sin: '0', cos: '−1', tan: '0' },
		{ deg: 210, rad: '7π/6', sin: '−1/2', cos: '−√3/2', tan: '√3/3' },
		{ deg: 225, rad: '5π/4', sin: '−√2/2', cos: '−√2/2', tan: '1' },
		{ deg: 240, rad: '4π/3', sin: '−√3/2', cos: '−1/2', tan: '√3' },
		{ deg: 270, rad: '3π/2', sin: '−1', cos: '0', tan: 'undef' },
		{ deg: 300, rad: '5π/3', sin: '−√3/2', cos: '1/2', tan: '−√3' },
		{ deg: 315, rad: '7π/4', sin: '−√2/2', cos: '√2/2', tan: '−1' },
		{ deg: 330, rad: '11π/6', sin: '−1/2', cos: '√3/2', tan: '−√3/3' }
	];

	const SIN_COS_POOL = ['0', '1', '−1', '1/2', '−1/2', '√2/2', '−√2/2', '√3/2', '−√3/2'];
	const TAN_POOL = ['0', '1', '−1', '√3', '−√3', '√3/3', '−√3/3', 'undef'];

	function negateVal(v: string): string {
		if (v === '0' || v === 'undef') return v;
		return v.startsWith('−') ? v.slice(1) : `−${v}`;
	}

	function randInt(min: number, max: number) {
		return Math.floor(Math.random() * (max - min + 1)) + min;
	}

	function shuffle<T>(arr: T[]): T[] {
		const copy = [...arr];
		for (let i = copy.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[copy[i], copy[j]] = [copy[j], copy[i]];
		}
		return copy;
	}

	function makeChoices(correct: string, pool: string[]): string[] {
		const picked = [correct];
		for (const item of shuffle(pool)) {
			if (!picked.includes(item)) picked.push(item);
			if (picked.length === 4) break;
		}
		return shuffle(picked);
	}

	function genUnitCircle(diff: Difficulty): Question {
		const entries = diff === 'easy' ? UNIT_CIRCLE.slice(0, 5) : UNIT_CIRCLE;
		const entry = entries[randInt(0, entries.length - 1)];
		const fns: ('sin' | 'cos' | 'tan')[] = diff === 'easy' ? ['sin', 'cos'] : ['sin', 'cos', 'tan'];
		const fn = fns[randInt(0, fns.length - 1)];
		const angleLabel = diff === 'easy' ? `${entry.deg}°` : entry.rad;
		const answer = entry[fn];

		const smartPool: string[] = [];
		if (fn === 'sin' || fn === 'cos') {
			const other = fn === 'sin' ? entry.cos : entry.sin;
			smartPool.push(negateVal(answer), other, negateVal(other));
			smartPool.push(...shuffle(SIN_COS_POOL));
		} else {
			smartPool.push(negateVal(answer));
			if (answer.includes('√3/3')) smartPool.push(answer.replace('√3/3', '√3'));
			else if (answer.includes('√3')) smartPool.push(`${answer}/3`);
			smartPool.push(...shuffle(TAN_POOL));
		}

		return {
			prompt: `${fn}(${angleLabel})`,
			sublabel: 'Unit Circle',
			answer,
			choices: makeChoices(answer, smartPool),
			angleDeg: entry.deg
		};
	}

	function genRadians(diff: Difficulty): Question {
		const entries = diff === 'easy' ? UNIT_CIRCLE.slice(0, 5) : UNIT_CIRCLE;
		const entry = entries[randInt(0, entries.length - 1)];
		const toRad = randInt(0, 1) === 0;
		if (toRad) {
			return {
				prompt: `${entry.deg}° in radians`,
				sublabel: 'Angle Conversion',
				answer: entry.rad,
				choices: makeChoices(
					entry.rad,
					entries.map((e) => e.rad)
				)
			};
		}
		return {
			prompt: `${entry.rad} rad in degrees`,
			sublabel: 'Angle Conversion',
			answer: `${entry.deg}°`,
			choices: makeChoices(
				`${entry.deg}°`,
				entries.map((e) => `${e.deg}°`)
			)
		};
	}

	function genIdentities(diff: Difficulty): Question {
		const easyPool: [string, string, string[]][] = [
			['sin²θ + cos²θ', '1', ['0', '2', 'tan²θ']],
			['sin(θ) / cos(θ)', 'tan θ', ['cot θ', 'sec θ', '1']],
			['cos(θ) / sin(θ)', 'cot θ', ['tan θ', 'csc θ', 'sec θ']],
			['1 / sin(θ)', 'csc θ', ['sec θ', 'cot θ', 'cos θ']],
			['1 / cos(θ)', 'sec θ', ['csc θ', 'cot θ', 'tan θ']],
			['1 / tan(θ)', 'cot θ', ['sec θ', 'csc θ', '−tan θ']],
			['cos(−θ)', 'cos θ', ['−cos θ', 'sin θ', '−sin θ']],
			['sin(−θ)', '−sin θ', ['sin θ', 'cos θ', '−cos θ']]
		];
		const mediumPool: [string, string, string[]][] = [
			...easyPool,
			['1 + tan²θ', 'sec²θ', ['csc²θ', '1', 'cot²θ']],
			['1 + cot²θ', 'csc²θ', ['sec²θ', 'tan²θ', '1']],
			['sin(2θ)', '2 sin θ cos θ', ['sin²θ − cos²θ', '2 sin θ', 'cos²θ − sin²θ']],
			['cos(2θ)', 'cos²θ − sin²θ', ['2 sin θ cos θ', 'sin²θ + cos²θ', '2 cos²θ']],
			['tan(−θ)', '−tan θ', ['tan θ', 'cot θ', '−cot θ']],
			['sin(π/2 − θ)', 'cos θ', ['−cos θ', 'sin θ', '−sin θ']],
			['cos(π/2 − θ)', 'sin θ', ['−sin θ', 'cos θ', '−cos θ']],
			['arcsin(1/2)', 'π/6', ['π/3', 'π/4', 'π/2']],
			['arccos(0)', 'π/2', ['0', 'π', 'π/4']],
			['arctan(1)', 'π/4', ['π/6', 'π/3', '0']]
		];
		const hardPool: [string, string, string[]][] = [
			...mediumPool.slice(6),
			['sin(π − θ)', 'sin θ', ['−sin θ', 'cos θ', '−cos θ']],
			['cos(π − θ)', '−cos θ', ['cos θ', 'sin θ', '−sin θ']],
			['tan(2θ)', '2 tan θ / (1 − tan²θ)', ['2 tan θ / (1 + tan²θ)', '2 tan θ', 'tan²θ − 1']],
			['arcsin(−1/2)', '−π/6', ['−π/3', '5π/6', '7π/6']],
			['arccos(−1/2)', '2π/3', ['−π/3', 'π/3', '5π/6']],
			['arctan(√3)', 'π/3', ['π/6', 'π/4', 'π/2']],
			['arcsin(√3/2)', 'π/3', ['π/6', 'π/4', '2π/3']]
		];
		const pool = diff === 'easy' ? easyPool : diff === 'medium' ? mediumPool : hardPool;
		const [prompt, answer, dist] = pool[randInt(0, pool.length - 1)];
		return {
			prompt,
			sublabel: 'Identities & Inverse',
			answer,
			choices: makeChoices(answer, dist)
		};
	}

	function generateQuestion(m: TrigMode, d: Difficulty, prevPrompt?: string): Question {
		for (let i = 0; i < 8; i++) {
			const picked: Exclude<TrigMode, 'mixed'> =
				m === 'mixed'
					? (['unit-circle', 'radians', 'identities'] as const)[randInt(0, 2)]
					: m;
			const q =
				picked === 'unit-circle'
					? genUnitCircle(d)
					: picked === 'radians'
						? genRadians(d)
						: genIdentities(d);
			if (q.prompt !== prevPrompt) return q;
		}
		return genUnitCircle(d);
	}

	function bestStorageKey(m: TrigMode, f: Format, d: Difficulty) {
		return `trig_best_${m}_${f}_${d}`;
	}

	function loadBestRecord() {
		if (typeof localStorage === 'undefined') {
			bestRecord = null;
			return;
		}
		const raw = localStorage.getItem(bestStorageKey(mode, format, difficulty));
		if (!raw) {
			bestRecord = null;
			return;
		}
		const parsed = Number(raw);
		bestRecord = Number.isFinite(parsed) ? parsed : null;
	}

	function saveBestRecord(val: number) {
		bestRecord = val;
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(bestStorageKey(mode, format, difficulty), String(val));
		}
	}

	function clearTimers() {
		if (timerHandle) {
			clearInterval(timerHandle);
			timerHandle = null;
		}
		if (feedbackTimeout) {
			clearTimeout(feedbackTimeout);
			feedbackTimeout = null;
		}
	}

	function startDrill() {
		clearTimers();
		solved = 0;
		attempts = 0;
		streak = 0;
		bestStreak = 0;
		missed = [];
		feedback = 'none';
		lastCorrection = null;
		isNewBest = false;
		phase = 'playing';
		timeLeft = SPRINT_SECONDS;
		elapsedMs = 0;
		loadBestRecord();

		if (format === 'fifteen') {
			const list: Question[] = [];
			for (let i = 0; i < TOTAL_QUESTIONS; i++) {
				list.push(generateQuestion(mode, difficulty, list[i - 1]?.prompt));
			}
			worksheetQuestions = list;
			worksheetSelected = Array(TOTAL_QUESTIONS).fill(null);
			activeRow = 0;
		} else {
			currentQuestion = generateQuestion(mode, difficulty);
		}

		startTimestamp = performance.now();

		timerHandle = setInterval(() => {
			if (phase !== 'playing') return;
			const now = performance.now();
			elapsedMs = now - startTimestamp;
			if (format === 'sprint') {
				const remaining = Math.max(0, SPRINT_SECONDS - Math.floor(elapsedMs / 1000));
				timeLeft = remaining;
				if (remaining <= 0) {
					finishDrill();
				}
			}
		}, 100);
	}

	function gradeWorksheet() {
		if (phase !== 'playing' || format !== 'fifteen') return;
		let correctCount = 0;
		let curStreak = 0;
		let maxStreak = 0;
		const missedList: MissedItem[] = [];

		worksheetQuestions.forEach((q, idx) => {
			const picked = worksheetSelected[idx];
			if (picked === q.answer) {
				correctCount += 1;
				curStreak += 1;
				if (curStreak > maxStreak) maxStreak = curStreak;
			} else {
				curStreak = 0;
				missedList.push({
					question: q.prompt,
					yourAnswer: picked ?? 'Blank',
					correctAnswer: q.answer
				});
			}
		});

		solved = correctCount;
		attempts = TOTAL_QUESTIONS;
		streak = curStreak;
		bestStreak = maxStreak;
		missed = missedList;
		finishDrill();
	}

	function selectWorksheetChoice(idx: number, choice: string) {
		if (phase !== 'playing' || format !== 'fifteen') return;
		worksheetSelected[idx] = choice;
		if (idx < TOTAL_QUESTIONS - 1) {
			activeRow = idx + 1;
		} else {
			activeRow = idx;
		}
	}

	function finishDrill() {
		clearTimers();
		elapsedMs = performance.now() - startTimestamp;
		phase = 'done';

		if (format === 'sprint') {
			if (solved > 0 && (bestRecord === null || solved > bestRecord)) {
				saveBestRecord(solved);
				isNewBest = true;
			}
		} else {
			const finalSec = Math.round(elapsedMs / 100) / 10;
			if (solved >= TOTAL_QUESTIONS && (bestRecord === null || finalSec < bestRecord)) {
				saveBestRecord(finalSec);
				isNewBest = true;
			}
		}
	}

	function triggerFeedback(kind: 'correct' | 'wrong') {
		feedback = kind;
		if (feedbackTimeout) clearTimeout(feedbackTimeout);
		feedbackTimeout = setTimeout(() => {
			feedback = 'none';
		}, 260);
	}

	function selectChoice(choice: string) {
		if (phase !== 'playing') return;
		attempts += 1;
		if (choice === currentQuestion.answer) {
			solved += 1;
			streak += 1;
			if (streak > bestStreak) bestStreak = streak;
			lastCorrection = null;
			triggerFeedback('correct');
			currentQuestion = generateQuestion(mode, difficulty, currentQuestion.prompt);
		} else {
			streak = 0;
			lastCorrection = `${currentQuestion.prompt} = ${currentQuestion.answer}`;
			triggerFeedback('wrong');
			missed = [
				...missed,
				{
					question: currentQuestion.prompt,
					yourAnswer: choice,
					correctAnswer: currentQuestion.answer
				}
			];
			currentQuestion = generateQuestion(mode, difficulty, currentQuestion.prompt);
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (phase !== 'playing') return;
		if (format === 'fifteen') {
			const idx = ['1', '2', '3', '4'].indexOf(e.key);
			const q = worksheetQuestions[activeRow];
			if (idx !== -1 && q?.choices[idx]) {
				e.preventDefault();
				selectWorksheetChoice(activeRow, q.choices[idx]);
			} else if (e.key === 'Enter') {
				e.preventDefault();
				if (activeRow < TOTAL_QUESTIONS - 1) {
					activeRow += 1;
				} else {
					gradeWorksheet();
				}
			} else if (e.key === 'Tab') {
				e.preventDefault();
				if (e.shiftKey) {
					activeRow = Math.max(0, activeRow - 1);
				} else {
					activeRow = Math.min(TOTAL_QUESTIONS - 1, activeRow + 1);
				}
			} else if (e.key === 'ArrowDown') {
				e.preventDefault();
				activeRow = Math.min(TOTAL_QUESTIONS - 1, activeRow + 1);
			} else if (e.key === 'ArrowUp') {
				e.preventDefault();
				activeRow = Math.max(0, activeRow - 1);
			}
			return;
		}

		const idx = ['1', '2', '3', '4'].indexOf(e.key);
		if (idx !== -1 && currentQuestion.choices[idx]) {
			e.preventDefault();
			selectChoice(currentQuestion.choices[idx]);
		}
	}

	function formatTime(ms: number) {
		const totalSec = ms / 1000;
		const mins = Math.floor(totalSec / 60);
		const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
		return mins > 0 ? `${mins}:${secs}` : `${secs}s`;
	}

	function formatCountdown(sec: number) {
		const m = Math.floor(sec / 60);
		const s = sec % 60;
		return `${m}:${String(s).padStart(2, '0')}`;
	}

	const accuracy = $derived(attempts > 0 ? Math.round((solved / attempts) * 100) : 100);
	const ratePerMin = $derived(
		elapsedMs > 500 ? Math.round((solved / (elapsedMs / 60000)) * 10) / 10 : 0
	);
	const pointPos = $derived.by(() => {
		const deg = currentQuestion.angleDeg;
		if (deg === undefined) return null;
		const rad = (deg * Math.PI) / 180;
		return {
			x: 60 + 44 * Math.cos(rad),
			y: 60 - 44 * Math.sin(rad)
		};
	});

	$effect(() => {
		const _id = gameId;
		untrack(() => startDrill());
	});

	function getShareText() {
		const modeLabel = mode === 'unit-circle' ? 'Unit Circle' : mode.charAt(0).toUpperCase() + mode.slice(1);
		const diffLabel = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
		return formatShareCard({
			gameId: gameId || 'trig',
			header: `📐 Trigonometry: ${modeLabel} (${diffLabel})`,
			lines: [
				`${solved} solved • ${accuracy}% accuracy • ${ratePerMin}/min`,
				`⏱️ ${formatTime(elapsedMs)} • ${formatEmojiMeter(accuracy / 100, 5)}`
			]
		});
	}

	$effect(() => {
		registerActions?.({
			restart: startDrill,
			newShuffle: startDrill,
			help: () => instructions?.open(),
			share: () => (phase === 'done' ? getShareText() : '')
		});
		return () => {
			registerActions?.({ restart: null, newShuffle: null, help: null, share: null });
		};
	});

	onDestroy(() => {
		clearTimers();
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<Instructions bind:this={instructions} {gameId} title="Trigonometry — How to Play">
	<p>Master the unit circle, radian conversions, and trig identities.</p>
	<ul>
		<li><strong>Pick a topic:</strong> Unit Circle, Radians, Identities, or Mixed.</li>
		<li><strong>Visual guide:</strong> Toggle the live Unit Circle diagram on or off for extra challenge.</li>
		<li><strong>60s Sprint:</strong> Click an option or press keys <strong>1–4</strong> to answer as many as you can in 60s.</li>
		<li><strong>Worksheet (15):</strong> All 15 questions appear in a table. Press <strong>1–4</strong> or click to answer, use <strong>Tab</strong> or <strong>Enter</strong> to advance, and press <strong>Enter</strong> on question #15 to submit and grade.</li>
	</ul>
</Instructions>

<div class="trig-shell" in:fade={{ duration: 250 }}>
	<div class="trig-header">
		<div class="title-block">
			<span class="op-badge">sin θ</span>
			<div>
				<h2 class="trig-title">Trigonometry</h2>
				<p class="trig-sub">Unit circle, radians, and trig identities</p>
			</div>
		</div>

		<div class="mode-controls">
			<div class="pill-group" role="group" aria-label="Topic">
				{#each [['unit-circle', 'Unit Circle'], ['radians', 'Radians'], ['identities', 'Identities'], ['mixed', 'Mixed']] as [m, label]}
					<button
						type="button"
						class="pill-btn"
						class:active={mode === m}
						onclick={() => {
							mode = m as TrigMode;
							startDrill();
						}}
					>
						{label}
					</button>
				{/each}
			</div>

			<div class="pill-group" role="group" aria-label="Format">
				<button
					type="button"
					class="pill-btn"
					class:active={format === 'sprint'}
					onclick={() => {
						format = 'sprint';
						startDrill();
					}}
				>
					60s Sprint
				</button>
				<button
					type="button"
					class="pill-btn"
					class:active={format === 'fifteen'}
					onclick={() => {
						format = 'fifteen';
						startDrill();
					}}
				>
					Worksheet (15)
				</button>
			</div>

			<div class="pill-group" role="group" aria-label="Difficulty">
				{#each ['easy', 'medium', 'hard'] as diff}
					<button
						type="button"
						class="pill-btn"
						class:active={difficulty === diff}
						onclick={() => {
							difficulty = diff as Difficulty;
							startDrill();
						}}
					>
						{diff[0].toUpperCase() + diff.slice(1)}
					</button>
				{/each}
			</div>
		</div>
	</div>

	<div class="hud-strip">
		<div class="hud-card">
			<span class="hud-label">{format === 'sprint' ? 'TIME LEFT' : 'TIME'}</span>
			<span class="hud-value" class:urgent={format === 'sprint' && timeLeft <= 10 && phase === 'playing'}>
				{format === 'sprint' ? formatCountdown(timeLeft) : formatTime(elapsedMs)}
			</span>
		</div>
		<div class="hud-card">
			<span class="hud-label">{format === 'fifteen' && phase === 'playing' ? 'ANSWERED' : 'SOLVED'}</span>
			<span class="hud-value">
				{#if format === 'fifteen' && phase === 'playing'}
					{worksheetSelected.filter((c) => c !== null).length} / {TOTAL_QUESTIONS}
				{:else if format === 'fifteen'}
					{solved} / {TOTAL_QUESTIONS}
				{:else}
					{solved}
				{/if}
			</span>
		</div>
		<div class="hud-card">
			<span class="hud-label">STREAK</span>
			<span class="hud-value accent">{streak}</span>
		</div>
		<div class="hud-card">
			<span class="hud-label">BEST</span>
			<span class="hud-value">
				{#if bestRecord !== null}
					{format === 'sprint' ? `${bestRecord}` : `${bestRecord}s`}
				{:else}
					—
				{/if}
			</span>
		</div>
	</div>

	{#if phase === 'playing'}
		{#if format === 'sprint'}
			<div class="stage-card" class:flash-correct={feedback === 'correct'} class:flash-wrong={feedback === 'wrong'}>
				<div class="stage-top">
					<span class="topic-tag">{currentQuestion.sublabel}</span>
					<button type="button" class="toggle-circle-btn" onclick={() => (showCircle = !showCircle)}>
						{showCircle ? 'Hide Circle' : 'Show Circle'}
					</button>
				</div>

				<div class="prompt-row">
					{#if showCircle && pointPos}
						<svg viewBox="0 0 120 120" class="unit-svg" aria-label="Unit circle diagram">
							<line x1="8" y1="60" x2="112" y2="60" class="svg-axis" stroke-width="1" />
							<line x1="60" y1="8" x2="60" y2="112" class="svg-axis" stroke-width="1" />
							<circle cx="60" cy="60" r="44" fill="none" class="svg-ring" stroke-width="1.5" />
							<line x1="60" y1="60" x2={pointPos.x} y2={pointPos.y} class="svg-ray" stroke-width="2" />
							<circle cx={pointPos.x} cy={pointPos.y} r="4.5" class="svg-dot" />
						</svg>
					{/if}
					<div class="prompt-text">{currentQuestion.prompt}</div>
				</div>

				{#if lastCorrection}
					<div class="correction-note" role="status">Correct answer: <strong>{lastCorrection}</strong></div>
				{/if}

				<div class="choices-grid">
					{#each currentQuestion.choices as choice, i}
						<button type="button" class="choice-btn" onclick={() => selectChoice(choice)}>
							<span class="choice-key">{i + 1}</span>
							<span class="choice-val">{choice}</span>
						</button>
					{/each}
				</div>
			</div>
		{:else}
			<div class="worksheet-card">
				<div class="worksheet-hint">
					<span>Keys <strong>1–4</strong> answer &bull; <strong>Tab</strong> / <strong>Enter</strong> advance</span>
					<span><strong>Enter</strong> on #{TOTAL_QUESTIONS} grades</span>
				</div>
				<div class="worksheet-table" role="grid" aria-label="15-question trigonometry worksheet">
					{#each worksheetQuestions as q, idx}
						<div
							class="ws-row"
							class:active={activeRow === idx}
							role="row"
							tabindex="-1"
							onclick={() => (activeRow = idx)}
							onkeydown={() => {}}
						>
							<span class="ws-num">{idx + 1}.</span>
							<span class="ws-prompt">{q.prompt}</span>
							<div class="ws-choices">
								{#each q.choices as choice, cIdx}
									<button
										type="button"
										class="ws-choice"
										class:selected={worksheetSelected[idx] === choice}
										onclick={(e) => {
											e.stopPropagation();
											selectWorksheetChoice(idx, choice);
										}}
									>
										<span class="ws-ckey">{cIdx + 1}</span>
										<span>{choice}</span>
									</button>
								{/each}
							</div>
						</div>
					{/each}
				</div>
				<div class="worksheet-footer">
					<button type="button" class="play-again-btn" onclick={gradeWorksheet}>
						Submit &amp; Grade Worksheet
					</button>
				</div>
			</div>
		{/if}
	{:else}
		<div class="results-card" in:fade={{ duration: 200 }}>
			<div class="results-header">
				<h3>{format === 'sprint' ? "Time's Up!" : 'Set Complete!'}</h3>
				{#if isNewBest}
					<span class="best-badge">NEW PERSONAL BEST</span>
				{/if}
			</div>

			<div class="results-grid">
				<div class="res-stat">
					<span class="res-label">Solved</span>
					<span class="res-val">{solved}</span>
				</div>
				<div class="res-stat">
					<span class="res-label">Accuracy</span>
					<span class="res-val">{accuracy}%</span>
				</div>
				<div class="res-stat">
					<span class="res-label">Per Min</span>
					<span class="res-val">{ratePerMin}</span>
				</div>
				<div class="res-stat">
					<span class="res-label">Time</span>
					<span class="res-val">{formatTime(elapsedMs)}</span>
				</div>
			</div>

			{#if missed.length > 0}
				<div class="missed-box">
					<h4>Review Missed ({missed.length})</h4>
					<div class="missed-list">
						{#each missed as item}
							<div class="missed-item">
								<span>{item.question}</span>
								<span class="missed-wrong">You: {item.yourAnswer}</span>
								<span class="missed-right">Ans: {item.correctAnswer}</span>
							</div>
						{/each}
					</div>
				</div>
			{/if}

			<div class="results-actions">
				<ShareButton
					getText={getShareText}
					title="Trigonometry | onlinemath.games"
					gameId={gameId || 'trig'}
					variant="primary"
					label="Share Result"
					copiedLabel="Copied!"
					sharedLabel="Shared!"
				/>
				<button type="button" class="play-again-btn" onclick={startDrill}>Play Again</button>
				{#if onBack}
					<button type="button" class="back-menu-btn" onclick={onBack}>All Games</button>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.trig-shell {
		width: 100%;
		max-width: 780px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		color: var(--game-text-primary);
	}

	.trig-header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		border-radius: 16px;
		padding: 0.9rem 1.1rem;
	}

	.title-block {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.op-badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 3rem;
		height: 3rem;
		padding: 0 0.65rem;
		border-radius: 12px;
		background: color-mix(in srgb, var(--color-bittersweet) 16%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-bittersweet) 40%, transparent);
		color: var(--color-bittersweet);
		font-weight: 900;
		font-size: 0.95rem;
	}

	.trig-title {
		margin: 0;
		font-size: 1.25rem;
		font-weight: 800;
	}

	.trig-sub {
		margin: 0.1rem 0 0;
		font-size: 0.85rem;
		color: var(--game-text-muted);
	}

	.mode-controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.pill-group {
		display: inline-flex;
		background: var(--bg-raised, var(--panel-bg));
		border: 1px solid var(--panel-border);
		border-radius: 10px;
		padding: 0.2rem;
		gap: 0.2rem;
	}

	.pill-btn {
		border: none;
		background: transparent;
		color: var(--game-text-muted);
		font-size: 0.78rem;
		font-weight: 700;
		padding: 0.38rem 0.65rem;
		border-radius: 7px;
		cursor: pointer;
		transition: background 0.15s ease, color 0.15s ease;
	}

	.pill-btn:hover {
		color: var(--game-text-primary);
	}

	.pill-btn.active {
		background: var(--color-bittersweet);
		color: var(--game-text-on-accent);
	}

	.hud-strip {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.65rem;
	}

	.hud-card {
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		border-radius: 12px;
		padding: 0.65rem 0.85rem;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.hud-label {
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		color: var(--game-text-soft);
	}

	.hud-value {
		font-size: 1.35rem;
		font-weight: 900;
		margin-top: 0.15rem;
	}

	.hud-value.accent {
		color: var(--color-illusion);
	}

	.hud-value.urgent {
		color: var(--color-bittersweet);
	}

	.stage-card {
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		border-radius: 20px;
		padding: 1.4rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.15rem;
		transition: border-color 0.2s ease, box-shadow 0.2s ease;
	}

	.stage-card.flash-correct {
		border-color: #69af4b;
		box-shadow: 0 0 24px rgba(105, 175, 75, 0.2);
	}

	.stage-card.flash-wrong {
		border-color: #ff6e61;
		box-shadow: 0 0 24px rgba(255, 110, 97, 0.2);
	}

	.stage-top {
		width: 100%;
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.topic-tag {
		font-size: 0.72rem;
		font-weight: 800;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--color-illusion);
		background: color-mix(in srgb, var(--color-illusion) 12%, transparent);
		padding: 0.25rem 0.7rem;
		border-radius: 999px;
	}

	.toggle-circle-btn {
		background: var(--bg-raised, transparent);
		border: 1px solid var(--panel-border);
		color: var(--game-text-muted);
		font-size: 0.76rem;
		font-weight: 700;
		padding: 0.28rem 0.65rem;
		border-radius: 8px;
		cursor: pointer;
	}

	.toggle-circle-btn:hover {
		color: var(--game-text-primary);
		border-color: var(--color-bittersweet);
	}

	.prompt-row {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 1.25rem;
		flex-wrap: wrap;
	}

	.unit-svg {
		width: 108px;
		height: 108px;
		flex-shrink: 0;
	}

	.svg-axis {
		stroke: var(--hairline-strong);
	}

	.svg-ring {
		stroke: var(--game-text-soft);
	}

	.svg-ray {
		stroke: var(--color-bittersweet);
	}

	.svg-dot {
		fill: var(--color-bittersweet);
	}

	.correction-note {
		font-size: 0.85rem;
		color: var(--color-bittersweet);
		background: color-mix(in srgb, var(--color-bittersweet) 10%, transparent);
		padding: 0.3rem 0.75rem;
		border-radius: 8px;
	}

	.prompt-text {
		font-size: clamp(1.6rem, 3.8vmin, 2.5rem);
		font-weight: 900;
		text-align: center;
	}

	.choices-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
		width: 100%;
		max-width: 560px;
	}

	.choice-btn {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.9rem 1rem;
		border-radius: 12px;
		border: 1px solid var(--panel-border);
		background: var(--bg-raised, var(--panel-bg));
		color: var(--game-text-primary);
		font-size: 1.05rem;
		font-weight: 800;
		cursor: pointer;
		text-align: left;
		transition: transform 0.12s ease, border-color 0.15s ease, background 0.15s ease;
	}

	.choice-btn:hover {
		border-color: var(--color-bittersweet);
		background: color-mix(in srgb, var(--color-bittersweet) 14%, transparent);
		transform: translateY(-1px);
	}

	.choice-key {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.65rem;
		height: 1.65rem;
		border-radius: 6px;
		font-size: 0.78rem;
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		color: var(--game-text-soft);
		flex-shrink: 0;
	}

	.results-card {
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		border-radius: 20px;
		padding: 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 1.15rem;
	}

	.results-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.results-header h3 {
		margin: 0;
		font-size: 1.4rem;
		font-weight: 900;
	}

	.best-badge {
		font-size: 0.72rem;
		font-weight: 900;
		padding: 0.3rem 0.7rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--color-apple) 18%, transparent);
		color: var(--color-apple);
	}

	.results-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.65rem;
	}

	.res-stat {
		background: var(--bg-raised, var(--panel-bg));
		border: 1px solid var(--panel-border);
		border-radius: 12px;
		padding: 0.75rem;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.res-label {
		font-size: 0.74rem;
		color: var(--game-text-soft);
		font-weight: 700;
	}

	.res-val {
		font-size: 1.3rem;
		font-weight: 900;
		margin-top: 0.15rem;
	}

	.missed-box h4 {
		margin: 0 0 0.5rem;
		font-size: 0.9rem;
		color: var(--game-text-muted);
	}

	.missed-list {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	.missed-item {
		display: grid;
		grid-template-columns: 1.4fr 1fr 1fr;
		gap: 0.5rem;
		font-size: 0.84rem;
		padding: 0.45rem 0.7rem;
		border-radius: 8px;
		background: var(--bg-raised, var(--panel-bg));
		border: 1px solid var(--panel-border);
	}

	.missed-wrong {
		color: var(--color-bittersweet);
	}

	.missed-right {
		color: var(--color-apple);
		font-weight: 700;
	}

	.worksheet-card {
		background: var(--panel-bg);
		border: 1px solid var(--panel-border);
		border-radius: 20px;
		padding: 1.15rem 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}

	.worksheet-hint {
		display: flex;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.5rem;
		font-size: 0.78rem;
		color: var(--game-text-muted);
	}

	.worksheet-table {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}

	.ws-row {
		display: grid;
		grid-template-columns: 2rem minmax(130px, 1fr) 2fr;
		align-items: center;
		gap: 0.65rem;
		padding: 0.5rem 0.75rem;
		border-radius: 12px;
		background: var(--bg-raised, var(--panel-bg));
		border: 1px solid var(--panel-border);
		transition: border-color 0.15s ease, background 0.15s ease;
	}

	.ws-row.active {
		border-color: var(--color-bittersweet);
		background: color-mix(in srgb, var(--color-bittersweet) 8%, var(--panel-bg));
	}

	.ws-num {
		font-size: 0.8rem;
		font-weight: 800;
		color: var(--game-text-soft);
		font-variant-numeric: tabular-nums;
	}

	.ws-prompt {
		font-size: 1rem;
		font-weight: 800;
	}

	.ws-choices {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.35rem;
	}

	.ws-choice {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.35rem 0.5rem;
		border-radius: 8px;
		border: 1px solid var(--panel-border);
		background: var(--panel-bg);
		color: var(--game-text-primary);
		font-size: 0.82rem;
		font-weight: 700;
		cursor: pointer;
		text-align: left;
		transition: border-color 0.12s ease, background 0.12s ease;
	}

	.ws-choice:hover {
		border-color: var(--color-bittersweet);
	}

	.ws-choice.selected {
		background: var(--color-bittersweet);
		border-color: var(--color-bittersweet);
		color: var(--game-text-on-accent);
	}

	.ws-ckey {
		font-size: 0.68rem;
		opacity: 0.7;
		flex-shrink: 0;
	}

	.worksheet-footer {
		display: flex;
		justify-content: center;
		padding-top: 0.25rem;
	}

	@media (max-width: 640px) {
		.ws-row {
			grid-template-columns: 1.8rem 1fr;
		}
		.ws-choices {
			grid-column: 1 / -1;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.results-actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
	}

	.play-again-btn,
	.back-menu-btn {
		padding: 0.75rem 1.4rem;
		border-radius: 10px;
		font-weight: 800;
		font-size: 0.92rem;
		cursor: pointer;
	}

	.play-again-btn {
		border: none;
		background: var(--color-bittersweet);
		color: var(--game-text-on-accent);
	}

	.back-menu-btn {
		border: 1px solid var(--panel-border);
		background: transparent;
		color: var(--game-text-primary);
	}

	@media (max-width: 640px) {
		.hud-strip,
		.results-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.choices-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
