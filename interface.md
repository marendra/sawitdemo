# SawitAI API — Client Interface Guide

For Flutter, Web, and Mobile clients integrating with the SawitAI geospatial verification backend.

---

## Base URLs

| Environment | URL                                                        | Notes |
|---|------------------------------------------------------------|---|
| **Production (recommended)** | `https://sawitapi.tkraf.com`                               | Cloudflare Worker with KV cache. Add custom domain in Cloudflare dashboard. |
| **Direct (no cache)** | `https://sawitai-api-768446320727.asia-southeast1.run.app` | Cloud Run backend. Use only for debugging. |

Always use the Worker URL in production. It caches identical polygon queries for 30 days, returning responses in <50ms on cache hits.

---

## Authentication

All endpoints require an API key via the `X-API-Key` header.

```http
X-API-Key: <your-api-key>
```
the api key is : wnxxXV5GNbiXMRKsaAqDJrmNqTAvLLKHt9m-KNHvRAo
- Missing or invalid key → `401 Unauthorized`
- Auth is validated at the edge (Cloudflare Worker) before cache lookup or backend proxy.

---

## GeoJSON Input Format

The `geojson` field in request bodies accepts **any** of these GeoJSON types:

### Bare Geometry (recommended)
```json
{
  "type": "Polygon",
  "coordinates": [[[114.001, -2.008], [114.015, -2.008], [114.015, -2.019], [114.001, -2.019], [114.001, -2.008]]]
}
```

### Feature
```json
{
  "type": "Feature",
  "geometry": {
    "type": "Polygon",
    "coordinates": [[[114.001, -2.008], [114.015, -2.008], [114.015, -2.019], [114.001, -2.019], [114.001, -2.008]]]
  }
}
```

