export interface GanodermaVectorResponse {
	farmer_id: string;
	module: string;
	geojson: {
		type: 'FeatureCollection';
		features: Array<{
			type: 'Feature';
			geometry: {
				type: 'Polygon';
				coordinates: number[][][];
			};
			properties: {
				risk_level: string;
				fill_color: string;
			};
		}>;
	};
}

export interface GanodermaSummaryResponse {
	farmer_id: string;
	module: string;
	ganoderma_prediction: {
		risk_level: string;
		sawit_duration_years: number;
		karet_duration_years: number;
		gambut_duration_years: number;
		timeline: Record<string, string>;
	};
}

export interface ComplianceResponse {
	farmer_id: string;
	module: string;
	eudr_2020: {
		status: 'APPROVED' | 'REJECTED';
		red_flag_percentage: number;
		dominant_cover: string;
		komposisi_detail: Record<string, number>;
	};
	rspo_2005: {
		status: 'APPROVED' | 'REJECTED';
		red_flag_percentage: number;
		dominant_cover: string;
		komposisi_detail: Record<string, number>;
	};
}

export async function analyzeGanodermaVector(
	farmerId: string,
	geojson: { type: 'Polygon'; coordinates: number[][][] }
): Promise<GanodermaVectorResponse> {
	const res = await fetch('/api/analyze-vector', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ farmer_id: farmerId, geojson })
	});

	if (!res.ok) {
		const error = await res.json();
		throw new Error(error.error || error.detail || 'Analysis failed');
	}

	return res.json();
}

export async function analyzeGanoderma(
	farmerId: string,
	geojson: { type: 'Polygon'; coordinates: number[][][] }
): Promise<GanodermaSummaryResponse> {
	const res = await fetch('/api/analyze-ganoderma', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ farmer_id: farmerId, geojson })
	});

	if (!res.ok) {
		const error = await res.json();
		throw new Error(error.error || error.detail || 'Analysis failed');
	}

	return res.json();
}

export async function verifyLegal(
	farmerId: string,
	geojson: { type: 'Polygon'; coordinates: number[][][] }
): Promise<ComplianceResponse> {
	const res = await fetch('/api/verify-legal', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ farmer_id: farmerId, geojson })
	});

	if (!res.ok) {
		const error = await res.json();
		throw new Error(error.error || error.detail || 'Verification failed');
	}

	return res.json();
}
