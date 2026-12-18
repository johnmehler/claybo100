export const SITE_ORIGIN = 'https://onlinemath.games';

export interface SharePayload {
	title?: string;
	text: string;
	gameId?: string;
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface ShareToastEvent {
	id: number;
	text: string;
	outcome: 'copied' | 'shared';
}

type ShareListener = (event: ShareToastEvent) => void;
const shareListeners = new Set<ShareListener>();
let nextToastId = 1;

export function onShareComplete(listener: ShareListener): () => void {
	shareListeners.add(listener);
	return () => shareListeners.delete(listener);
}

function emitShareComplete(text: string, outcome: 'copied' | 'shared'): void {
	const event: ShareToastEvent = { id: nextToastId++, text, outcome };
	for (const listener of shareListeners) {
		try {
			listener(event);
		} catch {
			// Ignore listener errors
		}
	}
}

export function gameUrl(gameId: string): string {
	return `${SITE_ORIGIN}/games/${gameId}`;
}

export function isMobileShareDevice(): boolean {
	if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
	const uaMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
	const coarsePointer =
		typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
	return uaMobile || (coarsePointer && navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
}

export async function copyToClipboard(text: string): Promise<boolean> {
	if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			// Fall through to execCommand fallback
		}
	}

	if (typeof document === 'undefined') return false;

	try {
		const textarea = document.createElement('textarea');
		textarea.value = text;
		textarea.setAttribute('readonly', '');
		textarea.style.position = 'fixed';
		textarea.style.top = '-9999px';
		textarea.style.left = '-9999px';
		textarea.style.opacity = '0';
		document.body.appendChild(textarea);
		textarea.select();
		textarea.setSelectionRange(0, textarea.value.length);
		const ok = document.execCommand('copy');
		document.body.removeChild(textarea);
		return ok;
	} catch {
		return false;
	}
}

function trackShare(method: 'web_share' | 'clipboard', gameId?: string): void {
	try {
		if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
			window.gtag('event', 'share', {
				method,
				content_type: gameId ? 'game_result' : 'game_link',
				item_id: gameId ?? 'site'
			});
		}
	} catch {
		// Never surface analytics errors
	}
}

/**
 * Smart share:
 * - On mobile devices with Web Share API, opens the native share sheet.
 * - On desktop (or if Web Share isn't available / fails), copies immediately to clipboard.
 */
export async function shareContent(payload: SharePayload): Promise<ShareOutcome> {
	const text = payload.text.trim();
	if (!text) return 'failed';

	if (
		isMobileShareDevice() &&
		typeof navigator !== 'undefined' &&
		typeof navigator.share === 'function'
	) {
		try {
			await navigator.share({
				title: payload.title ?? 'onlinemath.games',
				text
			});
			trackShare('web_share', payload.gameId);
			emitShareComplete(text, 'shared');
			return 'shared';
		} catch (err) {
			if (err instanceof Error && err.name === 'AbortError') {
				return 'cancelled';
			}
			// Fall back to clipboard if native share fails for any other reason
		}
	}

	const copied = await copyToClipboard(text);
	if (copied) {
		trackShare('clipboard', payload.gameId);
		emitShareComplete(text, 'copied');
		return 'copied';
	}
	return 'failed';
}

export function formatShareDuration(totalSeconds: number): string {
	const safe = Math.max(0, Math.round(totalSeconds));
	const mins = Math.floor(safe / 60);
	const secs = safe % 60;
	if (mins === 0) return `${secs}s`;
	return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatEmojiMeter(
	ratio: number,
	length = 5,
	filled = '🟩',
	empty = '⬜'
): string {
	const clamped = Math.max(0, Math.min(1, ratio));
	const count = Math.round(clamped * length);
	return filled.repeat(count) + empty.repeat(length - count);
}

export function formatShareCard(options: {
	gameId: string;
	header: string;
	lines: Array<string | null | undefined | false>;
	url?: string;
}): string {
	const body = options.lines.filter((line): line is string => Boolean(line && line.trim()));
	const url = options.url ?? gameUrl(options.gameId);
	return [options.header, ...body, url].join('\n');
}

export function formatGameLinkShare(game: {
	id: string;
	label: string;
	description?: string;
}): string {
	const lines = game.description ? [game.description] : [];
	return formatShareCard({
		gameId: game.id,
		header: `${game.label} — onlinemath.games`,
		lines
	});
}
