import { json } from '@sveltejs/kit';
import { env as privateEnv } from '$env/dynamic/private';
import { env as publicEnv } from '$env/dynamic/public';
import { getGameById } from '$lib/games';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { RequestHandler } from './$types';

let cachedClient: SupabaseClient | null = null;

const MAX_BODY_BYTES = 4096;
const MAX_DURATION_SECONDS = 86_400;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const RATE_LIMIT_MAX_KEYS = 2000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_PATH_RE = /^\/[a-zA-Z0-9\-._~/?=&%]*$/;
const ALLOWED_ORIGINS = new Set(['https://onlinemath.games', 'https://www.onlinemath.games']);

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function getSupabaseClient(): SupabaseClient | null {
	if (cachedClient) return cachedClient;

	const supabaseUrl = (privateEnv.SUPABASE_URL || publicEnv.PUBLIC_SUPABASE_URL || '').trim();
	const serviceRoleKey = (privateEnv.SUPABASE_SERVICE_ROLE_KEY || '').trim();

	if (!supabaseUrl || !serviceRoleKey) {
		return null;
	}

	cachedClient = createClient(supabaseUrl, serviceRoleKey, {
		auth: { persistSession: false, autoRefreshToken: false }
	});
	return cachedClient;
}

function isValidUuid(value: unknown): value is string {
	return typeof value === 'string' && UUID_RE.test(value);
}

function isAllowedOrigin(request: Request, requestOrigin: string): boolean {
	const fetchSite = request.headers.get('sec-fetch-site');
	if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
		return false;
	}
	const originHeader = request.headers.get('origin');
	if (!originHeader) return true;
	try {
		const parsed = new URL(originHeader).origin;
		return parsed === requestOrigin || ALLOWED_ORIGINS.has(parsed);
	} catch {
		return false;
	}
}

function getClientIp(request: Request): string {
	const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
	return request.headers.get('x-real-ip')?.trim() || forwarded || 'unknown';
}

function isRateLimited(key: string): boolean {
	const now = Date.now();
	const current = rateBuckets.get(key);
	if (!current || now >= current.resetAt) {
		if (rateBuckets.size >= RATE_LIMIT_MAX_KEYS) {
			for (const [k, b] of rateBuckets) {
				if (now >= b.resetAt) rateBuckets.delete(k);
			}
			if (rateBuckets.size >= RATE_LIMIT_MAX_KEYS) {
				const oldest = rateBuckets.keys().next().value;
				if (oldest) rateBuckets.delete(oldest);
			}
		}
		rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
		return false;
	}
	current.count += 1;
	return current.count > RATE_LIMIT_MAX_REQUESTS;
}

function normalizePath(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > 255 || trimmed.includes('..') || !SAFE_PATH_RE.test(trimmed)) {
		return null;
	}
	return trimmed;
}

function normalizeGameId(value: unknown): { ok: true; value: string | null } | { ok: false } {
	if (value === undefined || value === null || value === '') return { ok: true, value: null };
	if (typeof value !== 'string') return { ok: false };
	const trimmed = value.trim();
	if (!trimmed) return { ok: true, value: null };
	return getGameById(trimmed) ? { ok: true, value: trimmed } : { ok: false };
}

function normalizeReferrer(value: unknown): string | null {
	if (value == null || value === '') return null;
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	try {
		const parsed = new URL(trimmed);
		if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
		return parsed.toString().slice(0, 255);
	} catch {
		return null;
	}
}

function parseDuration(value: unknown): { ok: true; value: number | null } | { ok: false } {
	if (value === undefined || value === null) return { ok: true, value: null };
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
		return { ok: false };
	}
	return { ok: true, value: Math.min(MAX_DURATION_SECONDS, Math.round(value)) };
}

interface GeoInfo {
	country: string | null;
	region: string | null;
	city: string | null;
}

function extractGeo(headers: Headers): GeoInfo {
	const decodeHeader = (val: string | null): string | null => {
		if (!val) return null;
		const trimmed = val.trim();
		if (!trimmed) return null;
		try {
			return decodeURIComponent(trimmed).slice(0, 128);
		} catch {
			return trimmed.slice(0, 128);
		}
	};

	return {
		country: decodeHeader(headers.get('x-vercel-ip-country')),
		region: decodeHeader(headers.get('x-vercel-ip-country-region')),
		city: decodeHeader(headers.get('x-vercel-ip-city'))
	};
}

async function ensureSession(
	client: SupabaseClient,
	sessionId: string,
	playerId: string,
	isMobile: boolean,
	referrer: string | null,
	geo: GeoInfo
): Promise<void> {
	const { error } = await client
		.from('mg_sessions')
		.upsert(
			{
				id: sessionId,
				player_id: playerId,
				is_mobile: isMobile,
				referrer,
				country: geo.country,
				region: geo.region,
				city: geo.city,
				last_seen_at: new Date().toISOString()
			},
			{ onConflict: 'id', ignoreDuplicates: true }
		);

	if (error) {
		throw new Error(`session upsert failed: ${error.message}`);
	}
}

