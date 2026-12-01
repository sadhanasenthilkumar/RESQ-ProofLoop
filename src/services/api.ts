import type {
  ChennaiFloodPayload,
  CooperatingAgentsReport,
  EstimatedRouteResponse,
  EvidenceVerificationSummary,
  GeocodedLocation,
  InfrastructureImpactItem,
  NilgirisLandslidePayload,
  PriorityLocationRank,
  RescueFacilitiesResponse,
  ResqHazardType,
  WeatherReport,
  ZoneRiskAssessment,
} from '../shared/types.ts';

const clientInFlight = new Map<string, Promise<unknown>>();

async function dedupeGet<T>(url: string): Promise<T> {
  const existing = clientInFlight.get(url);
  if (existing) {
    return existing as Promise<T>;
  }
  const req = fetch(url)
    .then(async (res) => {
      const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || `Request failed with status ${res.status}`);
      }
      return payload;
    })
    .finally(() => {
      clientInFlight.delete(url);
    });
  clientInFlight.set(url, req);
  return req;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || `Request failed with status ${res.status}`);
  }
  return payload;
}

export async function fetchApiHealth(): Promise<{
  status: string;
  service: string;
  timestamp: string;
  geminiConfigured: boolean;
}> {
  return dedupeGet('/api/health');
}

export async function searchLocationsApi(query: string): Promise<{
  results: GeocodedLocation[];
  source: string;
  retrievedAt: string;
}> {
  return dedupeGet(`/api/weather/geocode?q=${encodeURIComponent(query)}`);
}

export async function fetchWeatherForecastApi(
  lat: number,
  lon: number,
  name?: string
): Promise<WeatherReport> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
  });
  if (name) params.set('name', name);
  return dedupeGet(`/api/weather/forecast?${params.toString()}`);
}

export async function fetchChennaiFloodApi(
  lat?: number,
  lon?: number
): Promise<ChennaiFloodPayload> {
  const params = new URLSearchParams();
  if (lat !== undefined && lon !== undefined) {
    params.set('lat', String(lat));
    params.set('lon', String(lon));
  }
  const q = params.toString();
  return dedupeGet(`/api/resq/chennai-flood${q ? `?${q}` : ''}`);
}

export async function fetchNilgirisLandslideApi(
  lat?: number,
  lon?: number
): Promise<NilgirisLandslidePayload> {
  const params = new URLSearchParams();
  if (lat !== undefined && lon !== undefined) {
    params.set('lat', String(lat));
    params.set('lon', String(lon));
  }
  const q = params.toString();
  return dedupeGet(`/api/resq/nilgiris-landslide${q ? `?${q}` : ''}`);
}

export async function fetchRegionInfrastructureApi(
  region: 'chennai' | 'nilgiris',
  lat?: number,
  lon?: number,
  radiusMeters?: number,
  label?: string
): Promise<RescueFacilitiesResponse> {
  const params = new URLSearchParams({ region });
  if (lat !== undefined && lon !== undefined) {
    params.set('lat', String(lat));
    params.set('lon', String(lon));
  }
  if (radiusMeters !== undefined) params.set('radius', String(radiusMeters));
  if (label) params.set('label', label);
  return dedupeGet(`/api/resq/infrastructure?${params.toString()}`);
}

export async function fetchEstimatedRouteApi(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): Promise<EstimatedRouteResponse> {
  const params = new URLSearchParams({
    fromLat: String(fromLat),
    fromLon: String(fromLon),
    toLat: String(toLat),
    toLon: String(toLon),
  });
  return dedupeGet(`/api/rescue/route?${params.toString()}`);
}

export async function runCooperatingAgentsApi(payload: {
  hazard: ResqHazardType;
  verification: EvidenceVerificationSummary;
  zones: ZoneRiskAssessment[];
  infrastructure: InfrastructureImpactItem[];
  priorities: PriorityLocationRank[];
  mode: 'deterministic' | 'gemini';
}): Promise<CooperatingAgentsReport> {
  const res = await fetch('/api/resq/agents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}
