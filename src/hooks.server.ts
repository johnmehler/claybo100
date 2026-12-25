import { redirect, type Handle } from '@sveltejs/kit';

const CANONICAL_HOST = 'onlinemath.games';
const WWW_HOST = 'www.onlinemath.games';

export const handle: Handle = async ({ event, resolve }) => {
	const { url } = event;

	if (url.hostname === WWW_HOST) {
		const destination = new URL(url);
		destination.protocol = 'https:';
		destination.hostname = CANONICAL_HOST;
		destination.port = '';
		throw redirect(301, destination.toString());
	}

	if (url.pathname === '/index.html') {
		throw redirect(301, `/${url.search}`);
	}

	return resolve(event);
};
