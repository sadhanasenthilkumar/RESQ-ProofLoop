# RESQ ProofLoop – Evidence-Driven Disaster Intelligence and Adaptive Emergency Response System

**Tagline:** *From Evidence to Emergency Action.*

**RESQ ProofLoop** is a geographically focused, scientifically accountable disaster intelligence and emergency decision-support platform built for **two hazard domains in Tamil Nadu, India**:
1. **Urban Flooding** — Chennai, Tamil Nadu (`13.0827°N, 80.2707°E`)
2. **Landslides** — The Nilgiris, Tamil Nadu (`11.4102°N, 76.6950°E`)

No login is required to evaluate the live operational pipeline.

---

## 1. 7-Stage ProofLoop Analytical Workflow

`DATA COLLECTION → EVIDENCE VERIFICATION → HAZARD ANALYSIS → RISK ASSESSMENT → INFRASTRUCTURE IMPACT → RESPONSE PRIORITIZATION → SCENARIO SIMULATION`

1. **Data Collection:** Server-side aggregation from Open-Meteo (past 7d + 5d forecast + soil moisture + Copernicus/SRTM DEM elevation), NASA POWER GPM-calibrated rainfall, GDACS flood bulletins, Copernicus Sentinel-1 SAR product metadata, NASA Global Landslide Catalog, OpenStreetMap Overpass/Nominatim facilities, and OSRM road routing.
2. **Evidence Verification Engine:** Audits freshness (flagging live feeds >48h old), geographic coverage, missing telemetry, and institutional portal reachability (ISRO Bhuvan, GSI Bhukosh). Automatically surfaces `"INSUFFICIENT EVIDENCE – RELIABLE ASSESSMENT NOT AVAILABLE."` and withholds hazard/priority indices when core live meteorological or elevation feeds are absent.
3. **Hazard & Risk Analysis:** Transparent 100%-weighted factor models:
   - **Chennai Urban Flooding:** `30%` 24h Rainfall + `25%` 7d Antecedent Saturation + `25%` Low-Lying Elevation/Slope + `20%` Imperviousness & Drainage Constraint.
   - **The Nilgiris Landslides:** `35%` Terrain Slope Steepness + `25%` 7d Antecedent Rainfall & Soil Moisture + `20%` 24h Trigger Intensity + `20%` Cut-Slope Road/Geotechnical Sensitivity.
4. **Infrastructure Impact & OSRM Routing:** Maps real OpenStreetMap hospitals, clinics, schools, shelters, fire stations, and police stations against hazard zones and simulated road blockages, plus OSRM driving-route estimates.
5. **Response Prioritization:** Deterministic `Priority Index = 55% Hazard + 25% Exposed Population + 20% Access Constraint`.
6. **Scenario Lab (`SIMULATED`):** Stress-tests 24h/7d rainfall, target sectors, cut-slope saturation, and road closures with clear `SIMULATED` differentiation from live baselines.
7. **4 Cooperating AI Agents & Exportable Reports:** Agent 1 (Data Verification), Agent 2 (Hazard Analysis), Agent 3 (Infrastructure Impact), and Agent 4 (Response Planning), backed by deterministic synthesis or server-side Gemini (`@google/genai` `gemini-4-hydrogen`), plus JSON and print-ready PDF reporting.

---

## 2. Architecture

- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + Leaflet (`OpenStreetMap`) + Recharts (`src/pages/*`, `src/components/*`).
- **Shared Scientific Engine:** Pure deterministic TypeScript algorithms (`src/shared/resqEngine.ts`, `src/shared/evidence.ts`, `src/shared/validation.ts`, `src/shared/validationMetrics.ts`, `src/shared/tamilNaduData.ts`).
- **Backend Server (`server.ts`):** Express server running Vite middleware in development and serving static `dist/` in production, keeping `GEMINI_API_KEY` strictly server-side with bounded TTL caching, in-flight request deduplication, input validation, and HTTP security headers.

---

## 3. Environment Variables & Setup

Copy `.env.example` to `.env` (or configure Secrets in Google AI Studio / Cloud Run):

| Variable | Required | Scope | Purpose |
|---|---|---|---|
| `GEMINI_API_KEY` | Optional (for Gemini Agent synthesis) | Server-only | Enables live Gemini synthesis across the 4 Cooperating Agents; falls back cleanly to deterministic synthesis if omitted. |
| `APP_URL` | Runtime-injected | Server | Hosted application URL reference. |
| `PORT` | Optional (default `3000`) | Server | Listening port for Express (`0.0.0.0:$PORT`). |

### Local Development
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

### Build & Production Start (Cloud Run Ready)
Node `>=22` executes `server.ts` directly in production without extra transpile artifacts:
```bash
npm run build
NODE_ENV=production npm start
```

### Verification Commands
```bash
npm run lint    # TypeScript type-checking (tsc --noEmit)
npm test        # Vitest unit & guardrail suite
npm run build   # Production Vite bundle verification
```

---

## 4. Data Source Classification Summary

See [`EVALUATION.md`](./EVALUATION.md) for the complete source classification matrix (`Live`, `Recently Updated`, `Historical`, `Calculated`, `Simulated`, `Demonstration`), benchmark evaluation details, and scientific limitations.
