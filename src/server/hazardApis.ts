import {
  CHENNAI_CENTER,
  HISTORICAL_CHENNAI_FLOOD_EVENTS,
  HISTORICAL_NILGIRIS_LANDSLIDE_FALLBACK,
  NILGIRIS_CENTER,
} from '../shared/tamilNaduData.ts';
import type {
  ChennaiFloodPayload,
  ExternalSourceStatus,
  HistoricalHazardEvent,
  NilgirisLandslidePayload,
  RainfallSeriesPoint,
} from '../shared/types.ts';
import { sanitizePlainText, validateCoordinates } from '../shared/validation.ts';

const USER_AGENT = 'RESQ-ProofLoop-Intelligence/2.0';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const MAX_CACHE_ENTRIES = 100;
const ttlCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function setBoundedCache(key: string, entry: CacheEntry<unknown>) {
  if (ttlCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttlCache.keys().next().value;
    if (oldestKey !== undefined) {
      ttlCache.delete(oldestKey);
    }
  }
  ttlCache.set(key, entry);
}

async function cachedDedupe<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const existing = ttlCache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.value as T;
  }
  if (existing) {
    ttlCache.delete(key);
  }

  const running = inFlightRequests.get(key);
  if (running) {
    return running as Promise<T>;
  }

  const promise = loader()
    .then((result) => {
      setBoundedCache(key, { expiresAt: Date.now() + ttlMs, value: result });
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      headers: {
        'User-Agent': USER_AGENT,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

/* ============================================================================
   OPEN-METEO EXTENDED TELEMETRY (ANTECEDENT 7D + FORECAST 5D + SOIL + DEM)
   ============================================================================ */

interface ExtendedOpenMeteo {
  retrievedAt: string;
  elevationMeters: number | null;
  currentTempC: number;
  currentHumidityPercent: number;
  currentWindKmh: number;
  antecedent7dMm: number;
  forecast24hMm: number;
  forecast72hMm: number;
  peakHourlyMm: number;
  soilMoistureTopLayer: number | null;
  soilMoistureRootZone: number | null;
  rainfallSeries: RainfallSeriesPoint[];
  observationDate: string;
}

async function fetchExtendedOpenMeteo(
  latitude: number,
  longitude: number
): Promise<ExtendedOpenMeteo> {
  const key = `om-resq:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  return cachedDedupe(key, 5 * 60 * 1000, async () => {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', latitude.toFixed(4));
    url.searchParams.set('longitude', longitude.toFixed(4));
    url.searchParams.set('past_days', '7');
    url.searchParams.set('forecast_days', '5');
    url.searchParams.set('timezone', 'Asia/Kolkata');
    url.searchParams.set(
      'current',
      'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m'
    );
    url.searchParams.set(
      'hourly',
      'precipitation,soil_moisture_0_to_7cm,soil_moisture_7_to_28cm'
    );
    url.searchParams.set('daily', 'precipitation_sum');

    const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`Open-Meteo Forecast API returned HTTP ${res.status}.`);
    }

    const data = (await res.json()) as {
      elevation?: number;
      current?: Record<string, number | string>;
      hourly?: {
        time?: string[];
        precipitation?: number[];
        soil_moisture_0_to_7cm?: number[];
        soil_moisture_7_to_28cm?: number[];
      };
      daily?: {
        time?: string[];
        precipitation_sum?: number[];
      };
    };

    const retrievedAt = new Date().toISOString();
    const cur = data.current ?? {};
    const dailyTimes = data.daily?.time ?? [];
    const dailyPrecip = data.daily?.precipitation_sum ?? [];

    const rainfallSeries: RainfallSeriesPoint[] = [];
    let antecedent7dMm = 0;
    for (let i = 0; i < dailyTimes.length; i++) {
      const mm = Number(dailyPrecip[i] ?? 0);
      const isAntecedent = i < 7;
      if (isAntecedent) antecedent7dMm += mm;
      rainfallSeries.push({
        date: String(dailyTimes[i]),
        rainfallMm: Math.round(mm * 10) / 10,
        period: isAntecedent ? 'Antecedent' : 'Forecast',
      });
    }

    const forecastDays = rainfallSeries.filter((d) => d.period === 'Forecast');
    const forecast24hMm = forecastDays[0]?.rainfallMm ?? 0;
    const forecast72hMm =
      Math.round(
        forecastDays.slice(0, 3).reduce((sum, d) => sum + d.rainfallMm, 0) * 10
      ) / 10;

    const hourlyTimes = data.hourly?.time ?? [];
    const hourlyPrec = data.hourly?.precipitation ?? [];
    const smTop = data.hourly?.soil_moisture_0_to_7cm ?? [];
    const smRoot = data.hourly?.soil_moisture_7_to_28cm ?? [];

    const futureStartIdx = Math.min(hourlyTimes.length, 7 * 24);
    let peakHourlyMm = 0;
    for (let i = futureStartIdx; i < Math.min(hourlyTimes.length, futureStartIdx + 72); i++) {
      const p = Number(hourlyPrec[i] ?? 0);
      if (p > peakHourlyMm) peakHourlyMm = p;
    }

    const latestSoilIdx = Math.max(0, Math.min(smTop.length - 1, futureStartIdx));
    const topSmVal = smTop[latestSoilIdx];
    const rootSmVal = smRoot[latestSoilIdx];

    return {
      retrievedAt,
      elevationMeters: typeof data.elevation === 'number' ? data.elevation : null,
      currentTempC: Number(cur.temperature_2m ?? 0),
      currentHumidityPercent: Number(cur.relative_humidity_2m ?? 0),
      currentWindKmh: Number(cur.wind_speed_10m ?? 0),
      antecedent7dMm: Math.round(antecedent7dMm * 10) / 10,
      forecast24hMm: Math.round(forecast24hMm * 10) / 10,
      forecast72hMm,
      peakHourlyMm: Math.round(peakHourlyMm * 10) / 10,
      soilMoistureTopLayer:
        typeof topSmVal === 'number' && Number.isFinite(topSmVal)
          ? Math.round(topSmVal * 1000) / 1000
          : null,
      soilMoistureRootZone:
        typeof rootSmVal === 'number' && Number.isFinite(rootSmVal)
          ? Math.round(rootSmVal * 1000) / 1000
          : null,
      rainfallSeries,
      observationDate: String(cur.time ?? retrievedAt),
    };
  });
}

/* ============================================================================
   NASA POWER GPM-CALIBRATED PRECIPITATION & WETNESS
   ============================================================================ */

async function fetchNasaPowerPoint(
  latitude: number,
  longitude: number,
  coverageLabel: string
): Promise<{
  rain7dMm: number | null;
  soilWetness: number | null;
  status: ExternalSourceStatus;
}> {
  const key = `nasa-power:${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  return cachedDedupe(key, 30 * 60 * 1000, async () => {
    const retrievedAt = new Date().toISOString();
    const end = new Date();
    end.setDate(end.getDate() - 2);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

    const url =
      `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR,GWETTOP&community=RE` +
      `&longitude=${longitude.toFixed(3)}&latitude=${latitude.toFixed(3)}&start=${fmt(start)}&end=${fmt(end)}&format=JSON`;

    try {
      const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 8000);
      if (!res.ok) {
        return {
          rain7dMm: null,
          soilWetness: null,
          status: {
            name: 'NASA POWER GPM-Calibrated Precipitation',
            classification: 'Recently Updated',
            status: 'Unavailable',
            retrievedAt,
            observationDate: 'Unavailable',
            geographicCoverage: coverageLabel,
            dataQuality: 'Missing',
            confidenceLevel: 'Insufficient',
            detail: `NASA POWER returned HTTP ${res.status}.`,
            missingOrOutdated: 'Satellite rainfall cross-check temporarily unavailable.',
          },
        };
      }

      const json = (await res.json()) as {
        properties?: {
          parameter?: {
            PRECTOTCORR?: Record<string, number>;
            GWETTOP?: Record<string, number>;
          };
        };
      };

      const precMap = json.properties?.parameter?.PRECTOTCORR ?? {};
      const wetMap = json.properties?.parameter?.GWETTOP ?? {};

      const precKeys = Object.keys(precMap).sort();
      const latestDateKey = precKeys[precKeys.length - 1] ?? fmt(end);
      const formattedObsDate =
        latestDateKey.length === 8
          ? `${latestDateKey.slice(0, 4)}-${latestDateKey.slice(4, 6)}-${latestDateKey.slice(6, 8)}`
          : latestDateKey;

      const precVals = Object.values(precMap).filter((v) => Number.isFinite(v) && v >= 0);
      const wetVals = Object.values(wetMap).filter((v) => Number.isFinite(v) && v >= 0);

      const rain7dMm =
        precVals.length > 0 ? Math.round(precVals.reduce((s, v) => s + v, 0) * 10) / 10 : null;
      const soilWetness =
        wetVals.length > 0 ? Math.round(wetVals[wetVals.length - 1] * 100) / 100 : null;

      return {
        rain7dMm,
        soilWetness,
        status: {
          name: 'NASA POWER GPM-Calibrated Precipitation',
          classification: 'Recently Updated',
          status: rain7dMm !== null ? 'Available' : 'Partial',
          retrievedAt,
          observationDate: formattedObsDate,
          geographicCoverage: coverageLabel,
          dataQuality: rain7dMm !== null ? 'High' : 'Low',
          confidenceLevel: rain7dMm !== null ? 'High' : 'Low',
          detail:
            rain7dMm !== null
              ? `${precVals.length}-day GPM-calibrated rainfall total: ${rain7dMm} mm.`
              : 'NASA POWER returned fill values for most recent lagged dates.',
          missingOrOutdated:
            'NASA POWER carries a standard ~2-day satellite calibration lag; paired with Open-Meteo for near-real-time continuity.',
        },
      };
    } catch {
      return {
        rain7dMm: null,
        soilWetness: null,
        status: {
          name: 'NASA POWER GPM-Calibrated Precipitation',
          classification: 'Recently Updated',
          status: 'Unavailable',
          retrievedAt,
          observationDate: 'Unavailable',
          geographicCoverage: coverageLabel,
          dataQuality: 'Missing',
          confidenceLevel: 'Insufficient',
          detail: 'NASA POWER API request timed out.',
          missingOrOutdated: 'Satellite rainfall cross-check timed out.',
        },
      };
    }
  });
}

/* ============================================================================
   GDACS FLOOD BULLETINS (FILTERED FOR TAMIL NADU / SOUTH INDIA PROXIMITY)
   ============================================================================ */

async function fetchGdacsFloodAlertsNear(latitude: number, longitude: number) {
  const key = 'gdacs:FL';
  return cachedDedupe(key, 10 * 60 * 1000, async () => {
    const retrievedAt = new Date().toISOString();
    const apiUrl =
      'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=FL&alertlevel=Green;Orange;Red';
    try {
      const res = await fetchWithTimeout(apiUrl, { headers: { Accept: 'application/json' } }, 8000);
      if (!res.ok) {
        return {
          alerts: [],
          status: {
            name: 'GDACS Official Flood Bulletins',
            classification: 'Live' as const,
            status: 'Unavailable' as const,
            retrievedAt,
            observationDate: 'Unavailable',
            geographicCoverage: 'Tamil Nadu / Bay of Bengal Basin',
            dataQuality: 'Missing' as const,
            confidenceLevel: 'Insufficient' as const,
            detail: `GDACS API returned HTTP ${res.status}.`,
          },
        };
      }
      const json = (await res.json()) as { features?: unknown[] };
      const features = Array.isArray(json.features) ? json.features : [];
      const alerts: ChennaiFloodPayload['gdacsFloodAlertsNearby'] = [];

      for (const f of features) {
        if (!f || typeof f !== 'object') continue;
        const rec = f as {
          geometry?: { coordinates?: [number, number] };
          properties?: Record<string, unknown>;
        };
        const lon = Number(rec.geometry?.coordinates?.[0]);
        const lat = Number(rec.geometry?.coordinates?.[1]);
        if (!validateCoordinates(lat, lon)) continue;
        const dist = haversineKm(latitude, longitude, lat, lon);
        if (dist <= 650) {
          const props = rec.properties ?? {};
          alerts.push({
            id: `gdacs-fl-${String(props.eventid ?? alerts.length)}`,
            title: sanitizePlainText(String(props.name || props.eventname || 'GDACS Flood Bulletin'), 140),
            alertLevel: sanitizePlainText(String(props.alertlevel || 'Unknown'), 20),
            distanceKm: dist,
            fromDate: String(props.fromdate || ''),
            source: 'GDACS Official API (gdacs.org)',
          });
        }
      }

      alerts.sort((a, b) => a.distanceKm - b.distanceKm);
      return {
        alerts,
        status: {
          name: 'GDACS Official Flood Bulletins',
          classification: 'Live' as const,
          status: 'Available' as const,
          retrievedAt,
          observationDate: retrievedAt.slice(0, 10),
          geographicCoverage: 'Tamil Nadu / Bay of Bengal (650 km radius check)',
          dataQuality: 'High' as const,
          confidenceLevel: 'High' as const,
          detail:
            alerts.length > 0
              ? `${alerts.length} active GDACS Flood bulletin(s) within 650 km of Chennai.`
              : '0 active GDACS regional flood alerts within 650 km of Chennai.',
        },
      };
    } catch {
      return {
        alerts: [],
        status: {
          name: 'GDACS Official Flood Bulletins',
          classification: 'Live' as const,
          status: 'Unavailable' as const,
          retrievedAt,
          observationDate: 'Unavailable',
          geographicCoverage: 'Tamil Nadu / Bay of Bengal',
          dataQuality: 'Missing' as const,
          confidenceLevel: 'Insufficient' as const,
          detail: 'GDACS endpoint unreachable or timed out.',
        },
      };
    }
  });
}

/* ============================================================================
   COPERNICUS SENTINEL-1 SAR PRODUCT METADATA + ISRO BHUVAN / GSI PROBES
   ============================================================================ */

async function fetchSentinel1MetadataForChennai(): Promise<ExternalSourceStatus> {
  return cachedDedupe('sentinel1-chn', 30 * 60 * 1000, async () => {
    const retrievedAt = new Date().toISOString();
    const filter =
      "Collection/Name eq 'SENTINEL-1' and contains(Name,'GRD') and OData.CSC.Intersects(area=geography'SRID=4326;POLYGON((80.10 12.88,80.34 12.88,80.34 13.22,80.10 13.22,80.10 12.88))')";
    const url = `https://catalogue.dataspace.copernicus.eu/odata/v1/Products?$filter=${encodeURIComponent(filter)}&$orderby=ContentDate/Start desc&$top=3`;

    try {
      const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 7000);
      if (!res.ok) {
        return {
          name: 'Copernicus Sentinel-1 SAR (Flood Extent)',
          classification: 'Recently Updated',
          status: 'Unavailable',
          retrievedAt,
          observationDate: 'Unavailable',
          geographicCoverage: 'Chennai Metro Bounding Box',
          dataQuality: 'Missing',
          confidenceLevel: 'Insufficient',
          detail: `Copernicus Data Space OData API returned HTTP ${res.status}.`,
          missingOrOutdated:
            'Automated raster backscatter water segmentation requires authenticated tile download; no synthetic flood imagery generated.',
        };
      }
      const json = (await res.json()) as {
        value?: Array<{ Name?: string; ContentDate?: { Start?: string } }>;
      };
      const latest = json.value?.[0];
      const passDate = latest?.ContentDate?.Start?.slice(0, 10) || 'Unknown';
      return {
        name: 'Copernicus Sentinel-1 SAR (Flood Extent)',
        classification: 'Recently Updated',
        status: latest ? 'Partial' : 'Unavailable',
        retrievedAt,
        observationDate: passDate,
        geographicCoverage: 'Chennai Metro AOI (80.10°E–80.34°E, 12.88°N–13.22°N)',
        dataQuality: latest ? 'Moderate' : 'Missing',
        confidenceLevel: latest ? 'Moderate' : 'Insufficient',
        detail: latest
          ? `Latest Sentinel-1 GRD overpass product indexed: ${latest.Name} (${passDate}). Metadata verified; raw SAR backscatter water extraction requires local SNAP/raster processing.`
          : 'No recent Sentinel-1 GRD products returned in query.',
        missingOrOutdated:
          'Pixel-level SAR water mask is not rendered in real time without authenticated Copernicus tile processing.',
      };
    } catch {
      return {
        name: 'Copernicus Sentinel-1 SAR (Flood Extent)',
        classification: 'Recently Updated',
        status: 'Unavailable',
        retrievedAt,
        observationDate: 'Unavailable',
        geographicCoverage: 'Chennai Metro AOI',
        dataQuality: 'Missing',
        confidenceLevel: 'Insufficient',
        detail: 'Copernicus Data Space endpoint unreachable from server.',
        missingOrOutdated: 'SAR flood extent unavailable; relying on rainfall + DEM terrain assessment.',
      };
    }
  });
}

async function probeInstitutionalPortal(
  name: string,
  url: string,
  coverage: string,
  fallbackDetail: string
): Promise<ExternalSourceStatus> {
  return cachedDedupe(`portal:${name}`, 20 * 60 * 1000, async () => {
    const retrievedAt = new Date().toISOString();
    try {
      const res = await fetchWithTimeout(url, { method: 'GET' }, 5000);
      if (res.ok) {
        return {
          name,
          classification: 'Recently Updated',
          status: 'Partial',
          retrievedAt,
          observationDate: retrievedAt.slice(0, 10),
          geographicCoverage: coverage,
          dataQuality: 'Moderate',
          confidenceLevel: 'Moderate',
          detail: `${name} portal reachable (HTTP ${res.status}); WMS/raster layers require direct official portal inspection.`,
          missingOrOutdated: 'Direct automated GeoTIFF/vector raster extraction not licensed/exposed via unauthenticated JSON.',
        };
      }
      return {
        name,
        classification: 'Historical',
        status: 'Unavailable',
        retrievedAt,
        observationDate: 'Portal-Gated',
        geographicCoverage: coverage,
        dataQuality: 'Missing',
        confidenceLevel: 'Insufficient',
        detail: `${fallbackDetail} (HTTP ${res.status})`,
        missingOrOutdated: fallbackDetail,
      };
    } catch {
      return {
        name,
        classification: 'Historical',
        status: 'Unavailable',
        retrievedAt,
        observationDate: 'Portal-Gated',
        geographicCoverage: coverage,
        dataQuality: 'Missing',
        confidenceLevel: 'Insufficient',
        detail: fallbackDetail,
        missingOrOutdated: fallbackDetail,
      };
    }
  });
}

/* ============================================================================
   DEM 5-POINT ELEVATION & SLOPE STENCIL (OPEN-METEO COPERNICUS/SRTM DEM)
   ============================================================================ */

async function fetchDemSlopeEstimate(
  latitude: number,
  longitude: number
): Promise<{ elevationMeters: number | null; estimatedSlopeDegrees: number | null }> {
  const key = `dem-slope:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  return cachedDedupe(key, 60 * 60 * 1000, async () => {
    const dLat = 0.00225;
    const dLon = 0.00225 / Math.max(0.2, Math.cos((latitude * Math.PI) / 180));
    const lats = [latitude, latitude + dLat, latitude - dLat, latitude, latitude];
    const lons = [longitude, longitude, longitude, longitude + dLon, longitude - dLon];

    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats.map((x) => x.toFixed(5)).join(',')}&longitude=${lons.map((x) => x.toFixed(5)).join(',')}`;
    try {
      const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 8000);
      if (!res.ok) return { elevationMeters: null, estimatedSlopeDegrees: null };
      const json = (await res.json()) as { elevation?: number[] };
      const e = Array.isArray(json.elevation) ? json.elevation : [];
      if (e.length < 5) return { elevationMeters: e[0] ?? null, estimatedSlopeDegrees: null };

      const dzNorthSouth = (e[1] - e[2]) / 500;
      const dzEastWest = (e[3] - e[4]) / 500;
      const gradient = Math.sqrt(dzNorthSouth * dzNorthSouth + dzEastWest * dzEastWest);
      const slopeDeg = Math.round(((Math.atan(gradient) * 180) / Math.PI) * 10) / 10;

      return {
        elevationMeters: Math.round(e[0] * 10) / 10,
        estimatedSlopeDegrees: Number.isFinite(slopeDeg) ? slopeDeg : null,
      };
    } catch {
      return { elevationMeters: null, estimatedSlopeDegrees: null };
    }
  });
}