async function handlePageView(
	client: SupabaseClient,
	visitId: string,
	sessionId: string,
	playerId: string,
	path: string,
	gameId: string | null,
	isMobile: boolean,
	referrer: string | null,
	geo: GeoInfo
): Promise<void> {
	await ensureSession(client, sessionId, playerId, isMobile, referrer, geo);

	const eventType = gameId ? 'game_open' : 'page_view';

	const { data, error } = await client
		.from('mg_events')
		.upsert(
			{
				visit_id: visitId,
				session_id: sessionId,
				player_id: playerId,
				event_type: eventType,
				path,
				game_id: gameId
			},
			{ onConflict: 'visit_id', ignoreDuplicates: true }
		)
		.select('visit_id');

	if (error) {
		throw new Error(`event insert failed: ${error.message}`);
	}

	if (Array.isArray(data) && data.length > 0) {
		await client.rpc('increment_mg_session_counters', {
			p_session_id: sessionId,
			p_player_id: playerId,
			p_page_views_delta: 1,
			p_games_opened_delta: gameId ? 1 : 0
		});
	}
}

async function handleVisitEnd(
	client: SupabaseClient,
	visitId: string,
	sessionId: string,
	playerId: string,
	durationSeconds: number | null
): Promise<void> {
	const { error } = await client
		.from('mg_events')
		.update({
			duration_seconds: durationSeconds,
			ended_at: new Date().toISOString()
		})
		.eq('visit_id', visitId)
		.eq('session_id', sessionId)
		.eq('player_id', playerId);

	if (error) {
		throw new Error(`visit-end failed: ${error.message}`);
	}
}

async function handleSessionEnd(
	client: SupabaseClient,
	sessionId: string,
	playerId: string,
	visitId: string | null,
	durationSeconds: number | null
): Promise<void> {
	if (visitId) {
		await handleVisitEnd(client, visitId, sessionId, playerId, durationSeconds);
	}

	const now = new Date().toISOString();
	const { error } = await client
		.from('mg_sessions')
		.update({
			last_seen_at: now,
			ended_at: now
		})
		.eq('id', sessionId)
		.eq('player_id', playerId);

	if (error) {
		throw new Error(`session-end failed: ${error.message}`);
	}
}

export const POST: RequestHandler = async ({ request, url }) => {
	if (!isAllowedOrigin(request, url.origin)) {
		return json({ error: 'Forbidden.' }, { status: 403 });
	}

	if (isRateLimited(getClientIp(request))) {
		return json({ error: 'Rate limit exceeded.' }, { status: 429 });
	}

	const contentLength = Number(request.headers.get('content-length') || '0');
	if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
		return json({ error: 'Payload too large.' }, { status: 413 });
	}

	const rawBody = await request.text().catch(() => '');
	if (!rawBody || rawBody.length > MAX_BODY_BYTES) {
		return json(
			{ error: rawBody.length > MAX_BODY_BYTES ? 'Payload too large.' : 'Invalid payload.' },
			{ status: rawBody.length > MAX_BODY_BYTES ? 413 : 400 }
		);
	}

	let payload: Record<string, unknown>;
	try {
		const parsed = JSON.parse(rawBody);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			return json({ error: 'Invalid payload.' }, { status: 400 });
		}
		payload = parsed as Record<string, unknown>;
	} catch {
		return json({ error: 'Invalid JSON.' }, { status: 400 });
	}

	const op = payload.op;
	if (op !== 'session-start' && op !== 'page-view' && op !== 'visit-end' && op !== 'session-end') {
		return json({ error: 'Invalid op.' }, { status: 400 });
	}

	if (!isValidUuid(payload.sessionId) || !isValidUuid(payload.playerId)) {
		return json({ error: 'Invalid session or player identifier.' }, { status: 400 });
	}

	const client = getSupabaseClient();
	if (!client) {
		return json({ ok: false, skipped: true });
	}

	try {
		const geo = extractGeo(request.headers);

		if (op === 'session-start') {
			await ensureSession(
				client,
				payload.sessionId,
				payload.playerId,
				Boolean(payload.isMobile),
				normalizeReferrer(payload.referrer),
				geo
			);
		} else if (op === 'page-view') {
			const path = normalizePath(payload.path);
			const gameId = normalizeGameId(payload.gameId);
			if (!isValidUuid(payload.visitId) || !path || !gameId.ok) {
				return json({ error: 'Invalid page-view payload.' }, { status: 400 });
			}
			await handlePageView(
				client,
				payload.visitId,
				payload.sessionId,
				payload.playerId,
				path,
				gameId.value,
				Boolean(payload.isMobile),
				normalizeReferrer(payload.referrer),
				geo
			);
		} else if (op === 'visit-end') {
			const duration = parseDuration(payload.durationSeconds);
			if (!isValidUuid(payload.visitId) || !duration.ok) {
				return json({ error: 'Invalid visit-end payload.' }, { status: 400 });
			}
			await handleVisitEnd(
				client,
				payload.visitId,
				payload.sessionId,
				payload.playerId,
				duration.value
			);
		} else {
			const visitId = payload.visitId === undefined ? null : payload.visitId;
			const duration = parseDuration(payload.durationSeconds);
			if ((visitId !== null && !isValidUuid(visitId)) || !duration.ok) {
				return json({ error: 'Invalid session-end payload.' }, { status: 400 });
			}
			await handleSessionEnd(
				client,
				payload.sessionId,
				payload.playerId,
				visitId,
				duration.value
			);
		}

		return json({ ok: true });
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		console.error('[api/metrics] Error:', message);
		return json({ ok: false }, { status: 500 });
	}
};
