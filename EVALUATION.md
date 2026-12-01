# RESQ ProofLoop – Evaluation, Data Transparency & Limitations

This document provides the scientific methodology, data classification matrix, validation benchmarks, and operational limitations for hackathon evaluation of **RESQ ProofLoop**.

---

## 1. Data-Source & Output Classification Matrix

Every dataset and metric surfaced in RESQ ProofLoop is explicitly labeled with one of the following classifications:

| Component / Feed | Endpoint / Source | Classification | Refresh / Lag Behavior | Scientific Guardrail |
|---|---|---|---|---|
| **Open-Meteo Weather & Soil Moisture** | `api.open-meteo.com/v1/forecast` | `Live` | 5-min server cache; past 7d + 5d hourly/daily forecast | Stale live observations (>48h) trigger Evidence Verification failure. |
| **Open-Meteo Geocoding** | `geocoding-api.open-meteo.com/v1/search` | `Live` | 10-min server cache; user sector search | Validated query length & sanitized plain text. |
| **OpenStreetMap Essential Facilities** | Overpass API mirrors (`overpass-api.de`, `kumi.systems`, `private.coffee`) + Nominatim fallback | `Live` | 5-min bounded cache + in-flight deduplication | Structural coordinates only; live hospital bed counts and staffing are **not** inferred. |
| **OSRM Road Routing** | `router.project-osrm.org/route/v1/driving` | `Live` / `Calculated` | 5-min server cache | Normal-condition road geometry only; explicitly disclaims disaster road closures. |
| **GDACS Flood Bulletins** | `gdacs.org/gdacsapi/api/events/geteventlist/SEARCH` | `Live` | 10-min cache; 650 km filter around Chennai | Empty feed displays `0 active alerts`, never invented warnings. |
| **NASA POWER GPM Precipitation & Wetness** | `power.larc.nasa.gov/api/temporal/daily/point` | `Recently Updated` | 30-min cache; ~2-day satellite calibration lag | Used as rainfall/wetness cross-check alongside Open-Meteo. |
| **Copernicus / SRTM DEM 5-Point Slope Stencil** | `api.open-meteo.com/v1/elevation` | `Recently Updated` | 60-min cache; ~250m elevation stencil | Coarse terrain baseline; paired with sector-specific ghat geometry. |
| **Copernicus Sentinel-1 SAR OData** | `catalogue.dataspace.copernicus.eu/odata/v1/Products` | `Recently Updated` | 30-min cache; product overpass metadata only | Does not synthesize pixel-level flood rasters without authenticated processing. |
| **ISRO Bhuvan & GSI Bhukosh Portals** | Official Indian portal reachability probes | `Recently Updated` / `Historical` | 20-min cache; HTTP reachability check | Marked `Partial` / `Portal-Gated` when unauthenticated JSON/WMS rasters are unavailable. |
| **Chennai Flood & Nilgiris Landslide Benchmarks + NASA GLC** | `src/shared/tamilNaduData.ts` + `data.nasa.gov` GLC CSV | `Historical` | 12h cache (5-min negative cache on CSV timeout) | Used strictly for historical context and benchmark evaluation, never shown as live risk. |
| **Zone Hazard & Priority Indices** | `src/shared/resqEngine.ts` | `Calculated` | Deterministic client/server calculation | Weights sum strictly to `100%`; withheld (`0`) if core feeds fail. |
| **Scenario Lab Outputs & Road Closures** | `src/pages/ScenarioLabPage.tsx` | `Simulated` | User-triggered stress testing | Always labeled `SIMULATED`; never overwrites baseline telemetry. |
| **Seeded Field Evidence & Resource Ledger** | `src/services/storage.ts` | `Demonstration` | Stored in browser `localStorage` | Unverified field entries **never** alter algorithmic hazard scores; can be hidden via Live-Only toggle in Settings. |

---

## 2. Scientific Integrity & Guardrails

1. **No False Flood Confirmation:** Rainfall intensity and antecedent totals indicate urban runoff hazard only (`Chennai Flood Intelligence`). Street-level flooding is never confirmed without municipal drainage stage, reservoir discharge, or corroborated ground reports.
2. **No False Landslide Prediction:** Terrain slope steepness, cut-slope disturbance, and soil moisture indicate susceptibility only (`Nilgiris Landslide Intelligence`). Geotechnical field inspection is always required.
3. **Insufficient Evidence Withholding:** If live meteorological or DEM elevation data is unavailable or stale (>48h), `verifyAssessmentEvidence()` outputs `INSUFFICIENT EVIDENCE – RELIABLE ASSESSMENT NOT AVAILABLE.`, zeroes/withholds computed susceptibility scores, and blocks optimistic AI agent synthesis in both deterministic and Gemini modes.
4. **Advisory-Only Action Boundary:** RESQ ProofLoop is a decision-support tool and explicitly states that it does **not** dispatch real rescue teams or emergency vehicles.

---

## 3. Historical Holdout Validation Benchmark

Evaluated deterministically in `src/shared/validationMetrics.ts` against `TAMIL_NADU_HISTORICAL_VALIDATION_SET` (`n = 20` documented Chennai flood & Nilgiris landslide reference cases, `70/30` train/holdout split: `14 train / 6 test`):
- Metrics computed dynamically at runtime: **Precision**, **Recall**, **F1 Score**, **MAE**, **RMSE**, and **Brier Score**.
- Accessible interactively under **Reports → Historical Benchmark Validation**, alongside an interactive **Verify Missing-Evidence Guardrail** self-test.

---

## 4. Testing Guide

- **Unit & Integration Guardrail Tests:** `npm test` runs Vitest (`src/shared/__tests__/resqProofloop.test.ts`), verifying:
  - Missing/stale evidence triggering `INSUFFICIENT EVIDENCE`.
  - 100% factor-weight sums and score bounds on Chennai Flood & Nilgiris Landslide models.
  - Infrastructure isolation under simulated road closures and Priority Index consistency.
  - Cooperating Agent payload sanitization, score clamping, and Gemini insufficient-evidence withholding.
  - Holdout benchmark metrics and coordinate/input/XSS validation.
- **Type Safety & Production Build:** `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`).
- **Live HTTP API Checks:** `/api/health`, `/api/weather/geocode`, `/api/weather/forecast`, `/api/resq/chennai-flood`, `/api/resq/nilgiris-landslide`, `/api/resq/infrastructure`, `/api/rescue/route`, and `POST /api/resq/agents`.

---

## 5. Known Limitations

1. **No Real-Time Municipal Water-Depth or Piezometer Telemetry:** Public unauthenticated APIs do not expose live CMWSSB Chennai stormwater depth sensors, Chembarambakkam sluice discharge rates, or Nilgiris subsurface piezometer readings.
2. **Coarse ~250m DEM Stencil:** Open-Meteo Copernicus/SRTM elevation stencils smooth narrow road-cut escarpments in Coonoor/Mettupalayam; sector models incorporate documented ghat gradient baselines to compensate.
3. **Portal-Gated Official GIS Layers:** ISRO Bhuvan and GSI Bhukosh interactive portals do not offer unauthenticated REST GeoTIFF/vector streams for automated ingestion.
4. **Public Overpass & OSRM Rate Limits:** External OpenStreetMap Overpass mirrors can rate-limit cold requests; server-side bounded caching, in-flight deduplication, and Nominatim fallback mitigate transient failures.
5. **Client-Side Demonstration Persistence:** Vault evidence logs, staging assets, and saved scenario snapshots persist in browser `localStorage` rather than a multi-user database (appropriate for a stateless, zero-login hackathon evaluation prototype).
