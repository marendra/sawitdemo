export interface SamplePolygon {
	id: string;
	name: string;
	company: string;
	areaHa: number;
	geojson: {
		type: 'Polygon';
		coordinates: number[][][];
	};
}

export const samplePolygons: SamplePolygon[] = [
	{
		id: 'nss-01',
		name: 'NSS Estate - Blok A',
		company: 'PT Nusantara Sawit Sejahtera (NSS Tbk)',
		areaHa: 2500,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[114.001, -2.008],
					[114.025, -2.008],
					[114.025, -2.025],
					[114.001, -2.025],
					[114.001, -2.008]
				]
			]
		}
	},
	{
		id: 'nss-02',
		name: 'NSS Estate - Blok B',
		company: 'PT Nusantara Sawit Sejahtera (NSS Tbk)',
		areaHa: 1800,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[114.03, -2.008],
					[114.055, -2.008],
					[114.055, -2.02],
					[114.03, -2.02],
					[114.03, -2.008]
				]
			]
		}
	},
	{
		id: 'nss-03',
		name: 'NSS Estate - Blok C',
		company: 'PT Nusantara Sawit Sejahtera (NSS Tbk)',
		areaHa: 3200,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[114.001, -2.03],
					[114.035, -2.03],
					[114.035, -2.055],
					[114.001, -2.055],
					[114.001, -2.03]
				]
			]
		}
	},
	{
		id: 'sml-01',
		name: 'Sinar Mas Land - Estate Sampit',
		company: 'PT Sinar Mas Agro Resources (SMART Tbk)',
		areaHa: 4200,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[112.95, -2.55],
					[112.99, -2.55],
					[112.99, -2.585],
					[112.95, -2.585],
					[112.95, -2.55]
				]
			]
		}
	},
	{
		id: 'astra-01',
		name: 'Astra Agro - Estate Pangkalan Bun',
		company: 'PT Astra Agro Lestari Tbk',
		areaHa: 3800,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[111.55, -2.68],
					[111.59, -2.68],
					[111.59, -2.71],
					[111.55, -2.71],
					[111.55, -2.68]
				]
			]
		}
	},
	{
		id: 'wilmar-01',
		name: 'Wilmar - Estate Kuala Kapuas',
		company: 'PT Wilmar Cahaya Indonesia',
		areaHa: 2900,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[114.35, -3.05],
					[114.39, -3.05],
					[114.39, -3.08],
					[114.35, -3.08],
					[114.35, -3.05]
				]
			]
		}
	},
	{
		id: 'golden-01',
		name: 'Golden Agri - Estate Palangkaraya',
		company: 'PT Golden Agri Resources',
		areaHa: 5100,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[113.92, -2.18],
					[113.97, -2.18],
					[113.97, -2.22],
					[113.92, -2.22],
					[113.92, -2.18]
				]
			]
		}
	},
	{
		id: 'musim-01',
		name: 'Musim Mas - Estate Barito',
		company: 'PT Musim Mas',
		areaHa: 3400,
		geojson: {
			type: 'Polygon',
			coordinates: [
				[
					[114.85, -1.85],
					[114.89, -1.85],
					[114.89, -1.88],
					[114.85, -1.88],
					[114.85, -1.85]
				]
			]
		}
	}
];