/* ============================================================================
   NASA GLOBAL LANDSLIDE CATALOG (CKAN CSV EXPORT — 24H CACHED)
   ============================================================================ */

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (csvText[i + 1] === '\n') i++;
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }
  return rows;
}

interface ParsedGlcRow {
  id: string;
  title: string;
  trigger: string;
  dateIso: string;
  latitude: number;
  longitude: number;
}

async function fetchNasaGlcForNilgiris(): Promise<{
  records: HistoricalHazardEvent[];
  status: ExternalSourceStatus;
}> {
  const neg = ttlCache.get('nasa-glc:neg');
  if (neg && neg.expiresAt > Date.now()) {
    return neg.value as { records: HistoricalHazardEvent[]; status: ExternalSourceStatus };
  }

  return cachedDedupe('nasa-glc:nilgiris-v1', 12 * 60 * 60 * 1000, async () => {
    const retrievedAt = new Date().toISOString();
    const url =
      'https://data.nasa.gov/docs/legacy/Global_Landslide_Catalog_Export/Global_Landslide_Catalog_Export_rows.csv';
    try {
      const res = await fetchWithTimeout(url, { headers: { Accept: 'text/csv' } }, 8000);
      if (!res.ok) {
        const fail = {
          records: [],
          status: {
            name: 'NASA Global Landslide Catalog (Nilgiris Filter)',
            classification: 'Historical' as const,
            status: 'Unavailable' as const,
            retrievedAt,
            observationDate: 'Archive (2007–2018)',
            geographicCoverage: 'The Nilgiris & Western Ghats (±2.5°)',
            dataQuality: 'Missing' as const,
            confidenceLevel: 'Insufficient' as const,
            detail: `NASA GLC CSV returned HTTP ${res.status}; using documented GSI/TNSDMA Nilgiris inventory.`,
          },
        };
        ttlCache.set('nasa-glc:neg', { expiresAt: Date.now() + 5 * 60 * 1000, value: fail });
        return fail;
      }

      const text = await res.text();
      const matrix = parseCsvRows(text);
      const header = (matrix[0] ?? []).map((h) => h.trim().toLowerCase());
      const idxId = header.indexOf('event_id');
      const idxTitle = header.indexOf('event_title');
      const idxTrigger = header.indexOf('landslide_trigger');
      const idxCategory = header.indexOf('landslide_category');
      const idxDate = header.indexOf('event_date');
      const idxLat = header.indexOf('latitude');
      const idxLon = header.indexOf('longitude');

      const matched: HistoricalHazardEvent[] = [];
      let totalValid = 0;

      for (let i = 1; i < matrix.length; i++) {
        const cols = matrix[i];
        const rawLat = (cols[idxLat] ?? '').trim();
        const rawLon = (cols[idxLon] ?? '').trim();
        if (!rawLat || !rawLon) continue;
        const lat = Number(rawLat);
        const lon = Number(rawLon);
        if (!validateCoordinates(lat, lon)) continue;
        totalValid++;

        if (
          Math.abs(lat - NILGIRIS_CENTER.latitude) <= 2.2 &&
          Math.abs(lon - NILGIRIS_CENTER.longitude) <= 2.2
        ) {
          const item: ParsedGlcRow = {
            id: `glc-${(cols[idxId] || String(i)).trim()}`,
            title: sanitizePlainText(cols[idxTitle] || 'Historical Western Ghats Landslide', 140),
            trigger: sanitizePlainText(cols[idxTrigger] || 'Rainfall trigger', 80),
            dateIso: sanitizePlainText(cols[idxDate] || '', 40),
            latitude: lat,
            longitude: lon,
          };
          matched.push({
            id: item.id,
            hazard: 'nilgiris-landslide',
            title: item.title,
            sectorName: sanitizePlainText(cols[idxCategory] || 'Nilgiris / Western Ghats', 60),
            dateIso: item.dateIso,
            rainfallContext: `Trigger: ${item.trigger}`,
            observedImpact: `Cataloged ${cols[idxCategory] || 'landslide'} event (${haversineKm(NILGIRIS_CENTER.latitude, NILGIRIS_CENTER.longitude, lat, lon)} km from Ooty).`,
            latitude: item.latitude,
            longitude: item.longitude,
            source: 'NASA Global Landslide Catalog (data.nasa.gov)',
            classification: 'Historical',
          });
        }
      }

      return {
        records: matched.slice(0, 25),
        status: {
          name: 'NASA Global Landslide Catalog (Nilgiris Filter)',
          classification: 'Historical' as const,
          status: 'Available' as const,
          retrievedAt,
          observationDate: '2007–2018 Catalog',
          geographicCoverage: 'The Nilgiris & Western Ghats (±2.2°)',
          dataQuality: 'High' as const,
          confidenceLevel: 'High' as const,
          detail: `Filtered ${matched.length} historical landslide event(s) near Nilgiris from ${totalValid} NASA GLC records.`,
          missingOrOutdated: 'Historical catalog covers archived events; does not reflect live slope displacements.',
        },
      };
    } catch {
      const fail = {
        records: [],
        status: {
          name: 'NASA Global Landslide Catalog (Nilgiris Filter)',
          classification: 'Historical' as const,
          status: 'Unavailable' as const,
          retrievedAt,
          observationDate: 'Archive',
          geographicCoverage: 'The Nilgiris & Western Ghats',
          dataQuality: 'Missing' as const,
          confidenceLevel: 'Insufficient' as const,
          detail: 'NASA GLC CSV download timed out; documented GSI/TNSDMA Nilgiris inventory remains active.',
        },
      };
      ttlCache.set('nasa-glc:neg', { expiresAt: Date.now() + 5 * 60 * 1000, value: fail });
      return fail;
    }
  });
}