### FeatureCollection
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[114.001, -2.008], [114.015, -2.008], [114.015, -2.019], [114.001, -2.019], [114.001, -2.008]]]
      }
    }
  ]
}
```

**Requirements:**
- Must be `Polygon` or `MultiPolygon` geometry
- Coordinates must be `[longitude, latitude]` (WGS84 / EPSG:4326)
- First coordinate is used for region routing (Sumatera, Kalimantan, Jawa)
- Polygon must land within Indonesia's supported coverage area

---

## Endpoints

### 1. `POST /verify-legal`

Check EUDR 2020 and RSPO 2005 compliance for a land parcel.

**Request:**
```json
{
  "farmer_id": "F-001",
  "geojson": { "type": "Polygon", "coordinates": [...] }
}
```

**Response (200):**
```json
{
  "farmer_id": "F-001",
  "module": "LEGAL_COMPLIANCE",
  "eudr_2020": {
    "status": "APPROVED",
    "red_flag_percentage": 2.34,
    "dominant_cover": "Perkebunan Sawit",
    "komposisi_detail": {
      "Perkebunan Sawit": 78.5,
      "Hutan Alam": 12.1,
      "Semak Belukar": 9.4
    }
  },
  "rspo_2005": {
    "status": "REJECTED",
    "red_flag_percentage": 34.2,
    "dominant_cover": "Hutan Alam",
    "komposisi_detail": {
      "Hutan Alam": 55.0,
      "Mangrove": 20.0,
      "Perkebunan Sawit": 25.0
    }
  }
}
```

**Decision logic:**
- `status: "APPROVED"` if `red_flag_percentage` < 5%
- `status: "REJECTED"` if `red_flag_percentage` >= 5%

**Land cover codes in `komposisi_detail`:**

| Code | Indonesian Name | English |
|---|---|---|
| 3 | Hutan Alam | Natural Forest |
| 5 | Mangrove | Mangrove |
| 11 | Semak Belukar | Shrubland |
| 15 | Perkebunan Karet | Rubber Plantation |
| 21 | Mosaik Pertanian | Agricultural Mosaic |
| 30 | Pertambangan | Mining |
| 35 | Perkebunan Sawit | Oil Palm Plantation |
| 40 | Sawah | Rice Field |
| 76 | Hutan Rawa Gambut | Peat Swamp Forest |

---

### 2. `POST /analyze-ganoderma`

20-year Ganoderma risk summary. Returns dominant land cover per year and risk classification.

**Request:**
```json
{
  "farmer_id": "F-001",
  "geojson": { "type": "Polygon", "coordinates": [...] }
}
```

**Response (200):**
```json
{
  "farmer_id": "F-001",
  "module": "AGRONOMY_GANODERMA",
  "ganoderma_prediction": {
    "risk_level": "SANGAT TINGGI (Siklus Replanting / Sawit Generasi 2+)",
    "sawit_duration_years": 18,
    "karet_duration_years": 0,
    "gambut_duration_years": 0,
    "timeline": {
      "2003": "Perkebunan Sawit",
      "2004": "Perkebunan Sawit",
      "2005": "Perkebunan Sawit",
      "...": "...",
      "2022": "Perkebunan Sawit"
    }
  }
}
```

**Risk level values:**

| Risk Level | Condition |
|---|---|
| `RENDAH (Aman)` | Default — no oil palm or rubber history |
| `SEDANG (Sawit mulai menua, pantau pangkal batang)` | Oil palm ≥ 8 years |
| `TINGGI (Transisi dari Kebun Karet ke Sawit)` | Rubber ≥ 3 years AND oil palm > 0 years |
| `SANGAT TINGGI (Siklus Replanting / Sawit Generasi 2+)` | Oil palm ≥ 15 years |
| `SANGAT TINGGI (Lahan ex-Gambut: Drainase Buruk memicu miselium Ganoderma!)` | Peat > 0 years AND oil palm > 0 years |

---

### 3. `POST /analyze-ganoderma-vector`

Per-pixel Ganoderma risk map as GeoJSON FeatureCollection. Each 30m pixel is classified into a risk polygon with color. Designed for Flutter `PolygonLayer` rendering.

**Request:**
```json
{
  "farmer_id": "F-001",
  "geojson": { "type": "Polygon", "coordinates": [...] }
}
```

**Response (200):**
```json
{
  "farmer_id": "F-001",
  "module": "AGRONOMY_GANODERMA_VECTOR",
  "geojson": {
    "type": "FeatureCollection",
    "features": [
      {
        "type": "Feature",
        "geometry": {
          "type": "Polygon",
          "coordinates": [
            [
              [114.001060, -2.008004],
              [114.001060, -2.019053],
              [114.015074, -2.019053],
              [114.015074, -2.008004],
              [114.001060, -2.008004]
            ]
          ]
        },
        "properties": {
          "risk_level": "SEDANG",
          "fill_color": "#FFCC00"
        }
      },
      {
        "type": "Feature",
        "geometry": { "...": "..." },
        "properties": {
          "risk_level": "EKSTREM",
          "fill_color": "#FF0000"
        }
      }
    ]
  }
}
```

**Risk classification rules (applied in order, later overrides earlier):**

| Risk Level | `fill_color` | Condition |
|---|---|---|
| RENDAH | `#00CC66` (green) | Default |
| SEDANG | `#FFCC00` (yellow) | Elevation < 50m |
| TINGGI | `#FF9900` (orange) | Oil palm (code 35) in ≥ 15 of 23 years |
| EKSTREM | `#FF0000` (red) | EVER had rubber (code 9) or peat (code 76) |

**Properties on every feature:**
| Field | Type | Description |
|---|---|---|
| `risk_level` | `string` | `RENDAH` / `SEDANG` / `TINGGI` / `EKSTREM` |
| `fill_color` | `string` | Hex color for map rendering |

---

### 4. `GET /health`

Health check. No authentication required.

**Response (200):**
```json
{
  "status": "ok",
  "message": "SawitAI Geo-Verifier is running smoothly."
}
```

---

## Caching Behavior

The Cloudflare Worker caches responses based on the SHA-256 hash of `geojson.coordinates`.

| Header | Meaning |
|---|---|
| `X-Cache: HIT` | Response served from KV cache (<50ms) |
| `X-Cache: MISS` | Response fetched from Cloud Run, then cached |
| `X-Cache-Key` | Internal cache key (for debugging) |

**Cache TTL:** 30 days.

**Implications:**
- Same polygon coordinates + same endpoint = cached response (no compute cost)
- Different `farmer_id` with same coordinates = same cached result (farmer_id is not part of cache key)
- To force fresh analysis, slightly modify a coordinate (add 0.00001)

---

## Request Limits

The Worker enforces two guardrails to protect Cloud Run from expensive or OOM-prone requests:

| Limit | Value | What happens if exceeded |
|---|---|---|
| **Polygon vertices** | ≤ 500 | HTTP `413` with hint to simplify (QGIS / shapely) |
| **Bounding box area** | ≤ 500 km² | HTTP `413` with hint to split into estate blocks |

