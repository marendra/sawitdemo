<script lang="ts">
	import { onMount } from 'svelte';
	import { samplePolygons, type SamplePolygon } from '$lib/data/sample-polygons';
	import {
		analyzeGanodermaVector,
		analyzeGanoderma,
		verifyLegal,
		type GanodermaVectorResponse,
		type GanodermaSummaryResponse,
		type ComplianceResponse
	} from '$lib/api';

	type AnalysisMode = 'compliance' | 'ganoderma';
	type PanelState = 'collapsed' | 'expanded';

	let mapContainer = $state<HTMLDivElement>();
	let map = $state<any>(null);
	let L = $state<any>(null);

	let mode = $state<AnalysisMode>('compliance');
	let panelState = $state<PanelState>('collapsed');
	let selectedPolygon = $state<SamplePolygon | null>(null);
	let isAnalyzing = $state(false);
	let analysisTime = $state<number | null>(null);
	let error = $state<string | null>(null);
	let showPolygonList = $state(false);

	let vectorResult = $state<GanodermaVectorResponse | null>(null);
	let summaryResult = $state<GanodermaSummaryResponse | null>(null);
	let complianceResult = $state<ComplianceResponse | null>(null);

	let vectorLayer = $state<any>(null);
	let polygonLayers = $state<any[]>([]);

	const riskColors: Record<string, string> = {
		RENDAH: '#00CC66',
		SEDANG: '#FFCC00',
		TINGGI: '#FF9900',
		EKSTREM: '#FF0000',
		'SANGAT TINGGI': '#FF0000'
	};

	const riskLabels: Record<string, string> = {
		RENDAH: 'Low',
		SEDANG: 'Medium',
		TINGGI: 'High',
		EKSTREM: 'Extreme',
		'SANGAT TINGGI': 'Very High'
	};

	const riskReasons: Record<string, string> = {
		RENDAH:
			'No oil palm or rubber history detected. Land shows natural cover or non-susceptible crops.',
		SEDANG:
			'Oil palm 8+ years. Basal stem rot risk increases with age. Monitor palm base for symptoms.',
		TINGGI:
			'Rubber-to-oil palm transition. Residual Ganoderma inoculum in soil attacks subsequent oil palm.',
		EKSTREM:
			'Ex-rubber/peat land detected. Highest Ganoderma susceptibility conditions present.',
		'SANGAT TINGGI':
			'Oil palm 15+ years (replanting cycle) OR ex-peat with poor drainage promoting mycelium.'
	};

	const landCoverColors: Record<string, string> = {
		'Hutan Alam': '#006400',
		Mangrove: '#008080',
		'Semak Belukar': '#8B4513',
		'Perkebunan Karet': '#556B2F',
		'Mosaik Pertanian': '#DAA520',
		Pertambangan: '#808080',
		'Perkebunan Sawit': '#228B22',
		Sawah: '#87CEEB',
		'Hutan Rawa Gambut': '#2F4F4F'
	};

	onMount(async () => {
		L = await import('leaflet');

		map = L.map(mapContainer!, {
			zoomControl: false
		}).setView([-2.2, 114.0], 8);

		// Add zoom control to top-right to avoid bottom sheet conflict
		L.control
			.zoom({
				position: 'topright'
			})
			.addTo(map);

		L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
			attribution:
				'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
			maxZoom: 18
		}).addTo(map);

		addSamplePolygons();
	});

	function addSamplePolygons() {
		if (!map || !L) return;

		polygonLayers.forEach((layer) => map.removeLayer(layer));
		polygonLayers = [];

		samplePolygons.forEach((polygon) => {
			const latLngs = polygon.geojson.coordinates[0].map((coord) => [
				coord[1],
				coord[0]
			]);

			const layer = L.polygon(latLngs, {
				color: '#3388ff',
				weight: 2,
				opacity: 0.8,
				fillColor: '#3388ff',
				fillOpacity: 0.15
			}).addTo(map);

			layer.bindTooltip(
				`<strong>${polygon.name}</strong><br/>${polygon.company}<br/>${polygon.areaHa.toLocaleString()} ha`,
				{ sticky: true }
			);

			layer.on('click', () => {
				selectedPolygon = polygon;
				clearResults();
				panelState = 'expanded';
			});

			polygonLayers.push(layer);
		});
	}

	function clearResults() {
		vectorResult = null;
		summaryResult = null;
		complianceResult = null;
		analysisTime = null;
		error = null;
		if (vectorLayer && map) {
			map.removeLayer(vectorLayer);
			vectorLayer = null;
		}
	}

	function setMode(newMode: AnalysisMode) {
		mode = newMode;
		clearResults();
	}

	function togglePanel() {
		panelState = panelState === 'collapsed' ? 'expanded' : 'collapsed';
	}

	function selectPolygon(polygon: SamplePolygon) {
		selectedPolygon = polygon;
		clearResults();
		showPolygonList = false;
		zoomToPolygon(polygon);
	}

	async function runAnalysis() {
		if (!selectedPolygon) return;

		isAnalyzing = true;
		clearResults();
		panelState = 'expanded';

		const startTime = performance.now();

		try {
			if (mode === 'ganoderma') {
				const [vector, summary] = await Promise.all([
					analyzeGanodermaVector(selectedPolygon.id, selectedPolygon.geojson),
					analyzeGanoderma(selectedPolygon.id, selectedPolygon.geojson)
				]);

				analysisTime = Math.round(performance.now() - startTime);
				vectorResult = vector;
				summaryResult = summary;

				renderHeatmap(vector);
			} else {
				const result = await verifyLegal(
					selectedPolygon.id,
					selectedPolygon.geojson
				);

				analysisTime = Math.round(performance.now() - startTime);
				complianceResult = result;
			}
		} catch (err: any) {
			error = err.message || 'Analysis failed';
		} finally {
			isAnalyzing = false;
		}
	}

	function renderHeatmap(data: GanodermaVectorResponse) {
		if (!map || !L) return;

		if (vectorLayer) {
			map.removeLayer(vectorLayer);
		}

		vectorLayer = L.geoJSON(data.geojson, {
			style: (feature: any) => ({
				fillColor: feature.properties.fill_color,
				fillOpacity: 0.6,
				weight: 0,
				opacity: 0
			})
		}).addTo(map);

		map.fitBounds(vectorLayer.getBounds(), { padding: [20, 20] });
	}

	function zoomToPolygon(polygon: SamplePolygon) {
		if (!map || !L) return;

		const latLngs = polygon.geojson.coordinates[0].map((coord) => [
			coord[1],
			coord[0]
		]);

		const bounds = L.latLngBounds(latLngs);
		map.fitBounds(bounds, { padding: [50, 50] });
	}

	function getRiskSummary(): { level: string; count: number }[] {
		if (!vectorResult) return [];

		const counts: Record<string, number> = {};
		vectorResult.geojson.features.forEach((f) => {
			const level = f.properties.risk_level;
			counts[level] = (counts[level] || 0) + 1;
		});

		return Object.entries(counts)
			.map(([level, count]) => ({ level, count }))
			.sort((a, b) => {
				const order = ['EKSTREM', 'TINGGI', 'SEDANG', 'RENDAH'];
				return order.indexOf(a.level) - order.indexOf(b.level);
			});
	}

	function getRiskKey(riskLevel: string): string {
		if (riskLevel.startsWith('SANGAT TINGGI')) return 'SANGAT TINGGI';
		if (riskLevel.startsWith('EKSTREM')) return 'EKSTREM';
		if (riskLevel.startsWith('TINGGI')) return 'TINGGI';
		if (riskLevel.startsWith('SEDANG')) return 'SEDANG';
		return 'RENDAH';
	}

	function getRiskColor(riskLevel: string): string {
		return riskColors[getRiskKey(riskLevel)] || '#666';
	}

	function getStatusColor(status: string): string {
		return status === 'APPROVED' ? '#00CC66' : '#FF0000';
	}

	function getSortedKomposisi(
		detail: Record<string, number>
	): { name: string; pct: number }[] {
		return Object.entries(detail)
			.map(([name, pct]) => ({ name, pct }))
			.sort((a, b) => b.pct - a.pct);
	}