/* ============================================================================
   PUBLIC EXPORTED INTELLIGENCE LOADERS (CHENNAI + NILGIRIS ONLY)
   ============================================================================ */

export async function getChennaiFloodIntelligence(
  latitude = CHENNAI_CENTER.latitude,
  longitude = CHENNAI_CENTER.longitude
): Promise<ChennaiFloodPayload> {
  const [om, nasaPower, gdacs, sentinel1, bhuvan] = await Promise.all([
    fetchExtendedOpenMeteo(latitude, longitude),
    fetchNasaPowerPoint(latitude, longitude, 'Chennai Coastal Basin (13.08°N, 80.27°E)'),
    fetchGdacsFloodAlertsNear(latitude, longitude),
    fetchSentinel1MetadataForChennai(),
    probeInstitutionalPortal(
      'ISRO Bhuvan NRSC Geo-Portal',
      'https://bhuvan-app1.nrsc.gov.in/bhuvan2d/bhuvan/bhuvan2d.php',
      'Tamil Nadu / Chennai',
      'ISRO Bhuvan web portal is interactive/portal-gated; automated GIS raster feeds are unavailable via unauthenticated server API.'
    ),
  ]);

  const sources: ExternalSourceStatus[] = [
    {
      name: 'Open-Meteo Rainfall & Copernicus DEM (Chennai)',
      classification: 'Live',
      status: 'Available',
      retrievedAt: om.retrievedAt,
      observationDate: om.observationDate,
      geographicCoverage: 'Chennai Metro (0.1° meteorological grid)',
      dataQuality: 'High',
      confidenceLevel: 'High',
      detail: `7d antecedent ${om.antecedent7dMm} mm · 24h forecast ${om.forecast24hMm} mm · DEM elev ${om.elevationMeters ?? '?'}m.`,
      missingOrOutdated: 'Does not include real-time CMWSSB street water-level sensors or Chembarambakkam reservoir release gate telemetry.',
    },
    nasaPower.status,
    gdacs.status,
    sentinel1,
    bhuvan,
    {
      name: 'Chennai Historical Flood Benchmark Inventory',
      classification: 'Historical',
      status: 'Available',
      retrievedAt: om.retrievedAt,
      observationDate: '2015–2023 Archives',
      geographicCoverage: 'Velachery, Pallikaranai, Adyar, T. Nagar, Cooum, Ennore',
      dataQuality: 'High',
      confidenceLevel: 'High',
      detail: `${HISTORICAL_CHENNAI_FLOOD_EVENTS.length} documented historical urban flood benchmarks (IMD / TNSDMA).`,
    },
  ];

  return {
    region: 'Chennai, Tamil Nadu, India',
    center: { latitude, longitude },
    retrievedAt: new Date().toISOString(),
    antecedent7dMm: om.antecedent7dMm,
    forecast24hMm: om.forecast24hMm,
    forecast72hMm: om.forecast72hMm,
    peakHourlyMm: om.peakHourlyMm,
    currentTempC: om.currentTempC,
    currentHumidityPercent: om.currentHumidityPercent,
    currentWindKmh: om.currentWindKmh,
    elevationMeters: om.elevationMeters,
    rainfallSeries: om.rainfallSeries,
    nasaPowerPrecipitationMm7d: nasaPower.rain7dMm,
    historicalEvents: HISTORICAL_CHENNAI_FLOOD_EVENTS,
    gdacsFloodAlertsNearby: gdacs.alerts,
    sarAndBhuvanStatus: [sentinel1, bhuvan],
    sources,
    disclaimer:
      'Rainfall accumulation indicates urban runoff hazard only. Rainfall alone NEVER predicts or confirms street-level flooding without drainage stage, reservoir discharge, or ground verification.',
  };
}

