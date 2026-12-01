import type {
  EstimatedRouteResponse,
  GeocodedLocation,
  RescueFacilitiesResponse,
  RescueFacility,
  RescueFacilityCategory,
  WeatherDailyPoint,
  WeatherHourlyPoint,
  WeatherReport,
} from '../shared/types.ts';
import { sanitizePlainText, validateCoordinates } from '../shared/validation.ts';

const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export function weatherCodeToLabel(code: number): string {
  return WMO_WEATHER_LABELS[code] ?? `Weather condition (WMO ${code})`;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 12000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const MAX_CACHE_ENTRIES = 120;
const apiCache = new Map<string, { expiresAt: number; value: unknown }>();
const inFlightRequests = new Map<string, Promise<unknown>>();

async function cachedDedupe<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const cached = apiCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }
  if (cached) {
    apiCache.delete(key);
  }

  const running = inFlightRequests.get(key);
  if (running) {
    return running as Promise<T>;
  }

  const promise = loader()
    .then((value) => {
      if (apiCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = apiCache.keys().next().value;
        if (oldestKey !== undefined) {
          apiCache.delete(oldestKey);
        }
      }
      apiCache.set(key, { expiresAt: Date.now() + ttlMs, value });
      return value;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export async function geocodeLocation(query: string): Promise<{
  results: GeocodedLocation[];
  source: string;
  retrievedAt: string;
}> {
  const cleanQuery = sanitizePlainText(query, 100);
  if (cleanQuery.length < 2) {
    throw new Error('Search query must be at least 2 characters.');
  }

  return cachedDedupe(`geocode:${cleanQuery.toLowerCase()}`, 10 * 60 * 1000, async () => {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', cleanQuery);
    url.searchParams.set('count', '8');
    url.searchParams.set('language', 'en');
    url.searchParams.set('format', 'json');

    const res = await fetchWithTimeout(url.toString(), {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Open-Meteo Geocoding returned HTTP ${res.status}.`);
    }

    const raw = (await res.json()) as { results?: unknown[] };
    const items = Array.isArray(raw.results) ? raw.results : [];

    const results: GeocodedLocation[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const lat = Number(rec.latitude);
      const lon = Number(rec.longitude);
      if (!validateCoordinates(lat, lon)) continue;
      results.push({
        id: Number(rec.id) || Math.round((lat + 90) * 100000 + (lon + 180) * 100),
        name: sanitizePlainText(String(rec.name ?? 'Unknown'), 120),
        admin1: typeof rec.admin1 === 'string' ? sanitizePlainText(rec.admin1, 100) : undefined,
        country: typeof rec.country === 'string' ? sanitizePlainText(rec.country, 80) : 'Unknown',
        latitude: lat,
        longitude: lon,
        timezone: typeof rec.timezone === 'string' ? sanitizePlainText(rec.timezone, 60) : undefined,
        population: typeof rec.population === 'number' ? rec.population : undefined,
      });
    }

    return {
      results,
      source: 'Open-Meteo Geocoding API',
      retrievedAt: new Date().toISOString(),
    };
  });
}

export async function fetchOpenMeteoWeather(
  latitude: number,
  longitude: number,
  locationName?: string
): Promise<WeatherReport> {
  if (!validateCoordinates(latitude, longitude)) {
    throw new Error('Invalid latitude or longitude coordinates.');
  }

  const key = `weather:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const report = await cachedDedupe(key, 5 * 60 * 1000, async () => {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', latitude.toFixed(4));
    url.searchParams.set('longitude', longitude.toFixed(4));
    url.searchParams.set(
      'current',
      'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code'
    );
    url.searchParams.set(
      'hourly',
      'temperature_2m,precipitation_probability,precipitation,wind_speed_10m'
    );
    url.searchParams.set(
      'daily',
      'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max'
    );
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('forecast_days', '5');

    const res = await fetchWithTimeout(url.toString(), {
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Open-Meteo Forecast API returned HTTP ${res.status}.`);
    }

    const data = (await res.json()) as Record<string, unknown>;
    const currentRaw = data.current as Record<string, unknown> | undefined;
    const hourlyRaw = data.hourly as Record<string, unknown[]> | undefined;
    const dailyRaw = data.daily as Record<string, unknown[]> | undefined;

    if (!currentRaw || typeof currentRaw.temperature_2m !== 'number') {
      throw new Error('Open-Meteo response missing current weather observations.');
    }

    const weatherCode = Number(currentRaw.weather_code ?? 0);

    const hourly: WeatherHourlyPoint[] = [];
    if (hourlyRaw && Array.isArray(hourlyRaw.time)) {
      const limit = Math.min(24, hourlyRaw.time.length);
      for (let i = 0; i < limit; i++) {
        const timeStr = String(hourlyRaw.time[i] ?? '');
        const hhmm = timeStr.includes('T') ? timeStr.split('T')[1].slice(0, 5) : timeStr;
        hourly.push({
          time: timeStr,
          hourLabel: hhmm,
          temperatureC: Number(hourlyRaw.temperature_2m?.[i] ?? 0),
          precipitationProbability: Number(hourlyRaw.precipitation_probability?.[i] ?? 0),
          precipitationMm: Number(hourlyRaw.precipitation?.[i] ?? 0),
          windSpeedKmh: Number(hourlyRaw.wind_speed_10m?.[i] ?? 0),
        });
      }
    }

    const daily: WeatherDailyPoint[] = [];
    if (dailyRaw && Array.isArray(dailyRaw.time)) {
      for (let i = 0; i < dailyRaw.time.length; i++) {
        daily.push({
          date: String(dailyRaw.time[i] ?? ''),
          tempMaxC: Number(dailyRaw.temperature_2m_max?.[i] ?? 0),
          tempMinC: Number(dailyRaw.temperature_2m_min?.[i] ?? 0),
          precipitationSumMm: Number(dailyRaw.precipitation_sum?.[i] ?? 0),
          windSpeedMaxKmh: Number(dailyRaw.wind_speed_10m_max?.[i] ?? 0),
        });
      }
    }

    return {
      locationName: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
      latitude,
      longitude,
      timezone: typeof data.timezone === 'string' ? data.timezone : 'UTC',
      source: 'Open-Meteo Forecast API (api.open-meteo.com)',
      retrievedAt: new Date().toISOString(),
      current: {
        temperatureC: Number(currentRaw.temperature_2m),
        humidityPercent: Number(currentRaw.relative_humidity_2m ?? 0),
        precipitationMm: Number(currentRaw.precipitation ?? 0),
        windSpeedKmh: Number(currentRaw.wind_speed_10m ?? 0),
        weatherCode,
        weatherLabel: weatherCodeToLabel(weatherCode),
        observationTime: String(currentRaw.time ?? new Date().toISOString()),
      },
      hourly,
      daily,
    };
  });

  const cleanLabel = sanitizePlainText(locationName || '', 120);
  return cleanLabel ? { ...report, locationName: cleanLabel } : report;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

function mapOsmTagsToCategory(tags: Record<string, string>): RescueFacilityCategory | null {
  if (tags.amenity === 'hospital') return 'hospital';
  if (tags.amenity === 'clinic') return 'clinic';
  if (tags.amenity === 'school') return 'school';
  if (tags.amenity === 'shelter' || tags.social_facility === 'shelter') return 'shelter';
  if (tags.emergency === 'assembly_point') return 'assembly_point';
  if (tags.amenity === 'fire_station') return 'fire_station';
  if (tags.amenity === 'police') return 'police';
  return null;
}

// Bounded facility & route caching handled via cachedDedupe above.

async function fetchFromOverpassMirror(endpoint: string, query: string): Promise<{ elements?: unknown[] }> {
  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json',
        'User-Agent': 'CRISISYNC-Hackathon-Prototype/1.0',
      },
      body: `data=${encodeURIComponent(query)}`,
    },
    8000
  );
  if (!res.ok) {
    throw new Error(`Overpass endpoint returned HTTP ${res.status}.`);
  }
  const json = (await res.json()) as { elements?: unknown[] };
  if (!Array.isArray(json.elements)) {
    throw new Error('Invalid Overpass response format.');
  }
  return json;
}

async function fetchFromOsmNominatimFallback(
  latitude: number,
  longitude: number,
  radiusMeters: number
): Promise<RescueFacility[]> {
  const latDelta = radiusMeters / 111320;
  const lonDelta = radiusMeters / (111320 * Math.max(0.2, Math.cos((latitude * Math.PI) / 180)));
  const left = (longitude - lonDelta).toFixed(4);
  const right = (longitude + lonDelta).toFixed(4);
  const top = (latitude + latDelta).toFixed(4);
  const bottom = (latitude - latDelta).toFixed(4);
  const viewbox = `${left},${top},${right},${bottom}`;

  const queries: Array<{ term: string; category: RescueFacilityCategory }> = [
    { term: 'hospital', category: 'hospital' },
    { term: 'school', category: 'school' },
    { term: 'fire station', category: 'fire_station' },
    { term: 'police', category: 'police' },
    { term: 'clinic', category: 'clinic' },
    { term: 'shelter', category: 'shelter' },
  ];

  const results = await Promise.allSettled(
    queries.map(async ({ term, category }) => {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', term);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('viewbox', viewbox);
      url.searchParams.set('bounded', '1');
      url.searchParams.set('limit', '8');
      url.searchParams.set('addressdetails', '1');

      const res = await fetchWithTimeout(
        url.toString(),
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'CRISISYNC-Hackathon-Prototype/1.0',
          },
        },
        7000
      );
      if (!res.ok) return [] as RescueFacility[];
      const items = (await res.json()) as Array<{
        place_id?: number;
        lat?: string;
        lon?: string;
        name?: string;
        display_name?: string;
      }>;
      if (!Array.isArray(items)) return [] as RescueFacility[];

      return items
        .map((item, idx): RescueFacility | null => {
          const lat = Number(item.lat);
          const lon = Number(item.lon);
          if (!validateCoordinates(lat, lon)) return null;
          const dist = haversineKm(latitude, longitude, lat, lon);
          if (dist * 1000 > radiusMeters * 1.25) return null;
          return {
            id: `nom-${category}-${item.place_id ?? idx}`,
            name: sanitizePlainText(item.name || item.display_name?.split(',')[0] || term, 140),
            category,
            latitude: lat,
            longitude: lon,
            distanceKm: dist,
            address: sanitizePlainText(item.display_name || 'OpenStreetMap Nominatim record', 180),
            dataNote: 'OpenStreetMap structural record — live bed capacity & operational status unknown.',
          };
        })
        .filter((x): x is RescueFacility => x !== null);
    })
  );

  const merged: RescueFacility[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') {
      merged.push(...r.value);
    }
  }
  merged.sort((a, b) => a.distanceKm - b.distanceKm);
  return merged;
}

export async function fetchNearbyRescueFacilities(
  latitude: number,
  longitude: number,
  radiusMeters = 5000,
  label = ''
): Promise<RescueFacilitiesResponse> {
  if (!validateCoordinates(latitude, longitude)) {
    throw new Error('Invalid coordinates for facility search.');
  }
  const clampedRadius = Math.max(500, Math.min(15000, Math.round(radiusMeters)));
  const cacheKey = `facilities:${latitude.toFixed(3)},${longitude.toFixed(3)},${clampedRadius}`;

  const payload = await cachedDedupe(cacheKey, 5 * 60 * 1000, async () => {
    const overpassQuery = `[out:json][timeout:8];
(
  nwr["amenity"~"^(hospital|clinic|school|shelter|fire_station|police)$"](around:${clampedRadius},${latitude},${longitude});
  nwr["emergency"="assembly_point"](around:${clampedRadius},${latitude},${longitude});
);
out center 40;`;

    const endpoints = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://overpass.private.coffee/api/interpreter',
    ];

    let rawJson: { elements?: unknown[] } | null = null;
    let sourceName = 'OpenStreetMap Overpass API';
    let facilities: RescueFacility[] = [];

    try {
      rawJson = await Promise.any(endpoints.map((ep) => fetchFromOverpassMirror(ep, overpassQuery)));
    } catch {
      rawJson = null;
    }

    if (rawJson && Array.isArray(rawJson.elements)) {
      for (const el of rawJson.elements) {
        if (!el || typeof el !== 'object') continue;
        const rec = el as {
          id?: number;
          type?: string;
          lat?: number;
          lon?: number;
          center?: { lat?: number; lon?: number };
          tags?: Record<string, string>;
        };
        const tags = rec.tags ?? {};
        const category = mapOsmTagsToCategory(tags);
        if (!category) continue;

        const lat = typeof rec.lat === 'number' ? rec.lat : rec.center?.lat;
        const lon = typeof rec.lon === 'number' ? rec.lon : rec.center?.lon;
        if (typeof lat !== 'number' || typeof lon !== 'number' || !validateCoordinates(lat, lon)) {
          continue;
        }

        const addressParts = [
          tags['addr:housenumber'],
          tags['addr:street'],
          tags['addr:city'],
        ].filter(Boolean);

        const categoryDefaultName: Record<RescueFacilityCategory, string> = {
          hospital: 'Unnamed Hospital (OSM)',
          clinic: 'Unnamed Clinic (OSM)',
          school: 'Unnamed School (OSM)',
          shelter: 'Unnamed Shelter (OSM)',
          assembly_point: 'Emergency Assembly Point (OSM)',
          fire_station: 'Unnamed Fire Station (OSM)',
          police: 'Unnamed Police Station (OSM)',
        };

        facilities.push({
          id: `${rec.type ?? 'node'}-${rec.id ?? facilities.length}`,
          name: sanitizePlainText(tags.name || categoryDefaultName[category], 140),
          category,
          latitude: lat,
          longitude: lon,
          distanceKm: haversineKm(latitude, longitude, lat, lon),
          address:
            addressParts.length > 0
              ? sanitizePlainText(addressParts.join(' '), 180)
              : 'Address not listed in OSM tags',
          phone: tags.phone || tags['contact:phone'] || undefined,
          operator: tags.operator ? sanitizePlainText(tags.operator, 100) : undefined,
          dataNote: 'OpenStreetMap structural tag only — live bed capacity & operational status unknown.',
        });
      }
      facilities.sort((a, b) => a.distanceKm - b.distanceKm);
    } else {
      facilities = await fetchFromOsmNominatimFallback(latitude, longitude, clampedRadius);
      sourceName = 'OpenStreetMap Nominatim Search API (Overpass fallback)';
      if (facilities.length === 0) {
        throw new Error(
          'OpenStreetMap Overpass mirrors are currently rate-limited and no fallback facilities were returned for this sector. Retry in a moment.'
        );
      }
    }

    return {
      center: {
        latitude,
        longitude,
        label: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
      },
      radiusMeters: clampedRadius,
      source: sourceName,
      retrievedAt: new Date().toISOString(),
      disclaimer:
        'Facility locations come from OpenStreetMap contributor data. Capacity, staffing, power status, and live availability are NOT provided and must be confirmed directly.',
      facilities: facilities.slice(0, 35),
    };
  });

  const cleanLabel = sanitizePlainText(label || '', 120);
  if (!cleanLabel) return payload;
  return {
    ...payload,
    center: {
      ...payload.center,
      label: cleanLabel,
    },
  };
}

export async function fetchEstimatedRoute(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): Promise<EstimatedRouteResponse> {
  if (!validateCoordinates(fromLat, fromLon) || !validateCoordinates(toLat, toLon)) {
    throw new Error('Invalid origin or destination coordinates for route calculation.');
  }

  const key = `osrm:${fromLat.toFixed(4)},${fromLon.toFixed(4)}->${toLat.toFixed(4)},${toLon.toFixed(4)}`;
  return cachedDedupe(key, 5 * 60 * 1000, async () => {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLon.toFixed(5)},${fromLat.toFixed(5)};${toLon.toFixed(5)},${toLat.toFixed(5)}?overview=full&geometries=geojson`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 10000);

    if (!res.ok) {
      throw new Error(`OSRM Routing service returned HTTP ${res.status}.`);
    }

    const raw = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };

    if (raw.code !== 'Ok' || !Array.isArray(raw.routes) || raw.routes.length === 0) {
      throw new Error('No drivable road route found between the selected coordinates.');
    }

    const route = raw.routes[0];
    const coords = Array.isArray(route.geometry?.coordinates)
      ? route.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number])
      : [];

    return {
      distanceKm: Math.round(((route.distance ?? 0) / 1000) * 100) / 100,
      durationMinutes: Math.max(1, Math.round((route.duration ?? 0) / 60)),
      coordinates: coords,
      source: 'OSRM Public Routing (OpenStreetMap road network)',
      retrievedAt: new Date().toISOString(),
      disclaimer:
        'Estimated route under normal traffic conditions only. Does NOT reflect disaster road closures, flooding, debris, or bridge damage.',
    };
  });
}