</script>

<svelte:head>
	<link
		rel="stylesheet"
		href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
		integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
		crossorigin=""
	/>
	<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
</svelte:head>

<div class="app">
	<!-- Map -->
	<div class="map-wrapper">
		<div bind:this={mapContainer} class="map"></div>

		<!-- Floating Header -->
		<div class="floating-header">
			<div class="brand">
				<h1>SawitAI</h1>
				<span class="badge">Beta</span>
			</div>
		</div>

		<!-- Floating Estate Selector -->
		<div class="estate-selector">
			<button class="estate-btn" onclick={() => (showPolygonList = !showPolygonList)}>
				{#if selectedPolygon}
					<span class="estate-name">{selectedPolygon.name}</span>
					<span class="estate-company">{selectedPolygon.company}</span>
				{:else}
					<span class="estate-placeholder">Select an estate...</span>
				{/if}
				<svg
					class="chevron"
					class:open={showPolygonList}
					width="20"
					height="20"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
				>
					<polyline points="6 9 12 15 18 9" />
				</svg>
			</button>

			{#if showPolygonList}
				<div class="estate-dropdown">
					{#each samplePolygons as polygon}
						<button
							class="estate-option"
							class:active={selectedPolygon?.id === polygon.id}
							onclick={() => selectPolygon(polygon)}
						>
							<div class="option-main">
								<span class="option-name">{polygon.name}</span>
								<span class="option-company">{polygon.company}</span>
							</div>
							<span class="option-area">{polygon.areaHa.toLocaleString()} ha</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</div>

	<!-- Floating Panel Toggle Button (mobile) -->
	<button
		class="panel-toggle"
		class:hidden={panelState === 'expanded'}
		onclick={togglePanel}
		aria-label="Open analysis panel"
	>
		<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
			<polyline points="18 15 12 9 6 15" />
		</svg>
	</button>

	<!-- Data Attribution -->
	<div class="attribution">
		<span>ESA Biomass CCI Collection 2</span>
		<span class="attr-sep">&middot;</span>
		<span>Copernicus Topography</span>
		<span class="attr-sep">&middot;</span>
		<span>OpenStreetMap</span>
	</div>

	<!-- Bottom Sheet -->
	<div class="bottom-sheet" class:expanded={panelState === 'expanded'}>
		<!-- Clickable Header Area -->
		<button class="sheet-header" onclick={togglePanel} aria-label="Toggle analysis panel">
			<div class="handle-bar"></div>
			<span class="sheet-title">
				{#if panelState === 'expanded'}
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<polyline points="6 9 12 15 18 9" />
					</svg>
					Collapse
				{:else}
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<polyline points="18 15 12 9 6 15" />
					</svg>
					Expand analysis
				{/if}
			</span>
		</button>

		{#if panelState === 'expanded'}
			<!-- Tab Switcher -->
			<div class="tab-bar">
				<button
					class="tab"
					class:active={mode === 'compliance'}
					onclick={() => setMode('compliance')}
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
					</svg>
					Compliance
				</button>
				<button
					class="tab"
					class:active={mode === 'ganoderma'}
					onclick={() => setMode('ganoderma')}
				>
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z" />
						<path d="M12 8v8" />
						<path d="M8 12h8" />
					</svg>
					Ganoderma
				</button>
			</div>

			<!-- Sheet Content -->
			<div class="sheet-content">
				{#if !selectedPolygon}
					<div class="empty-state">
						<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="1.5">
							<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
							<circle cx="12" cy="10" r="3" />
						</svg>
						<p>Select an estate on the map to begin analysis</p>
					</div>
				{:else}
				<!-- Selected Estate Info -->
				<div class="estate-info">
					<div class="estate-info-text">
						<h3>{selectedPolygon.name}</h3>
						<p>{selectedPolygon.company} &middot; {selectedPolygon.areaHa.toLocaleString()} ha</p>
					</div>
					<button class="run-btn" onclick={runAnalysis} disabled={isAnalyzing}>
						{#if isAnalyzing}
							<span class="spinner"></span>
						{:else}
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
								<polygon points="5 3 19 12 5 21 5 3" />
							</svg>
						{/if}
					</button>
				</div>

				{#if error}
					<div class="alert alert-error">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="12" cy="12" r="10" />
							<line x1="15" y1="9" x2="9" y2="15" />
							<line x1="9" y1="9" x2="15" y2="15" />
						</svg>
						{error}
					</div>
				{/if}

				{#if analysisTime !== null}
					<div class="alert alert-success">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<polyline points="20 6 9 17 4 12" />
						</svg>
						Completed in <strong>{analysisTime}ms</strong>
					</div>
				{/if}

				<!-- Compliance Results -->
				{#if mode === 'compliance' && complianceResult}
					<div class="results-scroll">
						<!-- EUDR Card -->
						<div class="result-card">
							<div class="card-header">
								<h3>EUDR 2020</h3>
								<span
									class="status-pill"
									style="background: {getStatusColor(complianceResult.eudr_2020.status)}"
								>
									{complianceResult.eudr_2020.status}
								</span>
							</div>
							<div class="metric-row">
								<span class="metric-label">Red Flag</span>
								<span class="metric-value" style="color: {complianceResult.eudr_2020.red_flag_percentage >= 5 ? '#FF4444' : '#00CC66'}">
									{complianceResult.eudr_2020.red_flag_percentage.toFixed(1)}%
								</span>
							</div>
							<div class="progress-bar">
								<div
									class="progress-fill"
									style="width: {Math.min(complianceResult.eudr_2020.red_flag_percentage, 100)}%; background: {getStatusColor(complianceResult.eudr_2020.status)}"
								></div>
							</div>
							<p class="dominant">Dominant: {complianceResult.eudr_2020.dominant_cover}</p>
							<div class="composition">
								{#each getSortedKomposisi(complianceResult.eudr_2020.komposisi_detail) as item}
									<div class="comp-row">
										<span class="comp-color" style="background: {landCoverColors[item.name] || '#666'}"></span>
										<span class="comp-name">{item.name}</span>
										<div class="comp-bar-wrapper">
											<div class="comp-bar" style="width: {item.pct}%; background: {landCoverColors[item.name] || '#666'}"></div>
										</div>
										<span class="comp-pct">{item.pct.toFixed(1)}%</span>
									</div>
								{/each}
							</div>
						</div>

						<!-- RSPO Card -->
						<div class="result-card">
							<div class="card-header">
								<h3>RSPO 2005</h3>
								<span
									class="status-pill"
									style="background: {getStatusColor(complianceResult.rspo_2005.status)}"
								>
									{complianceResult.rspo_2005.status}
								</span>
							</div>
							<div class="metric-row">
								<span class="metric-label">Red Flag</span>
								<span class="metric-value" style="color: {complianceResult.rspo_2005.red_flag_percentage >= 5 ? '#FF4444' : '#00CC66'}">
									{complianceResult.rspo_2005.red_flag_percentage.toFixed(1)}%
								</span>
							</div>
							<div class="progress-bar">
								<div
									class="progress-fill"
									style="width: {Math.min(complianceResult.rspo_2005.red_flag_percentage, 100)}%; background: {getStatusColor(complianceResult.rspo_2005.status)}"
								></div>
							</div>
							<p class="dominant">Dominant: {complianceResult.rspo_2005.dominant_cover}</p>
							<div class="composition">
								{#each getSortedKomposisi(complianceResult.rspo_2005.komposisi_detail) as item}
									<div class="comp-row">
										<span class="comp-color" style="background: {landCoverColors[item.name] || '#666'}"></span>
										<span class="comp-name">{item.name}</span>
										<div class="comp-bar-wrapper">
											<div class="comp-bar" style="width: {item.pct}%; background: {landCoverColors[item.name] || '#666'}"></div>
										</div>
										<span class="comp-pct">{item.pct.toFixed(1)}%</span>
									</div>
								{/each}
							</div>
						</div>

						<!-- Legend Card -->
						<div class="legend-card">
							<h4>Decision Rule</h4>
							<div class="legend-items">
								<div class="legend-item">
									<span class="legend-dot" style="background: #00CC66"></span>
									<span><strong>APPROVED</strong> &mdash; Red flag &lt; 5%</span>
								</div>
								<div class="legend-item">
									<span class="legend-dot" style="background: #FF0000"></span>
									<span><strong>REJECTED</strong> &mdash; Red flag &ge; 5%</span>
								</div>
							</div>
						</div>
					</div>
				{/if}

				<!-- Ganoderma Results -->
				{#if mode === 'ganoderma' && summaryResult}
					<div class="results-scroll">
						<!-- Risk Level Card -->
						<div class="result-card">
							<div class="card-header">
								<h3>Risk Level</h3>
								<span
									class="status-pill"
									style="background: {getRiskColor(summaryResult.ganoderma_prediction.risk_level)}"
								>
									{getRiskKey(summaryResult.ganoderma_prediction.risk_level)}
								</span>
							</div>
							<p class="risk-full">{summaryResult.ganoderma_prediction.risk_level}</p>
							<p class="risk-desc">{riskReasons[getRiskKey(summaryResult.ganoderma_prediction.risk_level)]}</p>

							<div class="stats-row">
								<div class="stat-chip">
									<span class="stat-icon">&#127795;</span>
									<span class="stat-num">{summaryResult.ganoderma_prediction.sawit_duration_years}</span>
									<span class="stat-unit">yrs oil palm</span>
								</div>
								<div class="stat-chip">
									<span class="stat-icon">&#127794;</span>
									<span class="stat-num">{summaryResult.ganoderma_prediction.karet_duration_years}</span>
									<span class="stat-unit">yrs rubber</span>
								</div>
								<div class="stat-chip">
									<span class="stat-icon">&#127793;</span>
									<span class="stat-num">{summaryResult.ganoderma_prediction.gambut_duration_years}</span>
									<span class="stat-unit">yrs peat</span>
								</div>
							</div>
						</div>

						<!-- Pixel Distribution Card -->
						{#if vectorResult}
							<div class="result-card">
								<div class="card-header">
									<h3>Pixel Analysis</h3>
									<span class="pixel-count">{vectorResult.geojson.features.length} px</span>
								</div>
								<div class="risk-bars">
									{#each getRiskSummary() as { level, count }}
										{@const pct = (count / vectorResult.geojson.features.length) * 100}
										<div class="risk-bar-row">
											<div class="risk-bar-label">
												<span class="risk-bar-dot" style="background: {riskColors[level]}"></span>
												<span>{riskLabels[level] || level}</span>
											</div>
											<div class="risk-bar-track">
												<div
													class="risk-bar-fill"
													style="width: {pct}%; background: {riskColors[level]}"
												></div>
											</div>
											<span class="risk-bar-pct">{pct.toFixed(0)}%</span>
										</div>
									{/each}
								</div>
							</div>
						{/if}

						<!-- Legend Card -->
						<div class="legend-card">
							<h4>Risk Criteria</h4>
							<div class="legend-items">
								<div class="legend-item">
									<span class="legend-dot" style="background: #00CC66"></span>
									<span><strong>RENDAH</strong> &mdash; No oil palm/rubber history</span>
								</div>
								<div class="legend-item">
									<span class="legend-dot" style="background: #FFCC00"></span>
									<span><strong>SEDANG</strong> &mdash; Elevation &lt; 50m</span>
								</div>
								<div class="legend-item">
									<span class="legend-dot" style="background: #FF9900"></span>
									<span><strong>TINGGI</strong> &mdash; Oil palm &ge; 15 of 23 yrs</span>
								</div>
								<div class="legend-item">
									<span class="legend-dot" style="background: #FF0000"></span>
									<span><strong>EKSTREM</strong> &mdash; Ex-rubber or ex-peat</span>
								</div>
							</div>
						</div>
					</div>
				{/if}
			{/if}
		</div>
		{/if}
	</div>
</div>

<style>
	:global(*) {
		box-sizing: border-box;
	}

	:global(body) {
		margin: 0;
		padding: 0;
		font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto,
			sans-serif;
		background: #000;
		-webkit-font-smoothing: antialiased;
		overflow: hidden;
		height: 100dvh;
	}

	.app {
		position: relative;
		height: 100dvh;
		width: 100vw;
		overflow: hidden;
	}

	/* ─── Map ─── */
	.map-wrapper {
		position: absolute;
		inset: 0;
		z-index: 1;
	}

	.map {
		width: 100%;
		height: 100%;
	}

	/* ─── Leaflet Zoom Control ─── */
	:global(.leaflet-control-zoom) {
		border: none !important;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3) !important;
		margin-top: 80px !important;
	}

	:global(.leaflet-control-zoom a) {
		background: rgba(26, 26, 46, 0.95) !important;
		color: #fff !important;
		border: 1px solid rgba(255, 255, 255, 0.15) !important;
		width: 36px !important;
		height: 36px !important;
		line-height: 36px !important;
		font-size: 18px !important;
	}

	:global(.leaflet-control-zoom a:hover) {
		background: rgba(40, 40, 60, 0.98) !important;
		color: #00cc66 !important;
	}

	:global(.leaflet-control-zoom-in) {
		border-radius: 10px 10px 0 0 !important;
	}

	:global(.leaflet-control-zoom-out) {
		border-radius: 0 0 10px 10px !important;
		border-top: none !important;
	}

	/* ─── Floating Header ─── */
	.floating-header {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		z-index: 1000;
		padding: 12px 16px;
		padding-top: max(12px, env(safe-area-inset-top));
		background: linear-gradient(to bottom, rgba(0, 0, 0, 0.7) 0%, transparent 100%);
		pointer-events: none;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.brand h1 {
		margin: 0;
		font-size: 22px;
		font-weight: 800;
		color: #fff;
		letter-spacing: -0.5px;
	}

	.badge {
		padding: 2px 8px;
		background: rgba(0, 204, 102, 0.2);
		border: 1px solid rgba(0, 204, 102, 0.4);
		border-radius: 12px;
		font-size: 10px;
		font-weight: 600;
		color: #00cc66;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	/* ─── Estate Selector ─── */
	.estate-selector {
		position: absolute;
		top: 56px;
		top: calc(56px + env(safe-area-inset-top, 0px));
		left: 12px;
		right: 12px;
		z-index: 1000;
		max-width: 400px;
	}

	.estate-btn {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 14px;
		background: rgba(26, 26, 46, 0.95);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 14px;
		cursor: pointer;
		transition: all 0.2s;
		text-align: left;
		color: #fff;
	}

	.estate-btn:hover {
		border-color: rgba(0, 204, 102, 0.4);
	}

	.estate-name {
		font-size: 14px;
		font-weight: 600;
	}

	.estate-company {
		font-size: 11px;
		color: #888;
	}

	.estate-placeholder {
		font-size: 14px;
		color: #666;
	}

	.chevron {
		margin-left: auto;
		color: #666;
		transition: transform 0.2s;
		flex-shrink: 0;
	}

	.chevron.open {
		transform: rotate(180deg);
	}

	.estate-dropdown {
		margin-top: 6px;
		background: rgba(26, 26, 46, 0.98);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 14px;
		overflow: hidden;
		max-height: 320px;
		overflow-y: auto;
	}

	.estate-option {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 14px;
		background: transparent;
		border: none;
		border-bottom: 1px solid rgba(255, 255, 255, 0.05);
		cursor: pointer;
		transition: background 0.15s;
		text-align: left;
		color: #fff;
	}

	.estate-option:last-child {
		border-bottom: none;
	}

	.estate-option:hover {
		background: rgba(255, 255, 255, 0.05);
	}

	.estate-option.active {
		background: rgba(0, 204, 102, 0.1);
	}

	.option-main {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.option-name {
		font-size: 13px;
		font-weight: 600;
	}

	.option-company {
		font-size: 11px;
		color: #888;
	}

	.option-area {
		font-size: 11px;
		color: #00cc66;
		font-weight: 500;
		white-space: nowrap;
	}

	/* ─── Bottom Sheet ─── */
	.bottom-sheet {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		z-index: 1000;
		background: #1a1a2e;
		border-radius: 20px 20px 0 0;
		max-height: 45vh;
		min-height: 60px;
		display: flex;
		flex-direction: column;
		transition: max-height 0.35s cubic-bezier(0.4, 0, 0.2, 1);
		box-shadow: 0 -4px 30px rgba(0, 0, 0, 0.5);
	}

	.bottom-sheet.expanded {
		max-height: 75vh;
	}

	.sheet-header {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 12px 16px 8px;
		background: none;
		border: none;
		cursor: pointer;
		gap: 6px;
		touch-action: manipulation;
	}

	.sheet-header:hover {
		background: rgba(255, 255, 255, 0.02);
	}

	.handle-bar {
		width: 36px;
		height: 4px;
		background: rgba(255, 255, 255, 0.2);
		border-radius: 2px;
	}

	.sheet-title {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 11px;
		color: #666;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	/* ─── Floating Panel Toggle ─── */
	.panel-toggle {
		position: absolute;
		bottom: 20px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 999;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: rgba(26, 26, 46, 0.9);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.15);
		color: #fff;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: all 0.3s ease;
		box-shadow: 0 4px 15px rgba(0, 0, 0, 0.4);
	}

	.panel-toggle:hover {
		background: rgba(0, 204, 102, 0.2);
		border-color: rgba(0, 204, 102, 0.4);
	}

	.panel-toggle.hidden {
		opacity: 0;
		pointer-events: none;
		transform: translateX(-50%) translateY(10px);
	}

	/* ─── Attribution ─── */
	.attribution {
		position: absolute;
		bottom: 4px;
		left: 8px;
		z-index: 500;
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 4px 8px;
		background: rgba(0, 0, 0, 0.6);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		border-radius: 6px;
		font-size: 9px;
		color: rgba(255, 255, 255, 0.6);
		pointer-events: none;
	}

	.attr-sep {
		opacity: 0.4;
	}

	/* ─── Tabs ─── */
	.tab-bar {
		display: flex;
		padding: 0 16px;
		gap: 4px;
		border-bottom: 1px solid rgba(255, 255, 255, 0.08);
	}

	.tab {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 12px 8px;
		background: none;
		border: none;
		border-bottom: 2px solid transparent;
		color: #666;
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.tab:hover {
		color: #aaa;
	}

	.tab.active {
		color: #00cc66;
		border-bottom-color: #00cc66;
	}

	/* ─── Sheet Content ─── */
	.sheet-content {
		flex: 1;
		overflow-y: auto;
		padding: 16px;
		padding-bottom: max(16px, env(safe-area-inset-bottom));
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 32px 16px;
		gap: 12px;
	}

	.empty-state p {
		margin: 0;
		font-size: 14px;
		color: #666;
		text-align: center;
	}

	/* ─── Estate Info ─── */
	.estate-info {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px;
		background: rgba(255, 255, 255, 0.04);
		border-radius: 12px;
		margin-bottom: 12px;
	}

	.estate-info-text {
		flex: 1;
		min-width: 0;
	}

	.estate-info-text h3 {
		margin: 0;
		font-size: 15px;
		font-weight: 700;
		color: #fff;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.estate-info-text p {
		margin: 2px 0 0;
		font-size: 12px;
		color: #888;
	}

	.run-btn {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: linear-gradient(135deg, #00cc66, #00a854);
		border: none;
		color: #fff;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		transition: all 0.2s;
		box-shadow: 0 4px 15px rgba(0, 204, 102, 0.3);
	}

	.run-btn:hover:not(:disabled) {
		transform: scale(1.05);
		box-shadow: 0 6px 20px rgba(0, 204, 102, 0.4);
	}

	.run-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.spinner {
		width: 20px;
		height: 20px;
		border: 2px solid rgba(255, 255, 255, 0.3);
		border-top-color: #fff;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	/* ─── Alerts ─── */
	.alert {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 12px;
		border-radius: 10px;
		font-size: 13px;
		margin-bottom: 12px;
	}

	.alert-error {
		background: rgba(255, 68, 68, 0.1);
		border: 1px solid rgba(255, 68, 68, 0.2);
		color: #ff6666;
	}

	.alert-success {
		background: rgba(0, 204, 102, 0.1);
		border: 1px solid rgba(0, 204, 102, 0.2);
		color: #00cc66;
	}

	.alert strong {
		color: #fff;
	}

	/* ─── Results ─── */
	.results-scroll {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.result-card {
		background: rgba(255, 255, 255, 0.04);
		border-radius: 14px;
		padding: 16px;
	}

	.card-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 12px;
	}

	.card-header h3 {
		margin: 0;
		font-size: 14px;
		font-weight: 700;
		color: #fff;
	}

	.status-pill {
		padding: 4px 12px;
		border-radius: 20px;
		font-size: 11px;
		font-weight: 700;
		color: #fff;
		letter-spacing: 0.5px;
	}

	.pixel-count {
		font-size: 12px;
		color: #888;
		font-weight: 500;
	}

	.metric-row {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		margin-bottom: 8px;
	}

	.metric-label {
		font-size: 12px;
		color: #888;
	}

	.metric-value {
		font-size: 24px;
		font-weight: 800;
	}

	.progress-bar {
		height: 6px;
		background: rgba(255, 255, 255, 0.08);
		border-radius: 3px;
		overflow: hidden;
		margin-bottom: 10px;
	}

	.progress-fill {
		height: 100%;
		border-radius: 3px;
		transition: width 0.6s ease;
	}

	.dominant {
		margin: 0 0 12px;
		font-size: 12px;
		color: #888;
	}

	/* ─── Composition Bars ─── */
	.composition {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.comp-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.comp-color {
		width: 10px;
		height: 10px;
		border-radius: 3px;
		flex-shrink: 0;
	}

	.comp-name {
		font-size: 12px;
		color: #aaa;
		width: 100px;
		flex-shrink: 0;
	}

	.comp-bar-wrapper {
		flex: 1;
		height: 6px;
		background: rgba(255, 255, 255, 0.06);
		border-radius: 3px;
		overflow: hidden;
	}

	.comp-bar {
		height: 100%;
		border-radius: 3px;
		transition: width 0.4s ease;
	}

	.comp-pct {
		font-size: 12px;
		font-weight: 600;
		color: #fff;
		width: 45px;
		text-align: right;
		flex-shrink: 0;
	}

	/* ─── Risk Section ─── */
	.risk-full {
		margin: 0 0 6px;
		font-size: 11px;
		color: #888;
	}

	.risk-desc {
		margin: 0 0 16px;
		font-size: 13px;
		color: #bbb;
		line-height: 1.5;
	}

	.stats-row {
		display: flex;
		gap: 8px;
	}

	.stat-chip {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 10px 4px;
		background: rgba(255, 255, 255, 0.04);
		border-radius: 10px;
		gap: 2px;
	}

	.stat-icon {
		font-size: 18px;
		line-height: 1;
	}

	.stat-num {
		font-size: 20px;
		font-weight: 800;
		color: #fff;
	}

	.stat-unit {
		font-size: 10px;
		color: #888;
		text-align: center;
	}

	/* ─── Risk Bars ─── */
	.risk-bars {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.risk-bar-row {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.risk-bar-label {
		display: flex;
		align-items: center;
		gap: 6px;
		width: 70px;
		flex-shrink: 0;
	}

	.risk-bar-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.risk-bar-label span {
		font-size: 12px;
		color: #aaa;
	}

	.risk-bar-track {
		flex: 1;
		height: 8px;
		background: rgba(255, 255, 255, 0.06);
		border-radius: 4px;
		overflow: hidden;
	}

	.risk-bar-fill {
		height: 100%;
		border-radius: 4px;
		transition: width 0.6s ease;
	}

	.risk-bar-pct {
		font-size: 12px;
		font-weight: 600;
		color: #fff;
		width: 35px;
		text-align: right;
		flex-shrink: 0;
	}

	/* ─── Legend ─── */
	.legend-card {
		background: rgba(255, 255, 255, 0.03);
		border-radius: 14px;
		padding: 14px;
	}

	.legend-card h4 {
		margin: 0 0 10px;
		font-size: 12px;
		font-weight: 600;
		color: #888;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	.legend-items {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.legend-item {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 12px;
		color: #aaa;
		line-height: 1.4;
	}

	.legend-item strong {
		color: #fff;
	}

	.legend-dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex-shrink: 0;
		margin-top: 2px;
	}

	/* ─── Desktop ─── */
	@media (min-width: 768px) {
		.bottom-sheet {
			left: auto;
			width: 420px;
			max-height: calc(100vh - 40px);
			bottom: 20px;
			border-radius: 20px;
			right: 20px;
		}

		.bottom-sheet.expanded {
			max-height: calc(100vh - 40px);
		}

		.sheet-title {
			font-size: 10px;
		}

		.panel-toggle {
			left: auto;
			right: 460px;
			bottom: 40px;
			transform: none;
		}

		.panel-toggle.hidden {
			transform: translateY(10px);
		}

		.attribution {
			bottom: 8px;
			left: 12px;
			font-size: 10px;
		}

		.estate-selector {
			max-width: 360px;
		}
	}

	/* ─── Large Desktop ─── */
	@media (min-width: 1200px) {
		.bottom-sheet {
			width: 440px;
			right: 32px;
			bottom: 32px;
			max-height: calc(100vh - 64px);
		}

		.panel-toggle {
			right: 490px;
			bottom: 50px;
		}

		:global(.leaflet-control-zoom) {
			margin-top: 16px !important;
		}
	}
</style>