export async function getNilgirisLandslideIntelligence(
  latitude = NILGIRIS_CENTER.latitude,
  longitude = NILGIRIS_CENTER.longitude
): Promise<NilgirisLandslidePayload> {
  const [om, dem, nasaPower, glc, gsi, bhuvan] = await Promise.all([
    fetchExtendedOpenMeteo(latitude, longitude),
    fetchDemSlopeEstimate(latitude, longitude),
    fetchNasaPowerPoint(latitude, longitude, 'The Nilgiris Escarpment (11.41°N, 76.70°E)'),
    fetchNasaGlcForNilgiris(),
    probeInstitutionalPortal(
      'Geological Survey of India (GSI Bhukosh)',
      'https://bhukosh.gsi.gov.in/Bhukosh/Public',
      'Nilgiris District, Tamil Nadu',
      'GSI Bhukosh 1:50k landslide susceptibility service is portal-gated; consult official GSI Bhukosh maps directly.'
    ),
    probeInstitutionalPortal(
      'ISRO Bhuvan Landslide Inventory / NRSC',
      'https://bhuvan-app1.nrsc.gov.in/disaster/disaster.php?id=landslide',
      'Western Ghats / Nilgiris',
      'ISRO Bhuvan Landslide map portal requires interactive browser session; no unauthenticated API feed available.'
    ),
  ]);

  const combinedHistorical = [...HISTORICAL_NILGIRIS_LANDSLIDE_FALLBACK, ...glc.records];

  const sources: ExternalSourceStatus[] = [
    {
      name: 'Open-Meteo Rainfall & Soil Moisture (Nilgiris)',
      classification: 'Live',
      status: 'Available',
      retrievedAt: om.retrievedAt,
      observationDate: om.observationDate,
      geographicCoverage: 'The Nilgiris Plateau & Ghats',
      dataQuality: 'High',
      confidenceLevel: 'High',
      detail: `7d rain ${om.antecedent7dMm} mm · 24h forecast ${om.forecast24hMm} mm · Soil moisture ${om.soilMoistureTopLayer ?? 'N/A'} m³/m³.`,
    },
    {
      name: 'Copernicus / SRTM DEM 5-Point Slope Stencil',
      classification: 'Recently Updated',
      status: dem.elevationMeters !== null ? 'Available' : 'Unavailable',
      retrievedAt: om.retrievedAt,
      observationDate: 'Static DEM Baseline',
      geographicCoverage: 'The Nilgiris (~250m grid stencil)',
      dataQuality: dem.elevationMeters !== null ? 'Moderate' : 'Missing',
      confidenceLevel: dem.elevationMeters !== null ? 'Moderate' : 'Insufficient',
      detail:
        dem.estimatedSlopeDegrees !== null
          ? `DEM Elevation ${dem.elevationMeters} m · Regional stencil slope ${dem.estimatedSlopeDegrees}°.`
          : 'DEM elevation query unavailable.',
      missingOrOutdated: 'Coarse ~250m DEM smooths steep road-cut cliffs; sector baselines incorporate local ghat gradient.',
    },
    nasaPower.status,
    glc.status,
    gsi,
    bhuvan,
  ];

  return {
    region: 'The Nilgiris, Tamil Nadu, India',
    center: { latitude, longitude },
    retrievedAt: new Date().toISOString(),
    elevationMeters: dem.elevationMeters ?? om.elevationMeters,
    estimatedSlopeDegrees: dem.estimatedSlopeDegrees,
    antecedent7dMm: om.antecedent7dMm,
    forecast24hMm: om.forecast24hMm,
    forecast72hMm: om.forecast72hMm,
    soilMoistureTopLayer: om.soilMoistureTopLayer,
    soilMoistureRootZone: om.soilMoistureRootZone,
    nasaPowerRain7dMm: nasaPower.rain7dMm,
    nasaPowerSoilWetness: nasaPower.soilWetness,
    rainfallSeries: om.rainfallSeries,
    historicalLandslides: combinedHistorical,
    gsiAndBhuvanStatus: [gsi, bhuvan],
    sources,
    disclaimer:
      'High terrain susceptibility and rainfall-threshold exceedance NEVER represent a confirmed prediction of an imminent landslide. Geotechnical inspection is required.',
  };
}