**Why these limits?**
- **Vertex limit:** `rasterio.mask` CPU scales with vertex count, but a 30 m COG doesn't gain accuracy from micro-boundaries.
- **Area limit:** A 500 km² polygon = ~555 000 pixels. Still fast, but beyond this the vector endpoint can produce multi-megabyte GeoJSONs and Cloud Run memory pressure rises.

**For large holdings (e.g. Sinar Mas, 50 000+ ha):**
Split your concession into estate / PT blocks and send one request per block. This is also more actionable — field managers need block-level risk maps, not a single blob for an entire province.

```python
# Example: split a large boundary into 1 000 ha blocks before uploading
from shapely.geometry import shape
from shapely.ops import unary_union

big_polygon = shape(geojson_dict)
blocks = split_into_grid(big_polygon, cell_size_km=3)  # ~1 000 ha each
for block in blocks:
    result = analyze_ganoderma_vector(farmerId="PT-001-A", geojson=mapping(block))
```

---

## Error Responses

All errors return JSON with an `error` field.

| Status | Cause | Example |
|---|---|---|
| `400` | Invalid JSON or missing geojson | `{"error": "Invalid JSON in request body."}` |
| `401` | Missing or wrong API key | `{"error": "Invalid or missing API key."}` |
| `404` | Unknown endpoint | `{"error": "Not found", "allowed": [...]}` |
| `405` | Non-POST request | `{"error": "Method not allowed. Only POST is accepted."}` |
| `413` | Polygon > 500 vertices | `{"error": "Polygon too complex (501 vertices)...", "hint": "Simplify your boundary..."}` |
| `413` | Polygon bbox > 500 km² | `{"error": "Polygon bounding box too large (1848 km²)...", "hint": "Split your concession into estate blocks..."}` |
| `500` | Backend error (polygon outside coverage, etc.) | `{"detail": "Poligon berada di luar jangkauan peta..."}` |
| `502` | Worker cannot reach backend | `{"error": "Unable to reach backend service."}` |

---

## Flutter Integration Example

```dart
import 'dart:convert';
import 'package:http/http.dart' as http;

const baseUrl = 'https://sawitapi.tkraf.com';
const apiKey = 'YOUR_API_KEY';

Future<Map<String, dynamic>> verifyLegal({
  required String farmerId,
  required Map<String, dynamic> geojson,
}) async {
  final response = await http.post(
    Uri.parse('$baseUrl/verify-legal'),
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey,
    },
    body: jsonEncode({
      'farmer_id': farmerId,
      'geojson': geojson,
    }),
  );
  return jsonDecode(response.body);
}

Future<Map<String, dynamic>> analyzeGanodermaVector({
  required String farmerId,
  required Map<String, dynamic> geojson,
}) async {
  final response = await http.post(
    Uri.parse('$baseUrl/analyze-ganoderma-vector'),
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey,
    },
    body: jsonEncode({
      'farmer_id': farmerId,
      'geojson': geojson,
    }),
  );
  return jsonDecode(response.body);
}

// Usage with flutter_map PolygonLayer:
// final result = await analyzeGanodermaVector(farmerId: 'F-001', geojson: polygon);
// final features = result['geojson']['features'] as List;
// for (final feature in features) {
//   final color = feature['properties']['fill_color']; // "#FFCC00"
//   final coords = feature['geometry']['coordinates'][0]; // ring
//   // Convert to LatLng list and add to PolygonLayer
// }
```

---

## JavaScript / Web Integration Example

```javascript
const BASE_URL = 'https://sawitapi.tkraf.com';
const API_KEY = 'YOUR_API_KEY';

async function verifyLegal(farmerId, geojson) {
  const res = await fetch(`${BASE_URL}/verify-legal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
    body: JSON.stringify({ farmer_id: farmerId, geojson }),
  });
  return res.json();
}

async function analyzeGanodermaVector(farmerId, geojson) {
  const res = await fetch(`${BASE_URL}/analyze-ganoderma-vector`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
    body: JSON.stringify({ farmer_id: farmerId, geojson }),
  });
  return res.json();
}

// Usage with Leaflet/MapLibre:
// const result = await analyzeGanodermaVector('F-001', polygonGeojson);
// L.geoJSON(result.geojson, {
//   style: (feature) => ({
//     fillColor: feature.properties.fill_color,
//     fillOpacity: 0.6,
//     weight: 0,
//   })
// }).addTo(map);
```
