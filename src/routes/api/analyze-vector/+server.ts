import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';

const API_BASE = 'https://sawitapi.tkraf.com';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const { farmer_id, geojson } = body;

		const response = await fetch(`${API_BASE}/analyze-ganoderma-vector`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'X-API-Key': env.API_KEY || ''
			},
			body: JSON.stringify({ farmer_id, geojson })
		});

		if (!response.ok) {
			const error = await response.json();
			return json(error, { status: response.status });
		}

		const data = await response.json();
		return json(data);
	} catch (err) {
		console.error('API proxy error:', err);
		return json({ error: 'Failed to analyze polygon' }, { status: 500 });
	}
};
