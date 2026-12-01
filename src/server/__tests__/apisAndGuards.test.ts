import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearExternalApiCache,
  fetchEstimatedRoute,
  fetchNearbyRescueFacilities,
  fetchOpenMeteoWeather,
  geocodeLocation,
} from '../externalApis.ts';
import {
  clearHazardApiCache,
  getChennaiFloodIntelligence,
  getNilgirisLandslideIntelligence,
} from '../hazardApis.ts';
import { createBoundedTtlCache } from '../httpUtils.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Server API Error Handling, Cache & Fallback Guardrails', () => {
  beforeEach(() => {
    clearExternalApiCache();
    clearHazardApiCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent requests and evicts oldest entry in bounded TTL cache', async () => {
    const cache = createBoundedTtlCache(2);
    let calls = 0;
    const loader = async () => {
      calls += 1;
      return `value-${calls}`;
    };

    const [a, b] = await Promise.all([
      cache.cachedDedupe('k1', 1000, loader),
      cache.cachedDedupe('k1', 1000, loader),
    ]);
    expect(a).toBe('value-1');
    expect(b).toBe('value-1');
    expect(calls).toBe(1);

    cache.set('k2', 'v2', 1000);
    cache.set('k3', 'v3', 1000);
    expect(cache.get('k1')).toBeUndefined();
    expect(cache.get('k3')).toBe('v3');
  });

  it('rejects short geocoding queries and surfaces upstream HTTP failures cleanly', async () => {
    await expect(geocodeLocation('a')).rejects.toThrow('at least 2 characters');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: true }, 502))
    );
    await expect(geocodeLocation('Velachery')).rejects.toThrow('HTTP 502');
  });

  it('rejects invalid weather coordinates and incomplete Open-Meteo payloads', async () => {
    await expect(fetchOpenMeteoWeather(120, 80)).rejects.toThrow('Invalid latitude or longitude');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ latitude: 13.08, longitude: 80.27 }))
    );
    await expect(fetchOpenMeteoWeather(13.08, 80.27)).rejects.toThrow(
      'missing current weather observations'
    );
  });

  it('converts OSRM GeoJSON [lon, lat] route coordinates to [lat, lon] and handles route errors', async () => {
    await expect(fetchEstimatedRoute(95, 80, 13, 80)).rejects.toThrow('Invalid origin or destination');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        jsonResponse({
          code: 'Ok',
          routes: [
            {
              distance: 4200,
              duration: 540,
              geometry: {
                coordinates: [
                  [80.218, 12.981],
                  [80.225, 12.99],
                ],
              },
            },
          ],
        })
      )
    );
    const route = await fetchEstimatedRoute(13.08, 80.27, 12.98, 80.22);
    expect(route.distanceKm).toBe(4.2);
    expect(route.durationMinutes).toBe(9);
    expect(route.coordinates).toEqual([
      [12.981, 80.218],
      [12.99, 80.225],
    ]);

    clearExternalApiCache();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(jsonResponse({ code: 'NoRoute', routes: [] }))
    );
    await expect(fetchEstimatedRoute(13.08, 80.27, 12.98, 80.22)).rejects.toThrow(
      'No drivable road route'
    );
  });

  it('falls back to Nominatim when Overpass mirrors fail and throws informative error when both fail', async () => {
    const fetchMock = vi.fn().mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url.includes('overpass')) {
        return Promise.resolve(new Response('rate limited', { status: 429 }));
      }
      if (url.includes('nominatim') && url.includes('q=hospital')) {
        return Promise.resolve(
          jsonResponse([
            {
              place_id: 991,
              lat: '12.982',
              lon: '80.219',
              name: 'Velachery Relief Hospital',
              display_name: 'Velachery Relief Hospital, Chennai',
            },
          ])
        );
      }
      return Promise.resolve(jsonResponse([]));
    });
    vi.stubGlobal('fetch', fetchMock);

    const fallbackRes = await fetchNearbyRescueFacilities(12.9815, 80.218, 4000, 'Velachery');
    expect(fallbackRes.source).toContain('Nominatim');
    expect(fallbackRes.facilities[0].name).toBe('Velachery Relief Hospital');

    clearExternalApiCache();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('unavailable', { status: 503 }))
    );
    await expect(fetchNearbyRescueFacilities(12.9815, 80.218, 4000)).rejects.toThrow(
      'Overpass mirrors'
    );
  });

  it('degrades secondary feeds cleanly in Chennai Flood and Nilgiris Landslide pipelines when external portals fail', async () => {
    const omDays = [
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: string | URL) => {
        const url = String(input);
        if (url.includes('api.open-meteo.com/v1/forecast')) {
          return Promise.resolve(
            jsonResponse({
              elevation: 7,
              current: {
                temperature_2m: 29,
                relative_humidity_2m: 84,
                precipitation: 2.5,
                wind_speed_10m: 14,
                time: '2026-11-30T10:00',
              },
              daily: {
                time: omDays,
                precipitation_sum: [5, 10, 8, 12, 6, 4, 5, 45, 30, 15],
              },
              hourly: {
                time: Array.from({ length: 192 }, (_, idx) => `2026-11-23T0${idx % 10}:00`),
                precipitation: Array(192).fill(1.5),
                soil_moisture_0_to_7cm: Array(192).fill(0.32),
                soil_moisture_7_to_28cm: Array(192).fill(0.35),
              },
            })
          );
        }
        if (url.includes('api.open-meteo.com/v1/elevation')) {
          return Promise.resolve(jsonResponse({ elevation: [1650, 1780, 1520, 1690, 1610] }));
        }
        return Promise.resolve(new Response('gateway timeout', { status: 504 }));
      })
    );

    const chennai = await getChennaiFloodIntelligence();
    expect(chennai.forecast24hMm).toBe(45);
    expect(chennai.antecedent7dMm).toBe(50);
    expect(chennai.sources.find((s) => s.name.includes('NASA POWER'))?.status).toBe('Unavailable');
    expect(chennai.sources.find((s) => s.name.includes('GDACS'))?.status).toBe('Unavailable');

    const nilgiris = await getNilgirisLandslideIntelligence();
    expect(nilgiris.elevationMeters).toBe(1650);
    expect(nilgiris.estimatedSlopeDegrees).toBeGreaterThan(20);
    expect(nilgiris.sources.find((s) => s.name.includes('GSI Bhukosh'))?.observationDate).toBe(
      'Portal-Gated'
    );
  });
});
